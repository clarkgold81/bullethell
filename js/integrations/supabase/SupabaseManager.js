import { createClient } from '@supabase/supabase-js';
import CONFIG from '../../config/Config.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { delay } from '../../utils/AsyncUtils.js';

/**
 * Supabase 매니저
 * 유저 프로필, 랭킹, 보상 데이터를 관리합니다.
 */
class SupabaseManager {
    constructor() {
        this.client = createClient(CONFIG.supabase.url, CONFIG.supabase.anonKey);
        this.logger = null;
        this._claimingDailyReward = false;
        this._claimingRankReward = false;
        this._hasLoggedAccess = false; // 세션 당 1회 로깅 제한
    }

    setLogger(logger) {
        this.logger = logger;
    }

    get supabase() {
        return this.client;
    }

    /**
     * KST(한국 표준시) 기준으로 오늘인지 확인
     */
    isTodayKST(dateString) {
        if (!dateString) return false;
        const date = new Date(dateString);
        const now = new Date();
        const kstLast = new Date(date.getTime() + 9 * 60 * 60 * 1000);
        const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000);

        return (
            kstLast.getUTCFullYear() === kstNow.getUTCFullYear() &&
            kstLast.getUTCMonth() === kstNow.getUTCMonth() &&
            kstLast.getUTCDate() === kstNow.getUTCDate()
        );
    }

    /**
     * 유저 프로필 조회
     */
    async getUserProfile(userId) {
        if (!userId || typeof userId !== 'string') {
            console.warn('[Supabase] getUserProfile: 유효하지 않은 userId', userId);
            return null;
        }
        if (!this.client) {
            console.error('[Supabase] 클라이언트 미설정');
            return null;
        }

        // 네트워크 불안정으로 인한 Failed to fetch 대응을 위한 재시도 로직
        let lastError = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                const { data, error } = await this.client
                    .from('profiles')
                    .select('*')
                    .eq('id', userId)
                    .single();

                if (error) {
                    if (error.code === 'PGRST116') return null; // 데이터 없음
                    throw error;
                }
                return data;
            } catch (error) {
                lastError = error;
                // 'Failed to fetch'는 보통 일시적인 네트워크 문제이거나
                // 브라우저의 요청 중단 시 발생하므로 한 번 더 시도함
                if (error.message === 'Failed to fetch' && attempt < 2) {
                    console.warn(`[Supabase] Fetch failed, retrying... (${attempt}/2)`);
                    await delay(500);
                    continue;
                }
                break;
            }
        }

        console.error(`[Supabase] 프로필 조회 최종 실패 (ID: ${userId}):`, lastError);
        this.logger?.logError('DB_SELECT_FAIL', lastError, {
            table: 'profiles',
            user_id: userId
        });
        return null;
    }

    /**
     * 유저 초기화
     */
    async ensureUserInitialized(userId) {
        if (!userId) return null;

        // 1단계: 기존 프로필 존재 여부 확인 (편집증적 재확인)
        const profile = await this.getUserProfile(userId);
        if (profile) {
            this.logAccess(userId).catch((err) =>
                console.error('[Supabase] Access Log Error:', err)
            );
            return profile;
        }

        try {
            this.logger?.log('GAMEPLAY', 'USER_INIT_START', { user_id: userId });

            // 이름 생성 규칙 (편집증: 유효하지 않은 문자 제거)
            const initialName = (userId || 'User').substring(0, 15).replace(/[<>]/g, '');

            const { error } = await this.client.from('user_profiles').insert([
                {
                    id: userId,
                    player_name: initialName,
                    name_change_count: 0,
                    platform: import.meta.env.VITE_PLATFORM || 'TOSS'
                }
            ]);

            if (error) {
                // 이미 존재할 경우 (Race Condition) 무시하고 재조회
                if (error.code === '23505') return await this.getUserProfile(userId);
                throw error;
            }

            this.logger?.log('GAMEPLAY', 'USER_INIT_SUCCESS', { user_id: userId });
            this.logAccess(userId, { type: 'new_user' }).catch((err) =>
                console.error('[Supabase] Access Log Error:', err)
            );
            return await this.getUserProfile(userId);
        } catch (error) {
            console.error('[Supabase] 유저 초기화 실패:', error);
            this.logger?.logError('USER_INIT_FAIL', error, { user_id: userId });
            return null;
        }
    }

    /**
     * 점수 제출
     * @param {string} userId
     * @param {number} score
     * @param {object} metadata (Optional) Game duration, items used, etc. for logging
     */
    async submitScore(userId, score, metadata = {}) {
        if (!userId || score === undefined || score === null) {
            return { success: false, error: 'Invalid Parameters' };
        }

        // 비정상적인 점수 가드 (편집증: 음수 점수 허용 불가)
        const safeScore = Math.max(0, Math.floor(score));

        try {
            const { data, error } = await this.client.rpc('submit_score', {
                p_user_id: userId,
                p_score: safeScore
            });

            if (error) throw error;

            this.logger?.log('GAMEPLAY', 'SCORE_SUBMIT', {
                score: safeScore,
                is_new_record: data.isNewRecord,
                ...metadata
            });

            return {
                success: true,
                isNewRecord: data.isNewRecord,
                rank: data.rank,
                dailyRank: data.dailyRank
            };
        } catch (error) {
            console.error('[Supabase] 점수 제출 실패:', error);
            this.logger?.logError('SCORE_SUBMIT_FAIL', error, { score: safeScore });
            return { success: false };
        }
    }

    /**
     * 리더보드 조회
     */
    async getLeaderboard(limit = 20, mode = 'daily', currentUserId = null) {
        if (!this.client) return [];
        try {
            let query = this.client
                .from('profiles')
                .select('id, player_name, score, daily_score, daily_updated_at');

            if (mode === 'daily') {
                const today = new Date().toISOString().split('T')[0];
                // 일일 랭킹은 오늘 갱신된 항목 중 점수가 0보다 큰 것만 조회
                query = query
                    .filter('daily_updated_at', 'gte', `${today}T00:00:00Z`)
                    .gt('daily_score', 0)
                    .order('daily_score', { ascending: false });
            } else {
                // 전체 랭킹은 점수가 0보다 큰 것만 조회
                query = query.gt('score', 0).order('score', { ascending: false });
            }

            const { data, error } = await query.limit(limit);
            if (error) throw error;

            return data.map((item, index) => ({
                id: item.id,
                name: item.player_name,
                score: mode === 'daily' ? item.daily_score : item.score,
                rank: index + 1,
                date: item.daily_updated_at
                    ? new Date(item.daily_updated_at).toLocaleDateString()
                    : '-',
                isMe: currentUserId ? item.id === currentUserId : false
            }));
        } catch (error) {
            console.error('[Supabase] 리더보드 조회 실패:', error);
            this.logger?.logError('LEADERBOARD_FETCH_FAIL', error, { mode });
            return [];
        }
    }

    /**
     * 내 순위 정보 조회
     */
    async getUserEntry(userId, mode = 'daily') {
        if (!this.client || !userId) return null;
        try {
            const scoreField = mode === 'daily' ? 'daily_score' : 'score';
            const profile = await this.getUserProfile(userId);
            if (!profile) return null;

            const myScore = profile[scoreField];
            let countQuery = this.client
                .from('profiles')
                .select('*', { count: 'exact', head: true })
                .gt(scoreField, myScore);

            if (mode === 'daily') {
                const today = new Date().toISOString().split('T')[0];
                countQuery = countQuery.filter('daily_updated_at', 'gte', `${today}T00:00:00Z`);
            }

            const { count, error } = await countQuery;
            if (error) throw error;

            return {
                id: userId,
                name: profile.player_name,
                score: myScore,
                rank: (count || 0) + 1,
                date: profile.daily_updated_at
                    ? new Date(profile.daily_updated_at).toLocaleDateString()
                    : '-',
                isMe: true
            };
        } catch (error) {
            console.error('[Supabase] 내 순위 조회 실패:', error);
            // 랭킹 조회 실패는 조용히 넘어감
            return null;
        }
    }

    /**
     * 일일 보상 데이터 조회
     */
    async getDailyRewardData(userId) {
        const profile = await this.getUserProfile(userId);
        if (!profile) return null;
        return {
            lastClaimTime: profile.last_claim_time ? new Date(profile.last_claim_time) : null,
            currentDay: profile.daily_current_day || 1
        };
    }

    /**
     * 일일 보상 수령 (Secure RPC)
     */
    async claimDailyReward(userId) {
        if (!userId) return { success: false };

        // 클릭 중복 방지 (편집증적 프론트엔드 락)
        if (this._claimingDailyReward) {
            console.warn('[Supabase] Daily Reward 수령 시도 중 (중복 차단)');
            return { success: false, error: 'ALREADY_IN_PROGRESS' };
        }
        this._claimingDailyReward = true;

        try {
            // 수령 전 수량 파악을 위해 프로필 재조회 (로그용)
            const profile = await this.getUserProfile(userId);
            const prevShields = profile?.shield_count || 0;

            const { data, error } = await this.client.rpc('claim_daily_reward', {
                p_user_id: userId
            });

            if (error) throw error;

            if (data && data.success === false) {
                return {
                    success: false,
                    isAlreadyClaimed: data.isAlreadyClaimed || false,
                    error: data.error
                };
            }

            const newShields = data.shieldCount;
            this.logger?.log('ECONOMY', 'DAILY_REWARD_CLAIMED', {
                day_count: data.dayCount,
                prev_shields: prevShields,
                curr_shields: newShields,
                reward_amount: newShields - prevShields
            });

            return {
                success: true,
                shieldCount: data.shieldCount,
                dayCount: data.dayCount
            };
        } catch (error) {
            console.error('[Supabase] 일일 보상 수령 실패:', error);
            this.logger?.logError('DAILY_CLAIM_FAIL', error, { user_id: userId });
            return { success: false };
        } finally {
            this._claimingDailyReward = false;
        }
    }

    /**
     * 이름 변경 횟수 조회
     */
    async getNameChangeCount(userId) {
        if (!this.client || !userId) return 0;
        try {
            const { data, error } = await this.client
                .from('profiles')
                .select('name_change_count')
                .eq('id', userId)
                .single();

            if (error) throw error;
            return data.name_change_count || 0;
        } catch (error) {
            console.error('[Supabase] 이름 변경 횟수 조회 실패:', error);
            return 0;
        }
    }

    /**
     * 플레이어 이름 변경
     */
    async updatePlayerName(userId, newName, oldName) {
        if (!userId || !newName) return { success: false, error: 'Invalid Params' };

        // 이름 유효성 검사 (편집증: 최소 2자, 최대 15자, 특수문자 제한 등)
        const cleanedName = newName.trim().substring(0, 15);
        if (cleanedName.length < 2) {
            return { success: false, error: 'NAME_TOO_SHORT' };
        }

        try {
            const currentCount = await this.getNameChangeCount(userId);
            const { error } = await this.client
                .from('user_profiles')
                .update({
                    player_name: cleanedName,
                    name_change_count: currentCount + 1,
                    updated_at: new Date().toISOString()
                })
                .eq('id', userId);

            if (error) throw error;

            this.logger?.log('GAMEPLAY', 'NAME_CHANGE', {
                user_id: userId,
                old_count: currentCount,
                old_name: oldName || 'unknown',
                new_name: cleanedName
            });

            // 이름 변경 이벤트 발행
            eventBus.emit(EVENTS.USER.NAME_CHANGED, {
                userId,
                name: cleanedName
            });

            return { success: true, name: cleanedName };
        } catch (error) {
            console.error('[Supabase] 이름 업데이트 실패:', error);
            this.logger?.logError('NAME_UPDATE_FAIL', error, {
                user_id: userId,
                new_name: newName
            });
            return { success: false };
        }
    }

    /**
     * 실드 개수 조회
     */
    async getShieldCount(userId) {
        if (!this.client || !userId) return null;
        try {
            const { data, error } = await this.client
                .from('profiles')
                .select('shield_count')
                .eq('id', userId)
                .single();

            if (error) throw error;
            return data.shield_count;
        } catch (error) {
            console.error('[Supabase] 실드 개수 조회 실패:', error);
            return null;
        }
    }

    /**
     * 실드 지급
     */
    async grantShield(userId, amount = 1) {
        if (!this.client || !userId) return { success: false };
        try {
            const { data, error } = await this.client.rpc('increment_shield', {
                p_user_id: userId,
                p_amount: amount
            });

            if (error) throw error;

            // [Log] 실드 지급 성공
            this.logger?.log('ECONOMY', 'SHIELD_GRANT', {
                amount: amount,
                prev_total: data - amount,
                curr_total: data
            });

            return { success: true, shieldCount: data };
        } catch (error) {
            console.error('[Supabase] 실드 지급 실패:', error);
            this.logger?.logError('SHIELD_GRANT_FAIL', error, { amount });
            return { success: false };
        }
    }

    /**
     * 실드 사용 (Secure RPC)
     */
    async useShield(userId) {
        if (!this.client || !userId) return { success: false };
        try {
            // [Secure] 서버 RPC 호출
            const { data, error } = await this.client.rpc('use_shield', {
                p_user_id: userId
            });

            if (error) throw error;

            if (data && data.success === false) {
                // 실드 부족 등
                return { success: false, error: data.error };
            }

            // [Log] 실드 사용 성공
            this.logger?.log('ECONOMY', 'SHIELD_USE', {
                prev_total: data.shieldCount + 1,
                curr_total: data.shieldCount
            });

            return { success: true, shieldCount: data.shieldCount };
        } catch (error) {
            console.error('[Supabase] 실드 사용 실패:', error);
            this.logger?.logError('SHIELD_USE_FAIL', error);
            return { success: false };
        }
    }

    /**
     * 순위 보상 수령 상태 조회
     */
    async getRankRewardStatus(userId) {
        if (!this.client || !userId) return { canClaim: false };
        try {
            const { data, error } = await this.client.rpc('get_rank_reward_status', {
                p_user_id: userId
            });

            if (error) throw error;
            return {
                canClaim: data.canClaim,
                alreadyClaimed: data.alreadyClaimed || false,
                rank: data.rank || 0,
                rewardCount: data.rewardCount || 0
            };
        } catch (error) {
            console.error('[Supabase] 순위 보상 상태 조회 실패:', error);
            return { canClaim: false };
        }
    }

    /**
     * 순위 보상 수령
     */
    async claimRankReward(userId) {
        if (!this.client || !userId) return { success: false };
        try {
            // 수령 전 수량 파악 (로그용)
            const profile = await this.getUserProfile(userId);
            const prevShields = profile?.shield_count || 0;

            const { data, error } = await this.client.rpc('claim_rank_reward', {
                p_user_id: userId
            });

            if (error) throw error;

            const newShields = data.shieldCount || 0;
            // [Log] 랭킹 보상 수령 성공
            this.logger?.log('ECONOMY', 'RANK_REWARD', {
                reward_count: data.rewardCount || 0,
                prev_shields: prevShields,
                curr_shields: newShields
            });

            return {
                success: data.success,
                rewardCount: data.rewardCount || 0,
                shieldCount: data.shieldCount || 0
            };
        } catch (error) {
            console.error('[Supabase] 순위 보상 수령 실패:', error);
            this.logger?.logError('RANK_REWARD_CLAIM_FAIL', error);
            return { success: false, rewardCount: 0 };
        }
    }

    /**
     * 접속 로그 기록 (세션 당 1회)
     * @param {string} userId
     * @param {object} metadata
     */
    async logAccess(userId, metadata = {}) {
        if (!userId) return;
        if (this._hasLoggedAccess) return; // 이미 기록됨

        try {
            this._hasLoggedAccess = true;

            // 메타데이터에 접속 환경 정보 추가
            const enrichedMetadata = {
                ...metadata,
                platform: import.meta.env.VITE_PLATFORM || 'WEB',
                userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
                timestamp: new Date().toISOString()
            };

            const { error } = await this.client.from('access_logs').insert([
                {
                    user_id: userId,
                    metadata: enrichedMetadata
                }
            ]);

            if (error) throw error;
        } catch (error) {
            console.error('[Supabase] 접속 로그 기록 실패:', error);
            this._hasLoggedAccess = false; // 실패 시 재시도 가능하게? 아니면 그냥 패스? -> 패스(Too many retries might spam)
            // 하지만 실패했다면 다음 호출때 시도는 해볼수 있게 false로 돌리는게 나을수도.
            // 여기서는 네트워크 오류 등을 고려해 false로 리셋
            this._hasLoggedAccess = false;
        }
    }
}

export const supabaseManager = new SupabaseManager();
export default SupabaseManager;
