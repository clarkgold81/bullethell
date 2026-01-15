import { AuthStrategy } from './AuthStrategy.js';
import { delay } from '../../utils/AsyncUtils.js';
import CONFIG from '../../config/Config.js';

/**
 * TossAuthStrategy.js
 * Toss 플랫폼 인증 Strategy
 */
export class TossAuthStrategy extends AuthStrategy {
    constructor(logger) {
        super();
        this.logger = logger;
        this.MAX_RETRIES = 3;
        this.RETRY_DELAY = 1000;
    }

    /**
     * Toss getUserKeyForGame 로그인 (재시도 로직 포함)
     */
    async login() {
        let lastError = null;
        for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
            try {
                this.logger.log(`Toss login attempt ${attempt}/${this.MAX_RETRIES}`);

                this.logger.log('Debug: window.TossGaming type:', typeof window['TossGaming']);
                this.logger.log(
                    'Debug: window.TossGaming.getUserKeyForGame type:',
                    typeof window['TossGaming']?.getUserKeyForGame
                );

                const userId = await window['TossGaming']?.getUserKeyForGame();
                this.logger.log('Debug: userId result:', userId);

                if (userId) {
                    this.logger.log(`Toss login successful: ${userId}`);
                    return { success: true, userId };
                }

                this.logger.warn(`Toss login attempt ${attempt} failed: no userId`);

                // [Modified] 개발 모드 Fallback (userId가 없는 경우에도)
                if (CONFIG.isDev) {
                    this.logger.warn(
                        `[Dev] Toss login returned no userId but isDev is true. Using Mock User ID.`
                    );
                    return { success: true, userId: 'test-toss-user-1234' };
                }

                lastError = new Error(`Toss login attempt ${attempt} failed: no userId`);
            } catch (error) {
                this.logger.error(`Toss login attempt ${attempt} failed`, error);

                // [Modified] 개발 모드 Fallback
                if (CONFIG.isDev) {
                    this.logger.warn(
                        `[Dev] Toss login failed but isDev is true. Using Mock User ID.`
                    );
                    return { success: true, userId: 'test-toss-user-1234' };
                }

                lastError = error;
            }

            if (attempt < this.MAX_RETRIES) {
                await delay(this.RETRY_DELAY);
            }
        }

        this.logger.error('Toss login failed after all retries', lastError);
        throw lastError || new Error('Toss login failed after all retries');
    }

    /**
     * 사용자 이름 업데이트 (Toss는 Supabase 사용)
     */
    async updateUserName(userId, newName) {
        try {
            const { supabaseManager } =
                await import('../../integrations/supabase/SupabaseManager.js');
            await supabaseManager.updateUserName(userId, newName);
            return true;
        } catch (error) {
            this.logger.error('Failed to update user name', error);
            throw error;
        }
    }

    /**
     * 계정 삭제 (Toss는 Supabase 사용)
     */
    async deleteAccount(userId) {
        try {
            const { supabaseManager } =
                await import('../../integrations/supabase/SupabaseManager.js');
            await supabaseManager.deleteAccount(userId);
            return true;
        } catch (error) {
            this.logger.error('Failed to delete account', error);
            throw error;
        }
    }
}

export default TossAuthStrategy;
