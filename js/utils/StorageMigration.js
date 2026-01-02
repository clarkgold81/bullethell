/**
 * StorageMigration.js
 * 
 * 구형 로컬 스토리지 데이터를 정리하고 최신 설계(Server-Mastered)로 마이그레이션합니다.
 * 시니어 개발자 권장 사항에 따라 정합성에 문제를 줄 수 있는 구형 로컬 키들을 자동으로 제거합니다.
 */

const MIGRATION_VERSION_KEY = 'flash_dodge_storage_v2_migrated';

export const migrateStorage = () => {
    // 이미 마이그레이션이 완료되었는지 확인
    if (localStorage.getItem(MIGRATION_VERSION_KEY)) {
        return;
    }

    console.log('[Migration] Starting storage migration to v2 (Server-Mastered flow)...');

    // 제거할 구형 키 목록 (StorageKeys.js에서 제거된 항목들)
    const keysToRemove = [
        'flash_dodge_daily_best_score',
        'flash_dodge_last_score_date',
        'flash_dodge_play_count',
        'flash_dodge_restart_count',
        'flash_dodge_daily_reward',
        'flash_dodge_logs',
        'undefined'
    ];

    let removedCount = 0;
    keysToRemove.forEach(key => {
        if (localStorage.getItem(key)) {
            localStorage.removeItem(key);
            removedCount++;
        }
    });

    // 마이그레이션 완료 표시
    localStorage.setItem(MIGRATION_VERSION_KEY, 'true');
    
    console.log(`[Migration] Finished. Removed ${removedCount} obsolete keys.`);
};
