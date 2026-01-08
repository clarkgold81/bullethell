import { createClient } from '@supabase/supabase-js';
import CONFIG from '../../config/Config.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { delay } from '../../utils/AsyncUtils.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';

/**
 * Supabase 매니저
 * 유저 프로필, 랭킹, 보상 데이터를 관리합니다.
 */
class SupabaseManager {
    constructor() {
        this.client = createClient(CONFIG.supabase.url, CONFIG.supabase.anonKey);
        this.logger = null;
        this.profile = null; // 현재 로그인된 유저의 프로필 저장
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
     * 브라우저 언어 설정을 기반으로 국가 코드 추정
     * @returns {string} 'KR', 'US', 'JP' etc.
     */
    _detectCountry() {
        if (typeof navigator === 'undefined' || !navigator.language) return 'US';
        try {
            // 예: "ko-KR" -> "KR", "en-US" -> "US", "ja" -> "JP" (매핑 필요 시 확장)
            const lang = navigator.language;
            if (lang.includes('-')) {
                return lang.split('-')[1].toUpperCase();
            }
            // 국가 코드가 없는 경우 언어 코드로 대략적 매핑
            const langCode = lang.toLowerCase();
            if (langCode === 'ko') return 'KR';
            if (langCode === 'ja') return 'JP';
            if (langCode === 'zh') return 'CN';
            return 'US'; // 기본값
        } catch (e) {
            return 'US';
        }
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
                    .maybeSingle();

                if (error) {
                    throw error;
                }
                return data; // 데이터가 없으면 null 반환됨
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
     * 기기 ID로 유저 프로필 조회
     */
    async getUserByDeviceId(deviceId) {
        if (!deviceId) return null;
        try {
            const { data, error } = await this.client
                .from('profiles')
                .select('*')
                .eq('device_id', deviceId)
                .maybeSingle();

            if (error) throw error;
            return data;
        } catch (error) {
            console.error('[Supabase] 기기 ID 조회 실패:', error);
            return null;
        }
    }

    /**
     * 유저 초기화 및 계정 복구
     */
    async ensureUserInitialized(userId, deviceId = null) {
        if (!userId) return null;

        // 1단계: 현재 UID로 프로필이 있는지 확인
        let profile = await this.getUserProfile(userId);

        // 2단계: 프로필이 없고 기기 ID가 있다면, 기기 ID로 기존 유저 검색 (계정 복구)
        if (!profile && deviceId) {
            console.log(`[Supabase] 프로필 없음, 기기 ID(${deviceId})로 복구 시도...`);
            const oldProfile = await this.getUserByDeviceId(deviceId);

            if (oldProfile && oldProfile.id !== userId) {
                console.log(
                    `[Supabase] 기존 계정 발견(${oldProfile.id}). 현재 UID(${userId})로 이전 중...`
                );
                try {
                    // ID 업데이트 (이전 UID -> 현재 UID)
                    const { error: updateError } = await this.client
                        .from('user_profiles')
                        .update({ id: userId, updated_at: new Date().toISOString() })
                        .eq('id', oldProfile.id);

                    if (!updateError) {
                        console.log('[Supabase] 계정 복구 성공!');
                        this.logger?.log('GAMEPLAY', 'USER_RECOVERED', {
                            old_uid: oldProfile.id,
                            new_uid: userId,
                            device_id: deviceId
                        });
                        profile = await this.getUserProfile(userId);
                    } else {
                        throw updateError;
                    }
                } catch (err) {
                    console.error('[Supabase] 계정 복구 실패:', err);
                }
            }
        }

        // 3단계: 여전히 프로필이 없다면 신규 생성
        if (profile) {
            // [Feat] 기존 유저 정보(기기 ID, 국가 등) 누락 시 자동 업데이트
            const updates = {};

            if (deviceId && !profile.device_id) {
                updates.device_id = deviceId;
            }

            if (!profile.country) {
                updates.country = this._detectCountry();
            }

            if (Object.keys(updates).length > 0) {
                await this.client.from('user_profiles').update(updates).eq('id', userId);
                console.log('[Supabase] 기존 유저 정보 업데이트:', updates);

                // 업데이트된 정보 로컬 프로필에 반영
                Object.assign(profile, updates);
            }
            this.logAccess(userId, { device_id: deviceId }).catch((err) =>
                console.error('[Supabase] Access Log Error:', err)
            );
            this.processPendingScores(userId).catch((e) => console.warn(e));
            this.profile = profile; // 프로필 캐싱
            return profile;
        }

        try {
            // [Fix] 로그는 유저 생성 후에만 가능하므로 INIT_START 로그는 생략 (FK Violation 방지)
            // this.logger?.log('GAMEPLAY', 'USER_INIT_START', {
            //     user_id: userId,
            //     device_id: deviceId
            // });

            // 이름 생성 규칙
            const initialName = (userId || 'User').substring(0, 15).replace(/[<>]/g, '');

            // localhost에서 생성된 계정은 테스트 계정으로 표시
            const isLocalhost =
                typeof window !== 'undefined' &&
                (window.location.hostname === 'localhost' ||
                    window.location.hostname === '127.0.0.1' ||
                    window.location.hostname === '::1');

            // 국가 추정
            const countryCode = this._detectCountry();

            const { error } = await this.client.from('user_profiles').insert([
                {
                    id: userId,
                    player_name: initialName,
                    name_change_count: 0,
                    platform: import.meta.env.VITE_PLATFORM || 'TOSS',
                    device_id: deviceId,
                    is_test: isLocalhost, // localhost = 테스트 계정
                    country: countryCode
                }
            ]);

            if (error) {
                // 이미 존재할 경우 (Race Condition) 무시하고 재조회
                if (error.code === '23505') return await this.getUserProfile(userId);
                throw error;
            }

            this.logger?.log('GAMEPLAY', 'USER_INIT_SUCCESS', {
                user_id: userId,
                country: countryCode
            });
            this.logAccess(userId, { type: 'new_user' }).catch((err) =>
                console.error('[Supabase] Access Log Error:', err)
            );
            // 오프라인 점수 동기화 시도
            this.processPendingScores(userId).catch((e) => console.warn(e));
            const newProfile = await this.getUserProfile(userId);
            this.profile = newProfile; // 프로필 캐싱
            return newProfile;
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

            console.log('[Supabase] submit_score RPC result:', data);

            const isNewRecord = data?.isNewRecord === true;
            let rank = data?.rank;
            let dailyRank = data?.dailyRank;

            // 1. 기록 갱신 여부 판단 (서버 응답 + 로컬 캐시 활용)
            // 서버가 isNewRecord를 주지만, Daily 갱신 여부는 클라에서 판단해야 함
            const effectivePrevDaily =
                this.profile && this.isTodayKST(this.profile.daily_updated_at)
                    ? this.profile.daily_score
                    : 0;

            const isDailyNewRecord = safeScore > effectivePrevDaily;

            // 2. 사용자 요구사항: 갱신했을 때만 랭킹 반환, 아니면 0
            const finalRank = isNewRecord ? rank || 0 : 0;
            const finalDailyRank = isDailyNewRecord ? dailyRank || 0 : 0;

            // 3. 프로필 캐시 즉시 업데이트 (다음 판을 위해)
            if (this.profile) {
                if (isNewRecord) this.profile.score = safeScore;
                if (isDailyNewRecord) {
                    this.profile.daily_score = safeScore;
                    this.profile.daily_updated_at = new Date().toISOString();
                }
            }

            this.logger?.log('GAMEPLAY', 'SCORE_SUBMIT', {
                score: safeScore,
                is_new_record: isNewRecord,
                is_daily_new_record: isDailyNewRecord,
                rank: finalRank,
                daily_rank: finalDailyRank,
                ...metadata
            });

            return {
                success: true,
                rank: finalRank,
                dailyRank: finalDailyRank
            };
        } catch (error) {
            console.error('[Supabase] 점수 제출 실패:', error);
            this.logger?.logError('SCORE_SUBMIT_FAIL', error, { score: safeScore });

            // [Offline Support] 실패 시 로컬에 저장
            this._savePendingScore(userId, safeScore, metadata);

            return { success: false, rank: 0, dailyRank: 0, offline: true };
        }
    }

    /**
     * 보류 중인 점수 저장 (Offline Queue)
     */
    _savePendingScore(userId, score, metadata) {
        try {
            const pendingKey = STORAGE_KEYS.PENDING_SCORES;
            const pendingJson = localStorage.getItem(pendingKey);
            let pendingScores = pendingJson ? JSON.parse(pendingJson) : [];

            // 중복 방지 (완전히 동일한 타임스탬프/점수 방지 등은 생략하고 단순 추가)
            pendingScores.push({
                userId,
                score,
                metadata,
                timestamp: new Date().toISOString()
            });

            // 최대 5개 유지 (최신순 정렬)
            if (pendingScores.length > 5) {
                pendingScores.sort(
                    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
                );
                pendingScores = pendingScores.slice(0, 5);
            }

            localStorage.setItem(pendingKey, JSON.stringify(pendingScores));
            console.log('[Supabase] 점수 오프라인 저장 완료');
        } catch (e) {
            console.error('[Supabase] 로컬 저장 실패:', e);
        }
    }

    /**
     * 보류 중인 점수 일괄 처리
     */
    async processPendingScores(userId) {
        if (!userId) return;
        const pendingKey = STORAGE_KEYS.PENDING_SCORES;
        const pendingJson = localStorage.getItem(pendingKey);
        if (!pendingJson) return;

        let pendingScores = [];
        try {
            pendingScores = JSON.parse(pendingJson);
        } catch (e) {
            localStorage.removeItem(pendingKey);
            return;
        }

        if (pendingScores.length === 0) return;

        console.log(`[Supabase] 오프라인 점수 동기화 시작 (${pendingScores.length}건)`);

        let successCount = 0;
        const remainingScores = [];

        for (const item of pendingScores) {
            // 다른 유저의 데이터는 처리하지 않음 (보안/무결성)
            if (item.userId !== userId) {
                // 본인이 아니면 남겨두거나 폐기? -> 남겨두기 (다중 접속 환경 고려 미비하지만 안전하게)
                remainingScores.push(item);
                continue;
            }

            // 1주일 지난 데이터 폐기
            if (
                new Date().getTime() - new Date(item.timestamp).getTime() >
                7 * 24 * 60 * 60 * 1000
            ) {
                continue;
            }

            try {
                // RPC 직접 호출 (submitScore 재호출 시 무한 루프 가능성 배제 위해 raw RPC 사용)
                const { error } = await this.client.rpc('submit_score', {
                    p_user_id: item.userId,
                    p_score: item.score
                });

                if (error) throw error;

                successCount++;
                console.log(`[Supabase] Sync Success: ${item.score}`);

                // 로깅 (Delayed Log)
                this.logger?.log('GAMEPLAY', 'SCORE_SUBMIT_DELAYED', {
                    score: item.score,
                    original_time: item.timestamp
                });
            } catch (err) {
                console.error('[Supabase] Sync Fail (Retrying later):', err);
                remainingScores.push(item);
            }
        }

        if (remainingScores.length > 0) {
            localStorage.setItem(pendingKey, JSON.stringify(remainingScores));
        } else {
            localStorage.removeItem(pendingKey);
        }

        if (successCount > 0) {
            console.log('[Supabase] 오프라인 점수 동기화 완료');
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
            this.logger?.log('GAMEPLAY', 'DAILY_REWARD_CLAIMED', {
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
                .maybeSingle();

            if (error) throw error;
            return data?.name_change_count || 0;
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
            // 중복 검사 (DB)
            const { count: dupCount, error: dupError } = await this.client
                .from('user_profiles')
                .select('*', { count: 'exact', head: true })
                .eq('player_name', cleanedName)
                .neq('id', userId); // 내 현재 이름은 아니겠지만 혹시 모르니 제외

            if (dupError) throw dupError;
            if (dupCount > 0) {
                return { success: false, error: '이미 사용 중인 이름입니다.' };
            }

            const currentCount = await this.getNameChangeCount(userId);
            const { error } = await this.client
                .from('user_profiles')
                .update({
                    player_name: cleanedName,
                    name_change_count: currentCount + 1,
                    updated_at: new Date().toISOString()
                })
                .eq('id', userId);

            if (error) {
                // 혹시 모를 Race Condition에 의한 중복 에러 처리
                if (error.code === '23505') {
                    return { success: false, error: '이미 사용 중인 이름입니다.' };
                }
                throw error;
            }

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
            return { success: false, error: error.message || '업데이트 실패' };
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
                .maybeSingle();

            if (error) throw error;
            return data?.shield_count ?? null; // 데이터가 없으면 null 리턴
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
            this.logger?.log('GAMEPLAY', 'SHIELD_GRANT', {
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
            this.logger?.log('GAMEPLAY', 'RANK_REWARD', {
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

        // 테스트 유저는 접속 로그 제외
        if (this.profile?.is_test === true) {
            this._hasLoggedAccess = true;
            return;
        }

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

            // 유저 프로필의 device_info와 country 업데이트 (필요한 경우)
            const deviceInfo = this._parseDeviceInfo(enrichedMetadata.userAgent);
            const updateData = {
                device_info: deviceInfo,
                updated_at: new Date().toISOString()
            };

            // device_id가 metadata에 있으면 같이 업데이트
            if (metadata.device_id) {
                updateData.device_id = metadata.device_id;
            }

            await this.client.from('user_profiles').update(updateData).eq('id', userId);
        } catch (err) {
            console.error('[Supabase] logAccess Error:', err);
        }
    }

    /**
     * User Agent 문자열에서 기기 정보 추출
     * @param {string} ua
     * @returns {string}
     */
    _parseDeviceInfo(ua) {
        if (!ua) return 'Unknown';

        let os = 'Unknown';
        let browser = 'Unknown';

        // OS 감지
        if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
        else if (ua.includes('Android')) os = 'Android';
        else if (ua.includes('Windows')) os = 'Windows';
        else if (ua.includes('Macintosh')) os = 'Mac';
        else if (ua.includes('Linux')) os = 'Linux';

        // 브라우저/플랫폼 감지
        if (ua.includes('Toss') || ua.includes('AppsInToss')) {
            browser = 'Toss';
            // Toss인 경우 UA 마지막에 기기명이 붙는 경우가 있음 (예: ... iPhone)
            if (ua.endsWith(' iPhone')) os = 'iPhone';
            else if (ua.endsWith(' Android')) os = 'Android';
        } else if (ua.includes('Chrome')) browser = 'Chrome';
        else if (ua.includes('Safari')) browser = 'Safari';
        else if (ua.includes('Firefox')) browser = 'Firefox';
        else if (ua.includes('Edge')) browser = 'Edge';

        if (os === 'Unknown' && browser === 'Unknown') return 'Unknown';
        if (os === 'Unknown') return browser;
        if (browser === 'Unknown') return os;

        return `${os} (${browser})`;
    }
}

export const supabaseManager = new SupabaseManager();
export default SupabaseManager;
