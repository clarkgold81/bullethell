-- 1. last_ad_shield_time 컬럼 추가 (Default NULL)
ALTER TABLE public.user_assets 
ADD COLUMN IF NOT EXISTS last_ad_shield_time TIMESTAMP WITH TIME ZONE DEFAULT NULL;

-- 2. profiles 뷰 업데이트 (last_ad_shield_time 포함)
CREATE OR REPLACE VIEW public.profiles AS
 SELECT up.id,
    up.player_name,
    up.name_change_count,
    up.platform,
    up.device_id,
    up.device_info,
    up.is_test,
    up.country,
    up.created_at,
    up.updated_at,
    COALESCE(us.score, (0)::bigint) AS score,
    COALESCE(us.daily_score, (0)::bigint) AS daily_score,
    COALESCE(us.weekly_score, (0)::bigint) AS weekly_score,
    COALESCE(us.play_count, 0) AS play_count,
    COALESCE(us.daily_updated_at, up.created_at) AS daily_updated_at,
    COALESCE(us.weekly_updated_at, up.created_at) AS weekly_updated_at,
    COALESCE(ua.shield_count, 0) AS shield_count,
    ua.last_claim_time,
    ua.daily_current_day,
    ua.last_ad_shield_time  -- [ADD]
   FROM ((user_profiles up
     LEFT JOIN user_stats us ON ((up.id = us.user_id)))
     LEFT JOIN user_assets ua ON ((up.id = ua.user_id)));

-- 3. 고정 시간 윈도우 보상 획득 RPC (0, 6, 12, 18시 KST)
CREATE OR REPLACE FUNCTION public.claim_ad_shield(p_user_id TEXT)
RETURNS JSON AS $$
DECLARE
    v_now TIMESTAMP WITH TIME ZONE := NOW();
    v_last_time TIMESTAMP WITH TIME ZONE;
    v_window_start TIMESTAMP WITH TIME ZONE;
    v_current_count INTEGER;
BEGIN
    -- 현재 KST(Asia/Seoul) 기준 윈도우 시작 시간 계산
    v_window_start := date_trunc('day', v_now AT TIME ZONE 'Asia/Seoul') + 
                      (floor(extract(hour from v_now AT TIME ZONE 'Asia/Seoul') / 6) * 6 * interval '1 hour');
    v_window_start := v_window_start AT TIME ZONE 'Asia/Seoul';

    -- 마지막 획득 시간 조회
    SELECT last_ad_shield_time, shield_count 
    INTO v_last_time, v_current_count
    FROM public.user_assets 
    WHERE user_id = p_user_id;

    -- 검증: 마지막 획득 시간이 현재 윈도우 시작 시간 이후인지 확인
    IF v_last_time IS NOT NULL AND v_last_time >= v_window_start THEN
        RETURN json_build_object(
            'success', false,
            'error', 'COOLDOWN_ACTIVE',
            'next_reset', v_window_start + interval '6 hours'
        );
    END IF;

    -- 업데이트
    UPDATE public.user_assets
    SET shield_count = shield_count + 1,
        last_ad_shield_time = v_now
    WHERE user_id = p_user_id
    RETURNING shield_count INTO v_current_count;

    -- 만약 해당 유저의 assets 행이 없는 경우 (신규 유저 등) insert 처리
    -- (기본적으로 ensureUserInitialized에서 생성되지만 방어 코드 차원)
    IF NOT FOUND THEN
        INSERT INTO public.user_assets (user_id, shield_count, last_ad_shield_time)
        VALUES (p_user_id, 1, v_now)
        RETURNING shield_count INTO v_current_count;
    END IF;

    RETURN json_build_object(
        'success', true,
        'shieldCount', v_current_count,
        'lastUpdateTime', v_now
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
