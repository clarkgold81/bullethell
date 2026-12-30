import { createClient } from '@supabase/supabase-js';
import CONFIG from '../../config/Config.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { delay } from '../../utils/AsyncUtils.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { persistenceService } from '../../services/PersistenceService.js';
import { getCurrentCountry, normalizeCountryCode } from '../../utils/CountryUtil.js';
import { getKstDateKey } from '../../services/DailyMissionService.js';

/**
 * Supabase 매니저
 * 유저 프로필, 랭킹, 보상 데이터를 관리합니다.
 */
class SupabaseManager {
    constructor() {
        this.client = createClient(CONFIG.supabase.url, CONFIG.supabase.anonKey, {
            auth: {
                flowType: 'implicit',
                detectSessionInUrl: true,
                persistSession: true
            }
        });
        this.logger = null;
        this.profile = null; // 현재 로그인된 유저의 프로필 데이터 캐시
        this._claimingDailyReward = false;
        this._hasLoggedAccess = false; // 세션 당 1회 로깅 제한
        this.rankSnapshot = null;
        this.rankSnapshotFetchedAt = 0;
        this.rankSnapshotUserScores = new Map();
        this.rankSnapshotPromise = null;
        this.RANK_SNAPSHOT_TTL = 5 * 60 * 1000;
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
     * @returns {string} 'KR', 'US', 'JP' 등
     */
    _detectCountry() {
        return getCurrentCountry();
    }

    /**
     * 현재 유저의 국가 코드 (저장된 프로필 country 우선, 없으면 환경 추정).
     * 국가별 리더보드 탭/칩에서 사용한다.
     * @returns {string} ISO alpha-2 국가 코드
     */
    getCurrentCountryCode() {
        return normalizeCountryCode(this.profile?.country) || this._detectCountry();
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
                        // stats field
                        score: stats.score || 0,
                        high_score: stats.high_score || 0,
                        play_count: stats.play_count || 0,
                        // assets field
                        last_claim_time: assets.last_claim_time,
                        daily_current_day: assets.daily_current_day || 1,
                        // profile field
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
                    play_count: stats.play_count || 0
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

            // 2단계: 기기 ID로 기존 프로필이 있어도 로그인 ID와 다르면 그 프로필은 사용하지 않는다.
            // (복구된 프로필을 쓰면 로그인 ID에는 프로필이 없어 점수/이름이 저장되지 않음)
            const skipVal = persistenceService.getItem(STORAGE_KEYS.SKIP_RECOVERY);
            const skipRecovery = skipVal === true || skipVal === 'true';
            let deviceIdTaken = false;

            if (!profile && (deviceId || legacyDeviceId) && !skipRecovery) {
                const oldProfile = await this.getUserByDeviceId(deviceId || legacyDeviceId);
                if (oldProfile) {
                    deviceIdTaken = true;
                    this.logger?.log('SYSTEM', 'USER_DEVICE_ALREADY_REGISTERED', {
                        user_id: userId,
                        existing_id: oldProfile.id
                    });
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
                    .insert([
                        {
                            id: userId,
                            device_id: deviceIdTaken ? null : deviceId,
                            platform: CONFIG.PLATFORM,
                            is_test: isTest
                        }
                    ])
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
                if (!profile.platform) {
                    updates.platform = CONFIG.PLATFORM;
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
                    ...profile
                });

                // 5단계: [Access Log] 세션 접속 기록 남기기 (비동기 병렬 처리)
                this.logAccess(userId, { device_id: deviceId }).catch((err) =>
                    console.error('[Supabase] Access Log Error:', err)
                );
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

            // [Refactor] The response rank is based on the updated MAX score.
            // If the user wants the rank of the CURRENT score (safeScore), we need to query explicitly
            // IF it wasn't a new record (if it was, the updated rank IS the current rank).
            let currentScoreRank = rank;

            if (!isNewRecord) {
                // Not a new record, so 'rank' describes the user's BEST score.
                // We must query to find where 'safeScore' stands.
                try {
                    currentScoreRank = await this.getScoreRank(safeScore, 'all');
                } catch (e) {
                    console.warn('[Supabase] Failed to fetch current score rank:', e);
                }
            } else if (rank === 0) {
                performFallback = true;
            }

            // [Fallback] RPC 결과에 등수가 누락된 경우 (0인 경우 포함) 직접 조회 시도
            if (performFallback) {
                console.log('[Supabase] 등수 정보 누락으로 폴백 조회 시도...');
                try {
                    const overallEntry = await this.getUserEntry(userId, 'all');
                    if (overallEntry) {
                        rank = overallEntry.rank;
                        // If it was a new record (or we are falling back), assume current score matches profile
                        currentScoreRank = overallEntry.rank;
                    }
                    console.log('[Supabase] 폴백 조회 결과:', { rank });
                } catch (e) {
                    console.warn('[Supabase] 등수 폴백 조회 실패:', e);
                }
            }

            if (this.profile) {
                if (isNewRecord) {
                    this.profile.score = safeScore;
                    this.preloadRankSnapshot(true).catch(() => {});
                }
            }

            this.logger?.log('GAMEPLAY', 'SCORE_SUBMIT', {
                score: safeScore,
                is_new_record: isNewRecord,
                rank: rank || 0,
                ...metadata
            });

            return {
                success: true,
                rank: isNewRecord ? (rank || 0) : 0,
                currentScoreRank: currentScoreRank || 0,
                currentDailyRank: Number(data?.dailyRank) || 0,
                isNewRecord: isNewRecord
            };
        } catch (error) {
            console.error('[Supabase] 점수 제출 실패:', error);
            this.logger?.logError('SCORE_SUBMIT_FAIL', error, { score: safeScore });
            this._savePendingScore(userId, safeScore, metadata);
            return {
                success: false,
                rank: 0,
                currentScoreRank: 0,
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

    _isMissingSchemaError(error) {
        const code = error?.code;
        return code === 'PGRST205' || code === 'PGRST202' || code === '42P01' || code === '42883';
    }

    getTodayKstDateKey() {
        return getKstDateKey();
    }

    async getLeaderboard(limit = 20, mode = 'all', currentUserId = null, countryCode = null) {
        if (!this.client) return [];
        const isDaily = mode === 'daily';
        if (isDaily && this._dailyScoresUnavailable) return [];
        try {
            // 국가 모드: user_profiles.country 로 필터 (inner join). 코드가 없으면 전체로 폴백.
            const country = mode === 'country' ? normalizeCountryCode(countryCode) : null;
            const profileSelect = country
                ? 'user_profiles!inner(player_name, country, equipped_skin)'
                : 'user_profiles(player_name, country, equipped_skin)';
            let query = this.client
                .from(isDaily ? 'daily_scores' : 'user_stats')
                .select(`user_id, score, ${profileSelect}`)
                .gt('score', 0);
            if (isDaily) {
                query = query.eq('date_kst', this.getTodayKstDateKey());
            }
            if (country) {
                query = query.eq('user_profiles.country', country);
            }
            const { data, error } = await query
                .order('score', { ascending: false })
                .limit(limit);
            if (error) throw error;

            return data.map((item, index) => {
                let profile;
                let userId;
                let score;
                let date;

                const profileArr = item.user_profiles;
                profile = (Array.isArray(profileArr) ? profileArr[0] : profileArr) || {};
                userId = item.user_id;
                score = item.score;
                date = '-';

                // [Fix] ID 비교 시 대소문자 무시 및 형변환 적용 (isMe 판정 정확도 향상)
                const itemUserId = String(userId || '').toLowerCase();
                const targetUserId = String(currentUserId || '').toLowerCase();
                const isMe = targetUserId ? itemUserId === targetUserId : false;

                // [Sync] player_name 결정 원칙: 메모리 캐시(최신) > 서버 조인 결과 > 'Player'
                let name = (profile && profile['player_name']) ? profile['player_name'] : 'Player';

                // 본인인 경우 메모리 캐시(설정창과 동일한 데이터) 강제 적용
                if (isMe) {
                    const cachedName = persistenceService.getItem(STORAGE_KEYS.PLAYER_NAME);
                    if (cachedName) {
                        name = cachedName;
                    } else if (this.profile && this.profile.player_name) {
                        name = this.profile.player_name;
                    }
                }

                if (!name || name === userId) {
                    name = 'Player';
                }

                return {
                    id: userId,
                    name: name,
                    score: score,
                    rank: index + 1,
                    date: date,
                    isMe: isMe,
                    country: normalizeCountryCode(profile?.country),
                    skin: profile?.equipped_skin || 'triangle'
                };
            });
        } catch (error) {
            if (isDaily && this._isMissingSchemaError(error)) {
                this._dailyScoresUnavailable = true;
                return [];
            }
            console.error('[Supabase] 리더보드 조회 실패:', error);
            this.logger?.logError('LEADERBOARD_FETCH_FAIL', error, { mode });
            return [];
        }
    }

    /**
     * 자신의 순위 정보 조회
     */
    async getUserEntry(userId, mode = 'all', countryCode = null) {
        if (!this.client || !userId) return null;
        const isDaily = mode === 'daily';
        if (isDaily && this._dailyScoresUnavailable) return null;
        try {
            const profile = await this.getUserProfile(userId);
            if (!profile) return null;

            const todayKst = isDaily ? this.getTodayKstDateKey() : null;

            let rank = 0;
            let scoreValue = profile.score;

            if (isDaily) {
                const { data: dailyRow, error: dailyErr } = await this.client
                    .from('daily_scores')
                    .select('score')
                    .eq('user_id', userId)
                    .eq('date_kst', todayKst)
                    .maybeSingle();
                if (dailyErr) throw dailyErr;
                scoreValue = dailyRow?.score || 0;
                if (scoreValue <= 0) {
                    return null;
                }
            }

            const country =
                mode === 'country'
                    ? normalizeCountryCode(countryCode) ||
                      normalizeCountryCode(profile.country)
                    : null;
            let countQuery = this.client
                .from(isDaily ? 'daily_scores' : 'user_stats')
                .select(
                    country ? 'user_id, user_profiles!inner(country)' : '*',
                    { count: 'exact', head: true }
                );
            if (isDaily) {
                countQuery = countQuery.eq('date_kst', todayKst);
            }
            if (country) {
                countQuery = countQuery.eq('user_profiles.country', country);
            }
            const { count, error } = await countQuery.gt('score', scoreValue);
            if (error) throw error;
            rank = (count || 0) + 1;

            let name = profile.player_name;
            // [Fix] getUserEntry에서도 본인인 경우 메모리 캐시 우선 사용
            const cachedName = persistenceService.getItem(STORAGE_KEYS.PLAYER_NAME);
            if (cachedName) {
                name = cachedName;
            } else if (this.profile && this.profile.id === userId && this.profile.player_name) {
                name = this.profile.player_name;
            }

            if (!name || name === userId) {
                name = 'Player';
            }

            return {
                id: userId,
                name: name,
                score: scoreValue,
                rank: rank,
                date: '-',
                isMe: true,
                country: normalizeCountryCode(profile.country),
                skin: profile.equipped_skin || 'triangle'
            };
        } catch (error) {
            if (isDaily && this._isMissingSchemaError(error)) {
                this._dailyScoresUnavailable = true;
                return null;
            }
            console.error('[Supabase] 자신의 순위 조회 실패:', error);
            return null;
        }
    }

    /**
     * 특정 점수의 순위 계산 (current score ranking)
     */
    async getScoreRank(score, mode = 'all', countryCode = null) {
        if (!this.client) return 0;
        const isDaily = mode === 'daily';
        if (isDaily && this._dailyScoresUnavailable) return 0;
        try {
            const country = mode === 'country' ? normalizeCountryCode(countryCode) : null;
            let countQuery = this.client
                .from(isDaily ? 'daily_scores' : 'user_stats')
                .select(
                    country ? 'user_id, user_profiles!inner(country)' : '*',
                    { count: 'exact', head: true }
                );
            if (isDaily) {
                countQuery = countQuery.eq('date_kst', this.getTodayKstDateKey());
            }
            if (country) {
                countQuery = countQuery.eq('user_profiles.country', country);
            }
            countQuery = countQuery.gt('score', score);

            const { count, error } = await countQuery;
            if (error) throw error;

            return (count || 0) + 1;
        } catch (error) {
            if (isDaily && this._isMissingSchemaError(error)) {
                this._dailyScoresUnavailable = true;
                return 0;
            }
            console.error('[Supabase] 점수 순위 계산 실패:', error);
            return 0;
        }
    }

    /**
     * 어제 일간 랭킹 코인 보상 수령 가능 여부 조회
     */
    /** 장착 중인 스킨을 프로필에 동기화 (리더보드 비행기 표시용) */
    async updateEquippedSkin(userId, skinId) {
        if (!this.client || !userId || !skinId) return;
        try {
            await this.client
                .from('user_profiles')
                .update({ equipped_skin: skinId })
                .eq('id', userId);
            if (this.profile && this.profile.id === userId) {
                this.profile.equipped_skin = skinId;
            }
        } catch (error) {
            console.warn('[Supabase] 장착 스킨 동기화 실패:', error);
        }
    }

    /** 서버 코인 지갑 동기화: 처음이면 로컬 잔액을 서버로 가져오고, 이후엔 서버 잔액 반환 */
    async syncCoinWallet(userId, localBalance) {
        if (!this.client || !userId) return null;
        try {
            const { data, error } = await this.client.rpc('sync_coin_wallet', {
                p_user_id: userId,
                p_local_balance: localBalance
            });
            if (error) throw error;
            return typeof data === 'number' ? data : null;
        } catch (error) {
            console.warn('[Supabase] 코인 지갑 동기화 실패:', error);
            return null;
        }
    }

    /** 코인 증감을 서버 지갑에 반영 */
    async applyCoinDelta(userId, delta) {
        if (!this.client || !userId || !delta) return;
        try {
            await this.client.rpc('apply_coin_delta', { p_user_id: userId, p_delta: delta });
        } catch (error) {
            console.warn('[Supabase] 코인 변동 반영 실패:', error);
        }
    }

    /** 유저 프로필 팝업용 상세: 이름·나라·장착 스킨·오늘/전체 최고 점수와 등수 */
    async getUserProfileDetail(userId) {
        if (!this.client || !userId) return null;
        try {
            const todayKst = this.getTodayKstDateKey();
            const [profileRes, statsRes, dailyRes] = await Promise.all([
                this.client
                    .from('user_profiles')
                    .select('player_name, country, equipped_skin')
                    .eq('id', userId)
                    .maybeSingle(),
                this.client
                    .from('user_stats')
                    .select('score')
                    .eq('user_id', userId)
                    .maybeSingle(),
                this.client
                    .from('daily_scores')
                    .select('score')
                    .eq('user_id', userId)
                    .eq('date_kst', todayKst)
                    .maybeSingle()
            ]);
            const profile = profileRes.data || {};
            const allBest = statsRes.data?.score || 0;
            const todayBest = dailyRes.data?.score || 0;
            const rankOf = async (table, score, daily) => {
                if (score <= 0) return 0;
                let query = this.client
                    .from(table)
                    .select('*', { count: 'exact', head: true })
                    .gt('score', score);
                if (daily) query = query.eq('date_kst', todayKst);
                const { count } = await query;
                return (count || 0) + 1;
            };
            const [todayRank, allRank] = await Promise.all([
                rankOf('daily_scores', todayBest, true),
                rankOf('user_stats', allBest, false)
            ]);
            return {
                id: userId,
                name: profile.player_name || 'Player',
                country: normalizeCountryCode(profile.country),
                skin: profile.equipped_skin || 'triangle',
                todayBest,
                todayRank,
                allBest,
                allRank
            };
        } catch (error) {
            console.error('[Supabase] 유저 프로필 상세 조회 실패:', error);
            return null;
        }
    }

    async getDailyRankRewardStatus(userId) {
        if (!this.client || !userId || this._dailyScoresUnavailable) return { canClaim: false };
        try {
            const { data, error } = await this.client.rpc('get_daily_rank_reward_status', {
                p_user_id: userId
            });
            if (error) throw error;
            return data || { canClaim: false };
        } catch (error) {
            if (this._isMissingSchemaError(error)) {
                this._dailyScoresUnavailable = true;
                return { canClaim: false };
            }
            console.warn('[Supabase] 일간 랭킹 보상 상태 조회 실패:', error);
            return { canClaim: false };
        }
    }

    /**
     * 어제 일간 랭킹 코인 보상 수령 처리
     */
    async claimDailyRankReward(userId) {
        if (!this.client || !userId || this._dailyScoresUnavailable) return { claimed: false };
        try {
            const { data, error } = await this.client.rpc('claim_daily_rank_reward', {
                p_user_id: userId
            });
            if (error) throw error;
            return data || { claimed: false };
        } catch (error) {
            if (this._isMissingSchemaError(error)) {
                this._dailyScoresUnavailable = true;
                return { claimed: false };
            }
            console.warn('[Supabase] 일간 랭킹 보상 수령 실패:', error);
            return { claimed: false };
        }
    }

    /**
     * 게임 중 순위를 로컬에서 계산할 수 있도록 전체 점수 스냅샷을 캐시합니다.
     */
    async preloadRankSnapshot(forceRefresh = false) {
        const isFresh =
            this.rankSnapshot !== null &&
            Date.now() - this.rankSnapshotFetchedAt < this.RANK_SNAPSHOT_TTL;
        if (!forceRefresh && isFresh) return this.rankSnapshot;
        if (this.rankSnapshotPromise) {
            if (!forceRefresh) return this.rankSnapshotPromise;
            // 진행 중인 조회는 점수 제출 이전 데이터일 수 있으므로 끝난 뒤 다시 조회
            const pendingSnapshotPromise = this.rankSnapshotPromise;
            await pendingSnapshotPromise.catch(() => {});
            // 이전 요청이 끝난 뒤에는 반드시 새 스냅샷을 조회합니다.
            // 기존 promise를 그대로 반환하면 점수 제출 전 데이터가 캐시될 수 있습니다.
            if (this.rankSnapshotPromise === pendingSnapshotPromise) {
                this.rankSnapshotPromise = null;
            }
        }

        const pageSize = 1000;
        const fetchSnapshot = async () => {
            const scores = [];
            let offset = 0;

            while (true) {
                const { data, error } = await this.client
                    .from('user_stats')
                    .select('user_id, score')
                    .gt('score', 0)
                    .order('score', { ascending: false })
                    .order('user_id', { ascending: true })
                    .range(offset, offset + pageSize - 1);

                if (error) throw error;

                const page = data || [];
                scores.push(
                    ...page.reduce((validScores, entry) => {
                        // Supabase는 컬럼 타입(bigint/numeric)에 따라 점수를
                        // number 또는 string으로 반환할 수 있습니다.
                        const score = Number(entry?.score);
                        if (entry?.user_id && Number.isFinite(score)) {
                            validScores.push({ ...entry, score });
                        }
                        return validScores;
                    }, [])
                );

                if (page.length < pageSize) break;
                offset += pageSize;
            }

            this.rankSnapshot = scores;
            this.rankSnapshotFetchedAt = Date.now();
            this.rankSnapshotUserScores = new Map(
                scores.map((entry) => [String(entry.user_id), entry.score])
            );
            eventBus.emit(EVENTS.GAME.RANK_SNAPSHOT_UPDATED);
            return scores;
        };

        const snapshotPromise = fetchSnapshot();
        this.rankSnapshotPromise = snapshotPromise;
        try {
            return await snapshotPromise;
        } catch (error) {
            console.error('[Supabase] 순위 스냅샷 조회 실패:', error);
            this.logger?.logError('RANK_SNAPSHOT_FETCH_FAIL', error);
            throw error;
        } finally {
            // 강제 갱신이 대기 중 새 요청을 시작한 경우, 새 요청을 지우지 않습니다.
            if (this.rankSnapshotPromise === snapshotPromise) {
                this.rankSnapshotPromise = null;
            }
        }
    }

    /**
     * 캐시된 점수 목록으로 현재 점수의 순위를 계산합니다.
     * 스냅샷이 아직 없다면 null을 반환합니다.
     */
    getScoreRankFromSnapshot(score, userId = null) {
        if (!this.rankSnapshot || !Number.isFinite(score)) return null;

        let low = 0;
        let high = this.rankSnapshot.length;
        while (low < high) {
            const mid = Math.floor((low + high) / 2);
            if (this.rankSnapshot[mid].score > score) {
                low = mid + 1;
            } else {
                high = mid;
            }
        }

        let playersAhead = low;
        if (userId && (this.rankSnapshotUserScores.get(String(userId)) || 0) > score) {
            playersAhead -= 1;
        }
        return playersAhead + 1;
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
            const { data, error } = await this.client.rpc('increment_play_count', {
                p_user_id: userId
            });

            if (error) {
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
                platform: CONFIG.PLATFORM,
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

            this.logger?.log('SYSTEM', 'USER_ACCESS', {
                user_id: userId,
                platform: enrichedMetadata.platform
            });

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
