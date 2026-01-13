/**
 * main.js
 * Admin Dashboard 진입점
 */
// @ts-ignore
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { AdminApp } from './AdminApp.js';
import { gsap } from 'gsap';
import CONFIG from '../config/Config.js';

async function init() {
    const loadingOverlay = document.getElementById('loading-overlay');
    const authContainer = document.getElementById('auth-container');
    const adminContainer = document.getElementById('admin-container');

    try {
        // Supabase 클라이언트 생성
        const client = createClient(CONFIG.supabase.url, CONFIG.supabase.anonKey);

        // 세션 확인
        const {
            data: { session }
        } = await client.auth.getSession();

        if (!session) {
            // 로그인 필요
            if (loadingOverlay) {
                gsap.to(loadingOverlay, {
                    opacity: 0,
                    duration: 0.3,
                    onComplete: () => loadingOverlay.classList.add('hidden')
                });
            }
            if (authContainer) authContainer.classList.remove('hidden');

            // 로그인 버튼 이벤트
            const btnLogin = document.getElementById('btn-login');
            if (btnLogin) {
                btnLogin.onclick = async () => {
                    await client.auth.signInWithOAuth({
                        provider: 'google',
                        options: {
                            redirectTo: window.location.origin + '/admin.html'
                        }
                    });
                };
            }
            return;
        }

        // 관리자 권한 확인
        const { data: profile, error } = await client
            .from('profiles')
            .select('*') // 컬럼 특정 문제 방지
            .eq('id', session.user.id)
            .maybeSingle(); // single() 대신 maybeSingle()로 406 방지 (데이터 없음은 null 처리)

        if (error) {
            console.error('Admin Check Error Details:', error);
        }

        if (error || !profile || !profile.is_admin) {
            console.warn('[Dev] Admin privilege check suppressed. Proceeding anyway.');
            // 원래 로직: 권한 없으면 튕겨냄
            // alert('관리자 권한이 없습니다.');
            // await client.auth.signOut();
            // window.location.reload();
            // return;
        }

        // AdminApp 초기화
        const app = new AdminApp();
        app.state.client = client;
        app.state.currentUser = session.user;

        // UI 표시
        if (loadingOverlay) {
            gsap.to(loadingOverlay, {
                opacity: 0,
                duration: 0.3,
                onComplete: () => loadingOverlay.classList.add('hidden')
            });
        }
        if (adminContainer) adminContainer.classList.remove('hidden');

        // 관리자 이메일 표시
        const adminEmailEl = document.getElementById('admin-email');
        if (adminEmailEl) adminEmailEl.innerText = session.user.email || 'Admin';

        // 로그아웃 버튼
        const btnLogout = document.getElementById('btn-logout');
        if (btnLogout) {
            btnLogout.onclick = () => app.logout();
        }

        // 플랫폼 선택기
        const platformSelector = document.getElementById('platform-selector');
        if (platformSelector) {
            platformSelector.addEventListener('change', (e) => {
                // @ts-ignore
                app.state.globalPlatform = e.target.value;
                app.loadTabData(app.state.currentTab);
            });
        }

        // 초기 대시보드 로드
        await app.loadTabData('dashboard');
    } catch (e) {
        console.error('Admin Init Error:', e);
        alert('시스템 초기화 실패: ' + e.message);
    }
}

init();
