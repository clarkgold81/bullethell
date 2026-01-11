import { AuthStrategy } from './AuthStrategy.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';

/**
 * SupabaseAuthStrategy.js
 * Supabase 기반 인증 Strategy (Google, Web 플랫폼)
 */
export class SupabaseAuthStrategy extends AuthStrategy {
    constructor(logger) {
        super();
        this.logger = logger;
    }

    /**
     * Supabase 익명 로그인
     */
    async login() {
        try {
            this.logger.log('Attempting Supabase anonymous sign-in...');

            const { data, error } = await supabaseManager.supabase.auth.signInAnonymously();

            if (error) {
                this.logger.error('Supabase sign-in failed', error);
                return { success: false, userId: null };
            }

            const userId = data?.user?.id;
            if (!userId) {
                this.logger.error('No user ID returned from Supabase');
                return { success: false, userId: null };
            }

            this.logger.log(`Supabase login successful: ${userId}`);
            return { success: true, userId };
        } catch (error) {
            this.logger.error('Supabase login error', error);
            return { success: false, userId: null };
        }
    }

    /**
     * 사용자 이름 업데이트
     */
    async updateUserName(userId, newName) {
        try {
            await supabaseManager.updateUserName(userId, newName);
            return true;
        } catch (error) {
            this.logger.error('Failed to update user name', error);
            return false;
        }
    }

    /**
     * 계정 삭제
     */
    async deleteAccount(userId) {
        try {
            await supabaseManager.deleteAccount(userId);
            return true;
        } catch (error) {
            this.logger.error('Failed to delete account', error);
            return false;
        }
    }
}

export default SupabaseAuthStrategy;
