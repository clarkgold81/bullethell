/**
 * 유저 관리 탭 관리자
 * 유저 목록 조회, 상세 정보 모달, 자산(실드) 지급 기능을 담당합니다.
 */
import { gsap } from 'gsap';

export class UserManager {
    constructor(adminApp) {
        this.app = adminApp;
        this.client = adminApp.state.client;
    }

    async loadUsers(targetPage = null) {
        if (targetPage !== null) this.app.state.pagination.users.page = targetPage;

        const { page, limit } = this.app.state.pagination.users;
        const { search, sort } = this.app.state.filters.users;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        console.log(
            `[Users] Loading Page ${page}, Search: ${search}, Sort: ${sort.field} ${sort.direction}`
        );

        // Base Query
        let query = this.client.from('profiles').select('*', { count: 'exact' });
        // .eq('is_test', false); // 컬럼 없음

        // Search Filter
        if (search) {
            query = query.or(`id.eq.${search},player_name.ilike.%${search}%`);
        }

        // Global Platform Filter
        const gp = this.app.state.globalPlatform;
        if (gp && gp !== 'all') {
            query = query.eq('platform', gp);
        }

        // Sort
        if (sort && sort.field) {
            query = query.order(sort.field, { ascending: sort.direction === 'asc' });
        } else {
            // Default Sort: 최근 활동 순 (updated_at desc)
            query = query.order('updated_at', { ascending: false });
        }

        const { data, error, count } = await query.range(from, to);

        if (error) {
            console.error('User Load Error:', error);
            return;
        }

        const tbody = document.querySelector('#users-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (!data || data.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="9" style="text-align:center;">검색 결과가 없습니다.</td></tr>';
            return;
        }

        data.forEach((user) => {
            const tr = document.createElement('tr');
            const dailyScore = user.daily_score || 0;
            const score = user.score || 0;
            const playCount = user.play_count || 0;
            const shields = user.shield_count || 0;
            const lastActive = user.updated_at ? new Date(user.updated_at).toLocaleString() : '-';
            const platform = user.platform || '-';
            const country = user.country || '-';
            const deviceInfo = user.device_id || '-';

            tr.innerHTML = `
                <td><code style="color:#888" title="${user.id}">${user.id}</code></td>
                <td><span class="badge ${platform === 'TOSS' ? 'blue' : 'gray'}">${platform}</span></td>
                <td><span style="font-size:0.8rem; color:#aaa;">${country}</span></td>
                <td><span style="font-size:0.8rem; color:#aaa;" title="${deviceInfo}">${deviceInfo}</span></td>
                <td>
                    <b style="color:#00f2ff; cursor:pointer; text-decoration:underline;" 
                       onclick="window.adminAction('user', '${user.id}')">
                       ${user.player_name}
                    </b>
                </td>
                <td style="color:#ffd700">${dailyScore.toLocaleString()}</td>
                <td>${score.toLocaleString()}</td>
                <td style="color:#aaa">${playCount.toLocaleString()}</td>
                <td>🛡️ ${shields}</td>
                <td><span style="font-size:0.85rem; color:#888;">${lastActive}</span></td>
                <td>
                    <button class="neon-btn small" onclick="window.adminAction('gift', '${
                        user.id
                    }')">🎁 선물</button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Update Pagination UI
        const pageNumbersContainer = document.getElementById('page-numbers-users');
        const totalItemsSpan = document.getElementById('page-info-users');
        if (pageNumbersContainer) {
            pageNumbersContainer.innerHTML = '';
            const totalPages = Math.ceil((count || 0) / limit) || 1;

            // 표시할 페이지 범위 결정 (최대 5개)
            let startPage = Math.max(1, page - 2);
            let endPage = Math.min(totalPages, startPage + 4);
            if (endPage - startPage < 4) startPage = Math.max(1, endPage - 4);

            for (let i = startPage; i <= endPage; i++) {
                const btn = document.createElement('button');
                btn.innerText = i.toString();
                if (i === page) btn.classList.add('active');
                btn.onclick = () => this.loadUsers(i);
                pageNumbersContainer.appendChild(btn);
            }

            if (totalItemsSpan) {
                totalItemsSpan.innerText = `Total: ${count?.toLocaleString() || 0}`;
            }
        }

        const prevBtn = /** @type {HTMLButtonElement} */ (
            document.getElementById('btn-prev-users')
        );
        const nextBtn = /** @type {HTMLButtonElement} */ (
            document.getElementById('btn-next-users')
        );
        if (prevBtn) {
            prevBtn.disabled = page <= 1;
            prevBtn.onclick = () => this.loadUsers(page - 1);
        }
        if (nextBtn) {
            nextBtn.disabled = page * limit >= (count || 0);
            nextBtn.onclick = () => this.loadUsers(page + 1);
        }
    }

    async showUserDetail(userId) {
        document.getElementById('loading-overlay').classList.remove('hidden');

        try {
            const [profileRes, logsRes] = await Promise.all([
                this.client.from('profiles').select('*').eq('id', userId).single(),
                this.client
                    .from('game_logs')
                    .select('*')
                    .eq('user_id', userId)
                    .order('created_at', { ascending: false })
                    .limit(5)
            ]);

            if (profileRes.error) throw profileRes.error;

            const user = profileRes.data;
            const logs = logsRes.data || [];

            const modalContent = `
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px;">
                    <div>
                        <h4 style="color:#888; margin-bottom:5px;">프로필</h4>
                        <p><b>이름:</b> ${user.player_name}</p>
                        <p><b>ID:</b> <code style="font-size:0.8rem">${user.id}</code></p>
                        <p><b>국가:</b> ${user.country || '-'}</p>
                        <p><b>기기:</b> ${user.device_id || '-'}</p>
                        <p><b>가입일:</b> ${new Date(user.created_at).toLocaleDateString()}</p>
                        <p><b>최근 활동:</b> ${new Date(user.updated_at).toLocaleString()}</p>
                    </div>
                    <div>
                        <h4 style="color:#888; margin-bottom:5px;">통계</h4>
                        <p><b>최고 점수:</b> ${user.score?.toLocaleString() || 0}</p>
                        <p><b>주간 점수:</b> ${user.weekly_score?.toLocaleString() || 0}</p>
                        <p><b>보유 실드:</b> ${user.shield_count || 0}</p>
                    </div>
                </div>
                
                <h4 style="color:#888; margin-bottom:10px;">최근 활동 로그 (5건)</h4>
                <div style="background:rgba(0,0,0,0.3); padding:10px; border-radius:4px;">
                    ${logs
                        .map(
                            (log) => `
                        <div style="font-size:0.8rem; border-bottom:1px solid #333; padding:4px 0;">
                            <span style="color:#888">[${new Date(
                                log.created_at
                            ).toLocaleTimeString()}]</span>
                            <span style="color:${
                                log.event_category === 'ERROR' ? '#ff3333' : '#00f2ff'
                            }">${log.event_type}</span>
                        </div>
                    `
                        )
                        .join('')}
                    ${logs.length === 0 ? '<p style="color:#555">최근 로그가 없습니다.</p>' : ''}
                </div>
            `;

            document.getElementById('modal-title').innerText =
                `유저 상세 정보: ${user.player_name}`;
            document.getElementById('modal-content').innerHTML = modalContent;

            const confirmBtn = /** @type {HTMLButtonElement} */ (
                document.getElementById('btn-modal-confirm')
            );
            confirmBtn.innerText = '닫기';
            confirmBtn.onclick = () => {
                // GSAP Close
                const overlay = document.getElementById('modal-overlay');
                gsap.to(overlay, {
                    opacity: 0,
                    duration: 0.3,
                    onComplete: () => overlay.classList.add('hidden')
                });
            };

            document.getElementById('btn-modal-cancel').classList.add('hidden');

            // GSAP Open
            const overlay = document.getElementById('modal-overlay');
            const modal = overlay.querySelector('.modal'); // modal is inside overlay

            overlay.classList.remove('hidden');
            gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.3 });
            gsap.fromTo(
                modal,
                { y: 50, opacity: 0, scale: 0.9 },
                { y: 0, opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.2)', delay: 0.1 }
            );
        } catch (e) {
            console.error('Detailed View Error', e);
            alert('유저 정보를 불러오는데 실패했습니다.');
        } finally {
            const loading = document.getElementById('loading-overlay');
            if (loading) {
                gsap.to(loading, {
                    opacity: 0,
                    duration: 0.2,
                    onComplete: () => loading.classList.add('hidden')
                });
            }
        }
    }

    async showGiftShield(userId) {
        const amountStr = prompt('지급할 실드 개수를 입력하세요 (예: 10)');
        if (!amountStr) return;

        const amount = parseInt(amountStr);
        if (isNaN(amount) || amount <= 0) {
            alert('유효한 숫자를 입력해주세요.');
            return;
        }

        if (!confirm(`유저(${userId})에게 실드 ${amount}개를 지급하시겠습니까?`)) return;

        try {
            const { error } = await this.client.rpc('admin_add_shields', {
                target_user_id: userId,
                amount: amount
            });

            if (error) throw error;

            alert('성공적으로 지급되었습니다.');
            this.app.audit.logAdminAction('GRANT_SHIELD', userId, { amount: amount });
            this.loadUsers();
        } catch (e) {
            console.error('Shield Grant Error:', e);
            alert(`실패: ${e.message}`);
        }
    }
}
