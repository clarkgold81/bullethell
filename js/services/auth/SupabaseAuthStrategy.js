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
            // 1. 기존 세션 확인
            const { data: sessionData } = await supabaseManager.supabase.auth.getSession();
            if (sessionData?.session?.user) {
                const user = sessionData.session.user;
                this.logger.log(`Found existing session: ${user.id}`);
                return { success: true, userId: user.id };
            }

            this.logger.log('Attempting Supabase anonymous sign-in...');
            const response = await supabaseManager.supabase.auth.signInAnonymously();

            if (response?.error) {
                this.logger.error('Supabase sign-in failed', response.error);
                throw response.error;
            }

            const userId = response?.data?.user?.id;
            if (!userId) {
                throw new Error('No user ID returned from Supabase');
            }

            this.logger.log(`Supabase login successful: ${userId}`);
            return { success: true, userId };
        } catch (error) {
            this.logger.error('Supabase login error', error);
            throw error;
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
            throw error;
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
            throw error;
        }
    }
}

export default SupabaseAuthStrategy;
