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
     * Google OAuth 로그인 (팝업 방식)
     */
    async loginWithGoogle() {
        try {
            this.logger.log('Starting Google OAuth login in popup...');

            // 팝업으로 OAuth 처리
            const { data, error } = await supabaseManager.supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: `${window.location.origin}`,
                    skipBrowserRedirect: true // 팝업 모드 활성화
                }
            });

            if (error) {
                this.logger.error('Google OAuth failed', error);
                throw error;
            }

            // OAuth URL을 팝업에서 열기
            if (data?.url) {
                const popup = window.open(
                    data.url,
                    'google-login',
                    'width=500,height=600,menubar=no,toolbar=no,location=no,status=no'
                );

                // 팝업이 닫힐 때까지 대기 및 세션 확인
                return new Promise((resolve, reject) => {
                    const checkPopup = setInterval(async () => {
                        if (popup && popup.closed) {
                            clearInterval(checkPopup);

                            // 세션 확인
                            const { data: sessionData } =
                                await supabaseManager.supabase.auth.getSession();
                            if (sessionData?.session) {
                                this.logger.log('Google OAuth successful via popup');
                                resolve({ success: true, userId: sessionData.session.user.id });
                            } else {
                                reject(new Error('Popup closed without login'));
                            }
                        }
                    }, 500);

                    // 타임아웃 (2분)
                    setTimeout(() => {
                        clearInterval(checkPopup);
                        if (popup && !popup.closed) {
                            popup.close();
                        }
                        reject(new Error('OAuth timeout'));
                    }, 120000);
                });
            }

            throw new Error('No OAuth URL returned');
        } catch (error) {
            this.logger.error('Google login error', error);
            throw error;
        }
    }

    /**
     * 익명 계정에 Google 계정 연동 (팝업 방식)
     */
    async linkGoogleAccount() {
        try {
            // 현재 세션 확인
            const { data: sessionData } = await supabaseManager.supabase.auth.getSession();
            const currentUser = sessionData?.session?.user;

            if (!currentUser) {
                throw new Error('No active session');
            }

            // 이미 Google 계정인지 확인
            if (!currentUser.is_anonymous) {
                throw new Error('Already linked to a Google account');
            }

            this.logger.log('Linking Google account to anonymous user via popup...');

            // 팝업으로 OAuth 처리
            const { data, error } = await supabaseManager.supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: `${window.location.origin}`,
                    skipBrowserRedirect: true
                }
            });

            if (error) {
                throw error;
            }

            // OAuth URL을 팝업에서 열기
            if (data?.url) {
                const popup = window.open(
                    data.url,
                    'google-link',
                    'width=500,height=600,menubar=no,toolbar=no,location=no,status=no'
                );

                // 팝업이 닫힐 때까지 대기 및 세션 확인
                return new Promise((resolve, reject) => {
                    const checkPopup = setInterval(async () => {
                        if (popup && popup.closed) {
                            clearInterval(checkPopup);

                            // 세션 확인
                            const { data: newSessionData } =
                                await supabaseManager.supabase.auth.getSession();
                            if (
                                newSessionData?.session &&
                                !newSessionData.session.user.is_anonymous
                            ) {
                                this.logger.log('Google account linking successful via popup');
                                resolve({ success: true });
                            } else {
                                reject(new Error('Popup closed without linking'));
                            }
                        }
                    }, 500);

                    // 타임아웃 (2분)
                    setTimeout(() => {
                        clearInterval(checkPopup);
                        if (popup && !popup.closed) {
                            popup.close();
                        }
                        reject(new Error('OAuth timeout'));
                    }, 120000);
                });
            }

            throw new Error('No OAuth URL returned');
        } catch (error) {
            this.logger.error('Failed to link Google account', error);
            throw error;
        }
    }

    /**
     * 현재 사용자가 익명인지 확인
     */
    async isAnonymous() {
        try {
            const { data } = await supabaseManager.supabase.auth.getSession();
            const user = data?.session?.user;

            if (!user) {
                return true; // 세션 없으면 익명으로 간주
            }

            return user.is_anonymous === true;
        } catch (error) {
            this.logger.error('Failed to check anonymous status', error);
            return true; // 에러 시 익명으로 간주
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
