import { Logger } from './Logger.js';
import STORAGE_KEYS from './StorageKeys.js';
import { persistenceService } from '../services/PersistenceService.js';

/**
 * StorageMigration.js
 *
 * 구형 로컬 스토리지 데이터를 정리하고 최신 설계(Server-Mastered)로 마이그레이션합니다.
 * 클래스 구조로 리팩토링되었으며, 모든 로깅은 표준 Logger를 사용합니다.
 */
export class StorageMigration {
    constructor() {
        this.logger = new Logger('StorageMigration');
        this.MIGRATION_VERSION_KEY = STORAGE_KEYS.MIGRATION_COMPLETE;

        // 제거할 구형 키 목록
        this.keysToRemove = [
            'flash_dodge_daily_best_score',
            'flash_dodge_last_score_date',
            'flash_dodge_play_count',
            'flash_dodge_restart_count',
            'flash_dodge_daily_reward',
            'flash_dodge_logs',
            'undefined'
        ];
    }

    /**
     * 마이그레이션을 실행합니다.
     */
    migrate() {
        // 이미 마이그레이션이 완료되었는지 확인
        if (persistenceService.getItem(this.MIGRATION_VERSION_KEY)) {
            return;
        }

        this.logger.log('Starting storage migration to v2 (Server-Mastered flow)...');

        let removedCount = 0;
        try {
            this.keysToRemove.forEach((key) => {
                if (localStorage.getItem(key)) {
                    localStorage.removeItem(key);
                    removedCount++;
                }
            });

            // 마이그레이션 완료 표시
            persistenceService.setItem(this.MIGRATION_VERSION_KEY, 'true');
            this.logger.log(`Finished migration. Removed ${removedCount} obsolete keys.`);
        } catch (e) {
            this.logger.error('Storage migration failed:', e);
        }
    }
}

// 기존 함수형 API 호환성 유지
export const migrateStorage = () => {
    const migration = new StorageMigration();
    migration.migrate();
};

export default StorageMigration;
