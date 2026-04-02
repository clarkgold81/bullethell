/**
 * VersionChecker.js
 * Toss 플랫폼에서 _deploymentId 파라미터를 감지하고 변경 시 강제 새로고침
 */
import STORAGE_KEYS from './StorageKeys.js';
import { persistenceService } from '../services/PersistenceService.js';

export class VersionChecker {
    static STORAGE_KEY = STORAGE_KEYS.DEPLOYMENT_ID;

    /**
     * _deploymentId 체크 및 필요 시 강제 새로고침
     * Toss 플랫폼에서만 동작
     */
    static check() {
        // Toss 플랫폼이 아니면 skip
        if (import.meta.env.VITE_PLATFORM !== 'TOSS') {
            return;
        }

        try {
            // URL에서 _deploymentId 파라미터 추출
            const urlParams = new URLSearchParams(window.location.search);
            const currentDeploymentId = urlParams.get('_deploymentId');

            // _deploymentId가 없으면 skip (일반 URL)
            if (!currentDeploymentId) {
                console.log('[VersionChecker] No _deploymentId in URL, skipping check');
                return;
            }

            const storedDeploymentId = persistenceService.getItem(this.STORAGE_KEY);

            console.log('[VersionChecker] Current deployment:', currentDeploymentId);
            console.log('[VersionChecker] Stored deployment:', storedDeploymentId);

            // 처음 실행이거나 저장된 ID가 없으면 현재 ID 저장
            if (!storedDeploymentId) {
                console.log('[VersionChecker] First run, storing deployment ID');
                persistenceService.setItem(this.STORAGE_KEY, currentDeploymentId);
                return;
            }

            // _deploymentId가 변경되었으면 즉시 캐시 무효화 및 새로고침
            if (storedDeploymentId !== currentDeploymentId) {
                console.log('[VersionChecker] NEW DEPLOYMENT DETECTED! Force reloading...');
1
                // 즉시 새 ID 저장
                persistenceService.setItem(this.STORAGE_KEY, currentDeploymentId);

                // 모든 Service Worker 제거 (혹시 남아있을 경우 대비)
                if ('serviceWorker' in navigator) {
                    navigator.serviceWorker.getRegistrations().then((registrations) => {
                        registrations.forEach((registration) => {
                            registration.unregister();
                            console.log('[VersionChecker] Unregistered Service Worker');
                        });
                    });
                }

                // 모든 캐시 삭제
                if ('caches' in window) {
                    caches.keys().then((names) => {
                        names.forEach((name) => {
                            caches.delete(name);
                            console.log('[VersionChecker] Deleted cache:', name);
                        });
                    });
                }

                // 즉시 강제 새로고침 (캐시 완전 무시)
                setTimeout(() => {
                    window.location.reload();
                }, 100);
            } else {
                console.log('[VersionChecker] Same deployment, no reload needed');
            }
        } catch (error) {
            console.error('[VersionChecker] Error:', error);
        }
    }

    /**
     * 현재 배포 정보 반환 (디버깅용)
     */
    static getDeploymentInfo() {
        const urlParams = new URLSearchParams(window.location.search);
        return {
            current: urlParams.get('_deploymentId'),
            stored: persistenceService.getItem(this.STORAGE_KEY),
            platform: import.meta.env.VITE_PLATFORM
        };
    }
}
