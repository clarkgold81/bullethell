import { createClient } from '@supabase/supabase-js';
import CONFIG from '../../config/Config.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { delay } from '../../utils/AsyncUtils.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { persistenceService } from '../../services/PersistenceService.js';

/**
 * Supabase 매니저
 * 유저 프로필, 랭킹, 보상 데이터를 관리합니다.
 */
class SupabaseManager {
    constructor() {
        this.client = createClient(CONFIG.supabase.url, CONFIG.supabase.anonKey);
        this.logger = null;
        this.profile = null; // 현재 로그인된 유저의 프로필 데이터 캐시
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
     * KST(한국 표준시) 기준으로 가장 최근 00:00의 UTC ISO 문자열 반환
     */
    _getKSTDailyResetTime() {
        const now = new Date();
        const kstOffset = 9 * 60; // minutes
        // UTC 시간에서 9시간을 더해 KST 기준 날짜를 계산
        const kstTime = new Date(now.getTime() + kstOffset * 60 * 1000);
        const y = kstTime.getUTCFullYear();
        const m = kstTime.getUTCMonth();
        const d = kstTime.getUTCDate();

        // KST 기준 오늘의 00:00:00 (UTC 타임스탬프로 생성 후 9시간 차감)
        const kstMidnight = new Date(Date.UTC(y, m, d, 0, 0, 0));
        const resetTime = new Date(kstMidnight.getTime() - kstOffset * 60 * 1000);
        return resetTime.toISOString();
    }

    /**
     * 브라우저 언어 설정을 기반으로 국가 코드 추정
     * @returns {string} 'KR', 'US', 'JP' 등
     */
    _detectCountry() {
        if (typeof navigator === 'undefined' || !navigator.language) return 'US';
        try {
            const lang = navigator.language;
            if (lang.includes('-')) {
                return lang.split('-')[1].toUpperCase();
            }
            const langCode = lang.toLowerCase();
            if (langCode === 'ko') return 'KR';
            if (langCode === 'ja') return 'JP';
            if (langCode === 'zh') return 'CN';
            return 'US';
        } catch (e) {
            return 'US';
        }
    }

    /**
     * 유저 프로필 조회 (통합 뷰인 profiles 사용)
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
                // [Fix] profiles 뷰 대신 물리 테이블들을 직접 조인/조회하여
                // 뷰 캐싱 지연을 원천적으로 방지합니다. (user_profiles + user_stats + user_assets)
                const { data, error } = await this.client
                    .from('user_profiles')
                    .select('*, user_stats(*), user_assets(*)')
                    .eq('id', userId)
                    .maybeSingle();

                if (error) {
                    throw error;
                }

                if (data) {
                    // 뷰(profiles) 형태와 맞추기 위해 정규화
                    const stats = data.user_stats?.[0] || data.user_stats || {};
                    const assets = data.user_assets?.[0] || data.user_assets || {};
                    const profile = {
                        ...data,
                        // stats 필드
                        score: stats.score || 0,
                        daily_score: stats.daily_score || 0,
                        daily_updated_at: stats.daily_updated_at,
                        high_score: stats.high_score || 0,
                        play_count: stats.play_count || 0,
                        // assets 필드
                        shield_count: assets.shield_count || 0,
                        last_claim_time: assets.last_claim_time,
                        daily_current_day: assets.daily_current_day || 1,
                        last_ad_shield_time: assets.last_ad_shield_time,
                        last_rank_reward_time: assets.last_rank_reward_time,
                        // profile 필드
                        gold_medals: data.gold_medals || 0,
                        silver_medals: data.silver_medals || 0,
                        bronze_medals: data.bronze_medals || 0
                    };

                    // [Sync] 로그인된 본인 프로필이면 로컬 스토리지 강제 동기화 (SSoT)
                    if (this.profile && this.profile.id === userId) {
                        persistenceService.syncFromServer(profile);
                    }

                    return profile;
                }
                return null;
            } catch (error) {
                lastError = error;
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
            // [Fix] profiles 뷰 대신 물리 테이블 직접 조회 (캐싱 지연 방지)
            const { data, error } = await this.client
                .from('user_profiles')
                .select('*, user_stats(*), user_assets(*)')
                .eq('device_id', deviceId)
                .order('updated_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (error) throw error;

            if (data) {
                // profile 정규화 (getUserProfile과 동일)
                const stats = data.user_stats?.[0] || data.user_stats || {};
                const assets = data.user_assets?.[0] || data.user_assets || {};
                return {
                    ...data,
                    score: stats.score || 0,
                    high_score: stats.high_score || 0,
                    play_count: stats.play_count || 0,
                    shield_count: assets.shield_count || 0
                };
            }
            return null;
        } catch (error) {
            console.error('[Supabase] 기기 ID 조회 실패:', error);
            return null;
        }
    }

    /**
     * 유저 초기화 및 로컬 마이그레이션 (SSoT 전환 대응)
     */
    async ensureUserInitialized(userId, deviceId = null, legacyDeviceId = null) {
        if (!userId) return null;
        this.logger?.log('SYSTEM', 'USER_INIT_START', { user_id: userId });

        try {
            // 1단계: 현재 UID로 프로필이 있는지 확인
            let profile = await this.getUserProfile(userId);

            // 2단계: 프로필이 없고 기기 ID가 있다면, 기기 ID로 기존 유저 검색 (계정 복구)
            // [Fix] 계정 삭제 직후 진입 플래그가 있다면 자동 복구 건너뜀
            const skipVal = persistenceService.getItem(STORAGE_KEYS.SKIP_RECOVERY);
            const skipRecovery = skipVal === true || skipVal === 'true';

            if (!profile && (deviceId || legacyDeviceId) && !skipRecovery) {
                // ... (이전 계정 복구 로직 유지)
                let oldProfile = await this.getUserByDeviceId(deviceId || legacyDeviceId);
                if (oldProfile) {
                    profile = oldProfile;
                    this.logger?.log('SYSTEM', 'USER_RECOVERED_BY_DEVICE', { user_id: profile.id });
                }
            }

            // 사용한 플래그 제거 (첫 진입 1회만 유효)
            if (skipRecovery) {
                persistenceService.setItem(STORAGE_KEYS.SKIP_RECOVERY, null);
            }

            if (!profile) {
                // 신규 유저 생성 (isDev에 따른 테스트 플래그 설정)
                const isTest = CONFIG.isDev;
                const { data, error } = await this.client
                    .from('user_profiles')
                    .insert([{ id: userId, device_id: deviceId, is_test: isTest }])
                    .select()
                    .single();

                if (error) throw error;
                profile = data;
                this.logger?.log('SYSTEM', 'USER_CREATED', { user_id: userId });
            }

            // [Fix] 기존 유저의 프로필인 경우 필수 정보 보강 (country, device_id 등)
            if (profile) {
                const updates = {};
                if (!profile.country) {
                    updates.country = this._detectCountry();
                }
                if (!profile.device_id && deviceId) {
                    updates.device_id = deviceId;
                }
                if (Object.keys(updates).length > 0) {
                    try {
                        const { error: updateError } = await this.client
                            .from('user_profiles')
                            .update(updates)
                            .eq('id', profile.id);
                        if (!updateError) {
                            Object.assign(profile, updates);
                            this.logger?.log('SYSTEM', 'USER_PROFILE_AUGMENTED', { updates });
                        }
                    } catch (e) {
                        console.warn('[Supabase] Profile augmentation failed:', e);
                    }
                }
            }

            this.profile = profile;

            // 3단계: [Sync] 서버 데이터를 메모리 캐시로 동기화 (Server-First 전략)
            // 로그인 직후에는 항상 서버 데이터가 로컬 스토리지보다 우선해야 함
            persistenceService.syncFromServer(profile);

            // 구 마이그레이션 플래그 정리
            persistenceService.setItem(STORAGE_KEYS.MIGRATION_COMPLETE, null);
            this.logger?.log('SYSTEM', 'SERVER_SYNC_COMPLETE', { user_id: userId });

            // 4단계: 이벤트 전파 (UI 갱신용)
            if (profile) {
                eventBus.emit(EVENTS.USER.PROFILE_UPDATED, {
                    ...profile,
                    medals: {
                        gold: profile.gold_medals || 0,
                        silver: profile.silver_medals || 0,
                        bronze: profile.bronze_medals || 0
                    }
                });
            }

            return profile;
        } catch (error) {
            this.logger?.error('USER_INIT_FAIL', error);
            return null;
        }
    }

    /**
     * 점수 제출
     */
    async submitScore(userId, score, metadata = {}) {
        if (!userId || score === undefined || score === null) {
            return { success: false, error: 'Invalid Parameters' };
        }

        const safeScore = Math.max(0, Math.floor(score));
        let performFallback = false;

        try {
            const { data, error } = await this.client.rpc('submit_score', {
                p_user_id: userId,
                p_score: safeScore
            });

            if (error) throw error;

            let isNewRecord = data?.isNewRecord === true;
            let rank = data?.rank || 0;
            let dailyRank = data?.dailyRank || 0;

            // [Refactor] The response rank is based on the updated MAX score.
            // If the user wants the rank of the CURRENT score (safeScore), we need to query explicitly
            // IF it wasn't a new record (if it was, the updated rank IS the current rank).
            let currentScoreRank = rank;
            let currentScoreDailyRank = dailyRank;

            if (!isNewRecord) {
                // Not a new record, so 'rank' describes the user's BEST score.
                // We must query to find where 'safeScore' stands.
                try {
                    const [sr, sdr] = await Promise.all([
                        this.getScoreRank(safeScore, 'all'),
                        this.getScoreRank(safeScore, 'daily')
                    ]);
                    currentScoreRank = sr;
                    currentScoreDailyRank = sdr;
                } catch (e) {
                    console.warn('[Supabase] Failed to fetch current score rank:', e);
                }
            } else if (rank === 0 || dailyRank === 0) {
                performFallback = true;
            }

            // [Fallback] RPC 결과에 등수가 누락된 경우 (0인 경우 포함) 직접 조회 시도
            if (performFallback) {
                console.log('[Supabase] 등수 정보 누락으로 폴백 조회 시도...');
                try {
                    const [overallEntry, dailyEntry] = await Promise.all([
                        this.getUserEntry(userId, 'all'),
                        this.getUserEntry(userId, 'daily')
                    ]);
                    if (overallEntry) {
                        rank = overallEntry.rank;
                        // If it was a new record (or we are falling back), assume current score matches profile
                        currentScoreRank = overallEntry.rank;
                    }
                    if (dailyEntry) {
                        dailyRank = dailyEntry.rank;
                        currentScoreDailyRank = dailyEntry.rank;
                    }
                    console.log('[Supabase] 폴백 조회 결과:', { rank, dailyRank });
                } catch (e) {
                    console.warn('[Supabase] 등수 폴백 조회 실패:', e);
                }
            }

            const effectivePrevDaily =
                this.profile && this.isTodayKST(this.profile.daily_updated_at)
                    ? this.profile.daily_score
                    : 0;

            const isDailyNewRecord = safeScore > effectivePrevDaily;

            // [Refactor] 신기록 여부와 상관없이 모든 등수 정보를 반환하도록 변경 (사용자 요청: 뱃지 노출 빈도 상향)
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
                rank: rank || 0,
                daily_rank: dailyRank || 0,
                ...metadata
            });

            return {
                success: true,
                rank: isNewRecord ? (rank || 0) : 0,
                dailyRank: isDailyNewRecord ? (dailyRank || 0) : 0,
                currentScoreRank: currentScoreRank || 0,
                currentScoreDailyRank: currentScoreDailyRank || 0,
                isNewRecord: isNewRecord,
                isDailyNewRecord: isDailyNewRecord
            };
        } catch (error) {
            console.error('[Supabase] 점수 제출 실패:', error);
            this.logger?.logError('SCORE_SUBMIT_FAIL', error, { score: safeScore });
            this._savePendingScore(userId, safeScore, metadata);
            return {
                success: false,
                rank: 0,
                dailyRank: 0,
                currentScoreRank: 0,
                currentScoreDailyRank: 0,
                offline: true
            };
        }
    }

    /**
     * 오프라인 점수 저장 (Offline Queue)
     */
    _savePendingScore(userId, score, metadata) {
        try {
            const pendingKey = STORAGE_KEYS.PENDING_SCORES;
            let pendingScores = persistenceService.getItem(pendingKey, []);

            pendingScores.push({
                userId,
                score,
                metadata,
                timestamp: new Date().toISOString()
            });

            if (pendingScores.length > 5) {
                pendingScores.sort(
                    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
                );
                pendingScores = pendingScores.slice(0, 5);
            }

            persistenceService.setItem(pendingKey, pendingScores);
            console.log('[Supabase] 점수 오프라인 저장 완료');
        } catch (e) {
            console.error('[Supabase] 로컬 저장 실패:', e);
        }
    }

    /**
     * 보류 중인 오프라인 점수 일괄 처리
     */
    async processPendingScores(userId) {
        if (!userId) return;
        const pendingKey = STORAGE_KEYS.PENDING_SCORES;
        let pendingScores = persistenceService.getItem(pendingKey, []);
        if (!pendingScores || pendingScores.length === 0) return;

        console.log(`[Supabase] 오프라인 점수 동기화 시작 (${pendingScores.length}건)`);

        let successCount = 0;
        const remainingScores = [];

        for (const item of pendingScores) {
            if (item.userId !== userId) {
                remainingScores.push(item);
                continue;
            }

            // 1주일 경과 데이터는 제외
            if (
                new Date().getTime() - new Date(item.timestamp).getTime() >
                7 * 24 * 60 * 60 * 1000
            ) {
                continue;
            }

            try {
                const { error } = await this.client.rpc('submit_score', {
                    p_user_id: item.userId,
                    p_score: item.score
                });

                if (error) throw error;

                successCount++;
                console.log(`[Supabase] 동기화 성공: ${item.score}`);

                this.logger?.log('GAMEPLAY', 'SCORE_SUBMIT_DELAYED', {
                    score: item.score,
                    original_time: item.timestamp
                });
            } catch (err) {
                console.error('[Supabase] 동기화 실패 (나중에 재시도):', err);
                remainingScores.push(item);
            }
        }

        if (remainingScores.length > 0) {
            persistenceService.setItem(pendingKey, remainingScores);
        } else {
            persistenceService.setItem(pendingKey, null);
        }

        if (successCount > 0) {
            console.log('[Supabase] 오프라인 점수 동기화 완료');
        }
    }

    async getLeaderboard(limit = 20, mode = 'daily', currentUserId = null) {
        if (!this.client) return [];
        try {
            let query;
            let scoreField = 'score';

            if (mode === 'medals') {
                // [New] 메달 순위: user_profiles 테이블에서 직접 조회
                query = this.client
                    .from('user_profiles')
                    .select('id, player_name, gold_medals, silver_medals, bronze_medals, user_stats(score)')
                    .or('gold_medals.gt.0,silver_medals.gt.0,bronze_medals.gt.0')
                    .order('gold_medals', { ascending: false })
                    .order('silver_medals', { ascending: false })
                    .order('bronze_medals', { ascending: false });
            } else {
                scoreField = mode === 'daily' ? 'daily_score' : 'score';
                query = this.client.from('user_stats').select(`
                        user_id,
                        ${scoreField},
                        daily_updated_at,
                        user_profiles(player_name, gold_medals, silver_medals, bronze_medals)
                    `);

                if (mode === 'daily') {
                    const resetTime = this._getKSTDailyResetTime();
                    query = query
                        .filter('daily_updated_at', 'gte', resetTime)
                        .gt('daily_score', 0)
                        .order('daily_score', { ascending: false });
                } else {
                    query = query.gt('score', 0).order('score', { ascending: false });
                }
            }

            const { data, error } = await query.limit(limit);
            if (error) throw error;

            return data.map((item, index) => {
                let profile;
                let userId;
                let score;
                let date;

                if (mode === 'medals') {
                    profile = item;
                    userId = item.id;
                    const stats = (Array.isArray(item.user_stats) ? item.user_stats[0] : item.user_stats) || {};
                    score = stats.score || 0;
                    date = '-';
                } else {
                    const profileArr = item.user_profiles;
                    profile = (Array.isArray(profileArr) ? profileArr[0] : profileArr) || {};
                    userId = item.user_id;
                    score = item[scoreField];
                    date = item.daily_updated_at
                        ? new Date(item.daily_updated_at).toLocaleDateString()
                        : '-';
                }

                // [Fix] ID 비교 시 대소문자 무시 및 형변환 적용 (isMe 판정 정확도 향상)
                const itemUserId = String(userId || '').toLowerCase();
                const targetUserId = String(currentUserId || '').toLowerCase();
                const isMe = targetUserId ? itemUserId === targetUserId : false;

                // [Sync] player_name 결정 원칙: 메모리 캐시(최신) > 서버 조인 결과 > 유저 ID
                let name = userId; // 기본값
                if (profile && profile['player_name']) {
                    name = profile['player_name'];
                }

                // 본인인 경우 메모리 캐시(설정창과 동일한 데이터) 강제 적용
                if (isMe) {
                    const cachedName = persistenceService.getItem(STORAGE_KEYS.PLAYER_NAME);
                    if (cachedName) {
                        name = cachedName;
                    } else if (this.profile && this.profile.player_name) {
                        name = this.profile.player_name;
                    }
                }

                // 메달 정보 추출
                const gold = profile?.gold_medals || 0;
                const silver = profile?.silver_medals || 0;
                const bronze = profile?.bronze_medals || 0;
                return {
                    id: userId,
                    name: name,
                    score: score,
                    rank: index + 1,
                    date: date,
                    isMe: isMe,
                    medals: {
                        gold: gold || 0,
                        silver: silver || 0,
                        bronze: bronze || 0
                    }
                };
            });
        } catch (error) {
            console.error('[Supabase] 리더보드 조회 실패:', error);
            this.logger?.logError('LEADERBOARD_FETCH_FAIL', error, { mode });
            return [];
        }
    }

    /**
     * 자신의 순위 정보 조회
     */
    async getUserEntry(userId, mode = 'daily') {
        if (!this.client || !userId) return null;
        try {
            const scoreField = mode === 'daily' ? 'daily_score' : 'score';
            const profile = await this.getUserProfile(userId);
            if (!profile) return null;

            let rank = 0;
            let scoreValue = profile[scoreField];

            if (mode === 'medals') {
                // [New] 메달 순위 계산 (Gold > Silver > Bronze)
                const g = profile.gold_medals || 0;
                const s = profile.silver_medals || 0;
                const b = profile.bronze_medals || 0;

                if (g > 0 || s > 0 || b > 0) {
                    const { count: c, error: e } = await this.client
                        .from('user_profiles')
                        .select('*', { count: 'exact', head: true })
                        .or(
                            `gold_medals.gt.${g},and(gold_medals.eq.${g},silver_medals.gt.${s}),and(gold_medals.eq.${g},silver_medals.eq.${s},bronze_medals.gt.${b})`
                        );
                    if (e) throw e;
                    rank = (c || 0) + 1;
                } else {
                    rank = 0; // 메달이 없으면 순위 없음
                }
                scoreValue = profile.score; // 메달 탭에서는 전체 최고 점수를 표시
            } else {
                const { count, error } = await this.client
                    .from('user_stats')
                    .select('*', { count: 'exact', head: true })
                    .gt(scoreField, scoreValue);

                if (mode === 'daily') {
                    const resetTime = this._getKSTDailyResetTime();
                    // [Fix] countQuery 대신 직접 await 하여 필터 적용
                    const { count: dc, error: de } = await this.client
                        .from('user_stats')
                        .select('*', { count: 'exact', head: true })
                        .gt('daily_score', profile.daily_score)
                        .filter('daily_updated_at', 'gte', resetTime);
                    if (de) throw de;
                    rank = (dc || 0) + 1;
                } else {
                    if (error) throw error;
                    rank = (count || 0) + 1;
                }
            }

            let name = profile.player_name;
            // [Fix] getUserEntry에서도 본인인 경우 메모리 캐시 우선 사용
            const cachedName = persistenceService.getItem(STORAGE_KEYS.PLAYER_NAME);
            if (cachedName) {
                name = cachedName;
            } else if (this.profile && this.profile.id === userId && this.profile.player_name) {
                name = this.profile.player_name;
            }

            return {
                id: userId,
                name: name,
                score: scoreValue,
                rank: rank,
                date: profile.daily_updated_at
                    ? new Date(profile.daily_updated_at).toLocaleDateString()
                    : '-',
                isMe: true,
                medals: {
                    gold: profile.gold_medals || 0,
                    silver: profile.silver_medals || 0,
                    bronze: profile.bronze_medals || 0
                }
            };
        } catch (error) {
            console.error('[Supabase] 자신의 순위 조회 실패:', error);
            return null;
        }
    }

    /**
     * 특정 점수의 순위 계산 (current score ranking)
     */
    async getScoreRank(score, mode = 'daily') {
        if (!this.client) return 0;
        try {
            const scoreField = mode === 'daily' ? 'daily_score' : 'score';
            let countQuery = this.client
                .from('user_stats')
                .select('*', { count: 'exact', head: true })
                .gt(scoreField, score);

            if (mode === 'daily') {
                const resetTime = this._getKSTDailyResetTime();
                countQuery = countQuery.filter('daily_updated_at', 'gte', resetTime);
            }

            const { count, error } = await countQuery;
            if (error) throw error;

            return (count || 0) + 1;
        } catch (error) {
            console.error('[Supabase] 점수 순위 계산 실패:', error);
            return 0;
        }
    }

    /**
     * 일일 보상 데이터 조회
     */
    async getDailyRewardData(userId) {
        if (!this.client || !userId) return null;
        try {
            // [Fix] user_profiles 대신 실제로 데이터가 있는 user_assets를 조회하여
            // 신규 가입자 한정이 아닌 실제 보상 수령 상태를 정확히 체크합니다.
            const { data, error } = await this.client
                .from('user_assets')
                .select('last_claim_time, daily_current_day')
                .eq('user_id', userId)
                .maybeSingle();

            if (error) throw error;
            if (!data) return null;

            return {
                lastClaimTime: data.last_claim_time ? new Date(data.last_claim_time) : null,
                currentDay: data.daily_current_day || 1
            };
        } catch (error) {
            console.error('[Supabase] 일일 보상 데이터 조회 실패:', error);
            return null;
        }
    }

    /**
     * 일일 보상 수령 (Secure RPC)
     */
    async claimDailyReward(userId) {
        if (!userId) return { success: false };

        if (this._claimingDailyReward) {
            console.warn('[Supabase] 일일 보상 수령 시도 중 (중복 차단)');
            return { success: false, error: 'ALREADY_IN_PROGRESS' };
        }
        this._claimingDailyReward = true;

        try {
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
            // [Fix] profiles 뷰 대신 물리 테이블 user_profiles를 직접 쿼리하여
            // 이름 변경 후 즉시 반영되도록 합니다. (뷰 지연 방지)
            const { data, error } = await this.client
                .from('user_profiles')
                .select('name_change_count')
                .eq('id', userId)
                .maybeSingle();

            if (error) throw error;
            return data?.name_change_count ?? 0;
        } catch (error) {
            console.error('[Supabase] 이름 변경 횟수 조회 실패:', error);
            return 0;
        }
    }

    /**
     * 플레이어 이름 업데이트
     */
    async updatePlayerName(userId, newName, oldName) {
        if (!userId || !newName) return { success: false, error: 'Invalid Params' };

        const cleanedName = newName.trim().substring(0, 15);
        if (cleanedName.length < 2) {
            return { success: false, error: 'NAME_TOO_SHORT' };
        }

        try {
            // 중복 검사
            const { count: dupCount, error: dupError } = await this.client
                .from('profiles')
                .select('*', { count: 'exact', head: true })
                .eq('player_name', cleanedName)
                .neq('id', userId);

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
                if (error.code === '23505') {
                    return { success: false, error: '이미 사용 중인 이름입니다.' };
                }
                throw error;
            }

            // [Sync] 로컬 프로필 캐시 및 고유 캐시 필드 갱신
            if (this.profile) {
                this.profile.player_name = cleanedName;
                this.profile.name = cleanedName; // profiles 뷰 호환성
                this.profile.name_change_count = currentCount + 1;
            }

            // [Sync] 로컬 스토리지 동기화 (PersistenceService SSoT)
            persistenceService.setItem(STORAGE_KEYS.PLAYER_NAME, cleanedName);

            this.logger?.log('GAMEPLAY', 'NAME_CHANGE', {
                user_id: userId,
                old_count: currentCount,
                old_name: oldName || 'unknown',
                new_name: cleanedName
            });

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
     * 사용자 이름 업데이트 (하위 호환성 및 Strategy 대응용 별칭)
     */
    async updateUserName(userId, newName, oldName) {
        return await this.updatePlayerName(userId, newName, oldName);
    }

    /**
     * 계정 삭제
     * user_profiles 테이블에서 유저 데이터를 삭제합니다.
     */
    async deleteAccount(userId) {
        if (!this.client || !userId) return;
        try {
            const { error } = await this.client.from('user_profiles').delete().eq('id', userId);

            if (error) throw error;

            this.logger?.log('GAMEPLAY', 'USER_DELETED', { user_id: userId });
        } catch (error) {
            console.error('[Supabase] 계정 삭제 실패:', error);
            throw error;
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
            return data?.shield_count ?? null;
        } catch (error) {
            console.error('[Supabase] 실드 개수 조회 실패:', error);
            return null;
        }
    }

    /**
     * 플레이 횟수 조회 (user_stats)
     */
    async getPlayCount(userId) {
        if (!this.client || !userId) return 0;
        try {
            const { data, error } = await this.client
                .from('user_stats')
                .select('play_count')
                .eq('user_id', userId)
                .maybeSingle();

            if (error) throw error;
            return data?.play_count || 0;
        } catch (error) {
            console.error('[Supabase] 플레이 횟수 조회 실패:', error);
            return 0;
        }
    }

    /**
     * 플레이 횟수 증가
     */
    async incrementPlayCount(userId) {
        if (!this.client || !userId) return 0;
        try {
            // RPC가 있다면 가장 좋지만, 없다면 rpc 호출 시도 후 catch에서 fallback
            // 여기서는 안전하게 RPC 'increment_play_count'를 호출한다고 가정
            // 만약 RPC가 없다면, 직접 update 방식을 사용 (concurrency 이슈 감수)

            const { data, error } = await this.client.rpc('increment_play_count', {
                p_user_id: userId
            });

            if (error) {
                // RPC가 없을 경우 Fallback: Get -> Update
                if (
                    error.code === '42883' ||
                    error.message.includes('function') ||
                    error.message.includes('not found')
                ) {
                    const current = await this.getPlayCount(userId);
                    const next = current + 1;
                    const { error: updateError } = await this.client
                        .from('user_stats')
                        .upsert({ user_id: userId, play_count: next }, { onConflict: 'user_id' });

                    if (updateError) throw updateError;
                    return next;
                }
                throw error;
            }

            return data;
        } catch (error) {
            console.error('[Supabase] 플레이 횟수 증가 실패:', error);
            return 0;
        }
    }

    /**
     * 실드 지급 (Secure RPC)
     */
    async grantShield(userId, amount = 1) {
        if (!this.client || !userId) return { success: false };
        try {
            const { data, error } = await this.client.rpc('increment_shield', {
                p_user_id: userId,
                p_amount: amount
            });

            if (error) throw error;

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
            const { data, error } = await this.client.rpc('use_shield', {
                p_user_id: userId
            });

            if (error) throw error;

            if (data && data.success === false) {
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
     * 광고 시청 후 실드 수령 (6시간 윈도우 기반)
     */
    async claimAdShield(userId) {
        if (!this.client || !userId) return { success: false };
        try {
            const { data, error } = await this.client.rpc('claim_ad_shield', {
                p_user_id: userId
            });

            if (error) throw error;

            return data; // { success, shieldCount, lastUpdateTime } OR { success, error, next_reset }
        } catch (error) {
            console.error('[Supabase] 광고 실드 수령 실패:', error);
            this.logger?.logError('AD_SHIELD_CLAIM_FAIL', error);
            return { success: false, error: 'SERVER_ERROR' };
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
            const profile = await this.getUserProfile(userId);
            const prevShields = profile?.shield_count || 0;

            const { data, error } = await this.client.rpc('claim_rank_reward', {
                p_user_id: userId
            });

            if (error) throw error;

            const newShields = data.shieldCount || 0;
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
     */
    async logAccess(userId, metadata = {}) {
        if (!userId) return;
        if (this._hasLoggedAccess) return;

        // 테스트 유저는 접속 로그 제외 (필요 시 주석 해제)
        // if (this.profile?.is_test === true) {
        //     this._hasLoggedAccess = true;
        //     return;
        // }

        try {
            this._hasLoggedAccess = true;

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

            const deviceInfo = this._parseDeviceInfo(enrichedMetadata.userAgent);
            const updateData = {
                device_info: deviceInfo,
                updated_at: new Date().toISOString()
            };

            if (metadata.device_id) {
                updateData.device_id = metadata.device_id;
            }

            await this.client.from('user_profiles').update(updateData).eq('id', userId);
        } catch (err) {
            console.error('[Supabase] logAccess 에러:', err);
        }
    }

    /**
     * User Agent에서 기기 정보 추출
     */
    _parseDeviceInfo(ua) {
        if (!ua) return 'Unknown';

        let os = 'Unknown';
        let browser = 'Unknown';

        if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
        else if (ua.includes('Android')) os = 'Android';
        else if (ua.includes('Windows')) os = 'Windows';
        else if (ua.includes('Macintosh')) os = 'Mac';
        else if (ua.includes('Linux')) os = 'Linux';

        if (ua.includes('Toss') || ua.includes('AppsInToss')) {
            browser = 'Toss';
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
