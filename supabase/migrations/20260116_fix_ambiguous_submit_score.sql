-- Drop potentially ambiguous functions
DROP FUNCTION IF EXISTS public.submit_score(text, bigint);
DROP FUNCTION IF EXISTS public.submit_score(text, integer);

-- Recreate the function with KST support (using integer for score)
CREATE OR REPLACE FUNCTION public.submit_score(p_user_id text, p_score integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old_score integer;
    v_old_daily_score integer;
    v_last_daily_updated_at timestamptz;
    v_is_new_record boolean := false;
    v_rank integer;
    v_daily_rank integer;
    
    -- KST Time Calculation Variables
    v_kst_offset interval := interval '9 hours';
    v_now_kst timestamp;
    v_last_updated_kst timestamp;
    v_today_kst date;
    v_last_updated_date_kst date;
    v_start_of_day_utc timestamptz;
BEGIN
    -- 유저 정보 조회 (Locking)
    SELECT score, daily_score, daily_updated_at
    INTO v_old_score, v_old_daily_score, v_last_daily_updated_at
    FROM public.user_profiles
    WHERE id = p_user_id
    FOR UPDATE;

    -- KST 기준 날짜 계산
    -- now() returns timestamptz (current transaction time)
    v_now_kst := (now() AT TIME ZONE 'UTC') + v_kst_offset;
    v_today_kst := v_now_kst::date;
    
    -- 이전 업데이트 시간의 KST 날짜 계산
    IF v_last_daily_updated_at IS NOT NULL THEN
        v_last_updated_kst := (v_last_daily_updated_at AT TIME ZONE 'UTC') + v_kst_offset;
        v_last_updated_date_kst := v_last_updated_kst::date;
    ELSE
        v_last_updated_date_kst := NULL;
    END IF;

    -- 최고 점수 갱신
    IF p_score > COALESCE(v_old_score, 0) THEN
        UPDATE public.user_profiles
        SET score = p_score, updated_at = now()
        WHERE id = p_user_id;
        v_is_new_record := true;
    END IF;

    -- 일일 점수 갱신 (KST 기준)
    -- 1. 날짜가 바뀌었거나 (리셋)
    -- 2. 같은 날인데 기존 점수보다 높을 때 (갱신)
    IF v_last_updated_date_kst IS DISTINCT FROM v_today_kst OR p_score > COALESCE(v_old_daily_score, 0) THEN
        UPDATE public.user_profiles
        SET daily_score = p_score, daily_updated_at = now()
        WHERE id = p_user_id;
    END IF;

    -- 랭킹 계산 (전체)
    SELECT count(*) + 1 INTO v_rank
    FROM public.user_profiles
    WHERE score > p_score;

    -- 랭킹 계산 (일일 - KST 기준)
    -- KST 기준 오늘의 시작 시간 (UTC)
    -- 예: KST 2026-01-16 00:00:00 -> UTC 2026-01-15 15:00:00
    v_start_of_day_utc := ((v_today_kst::timestamp - v_kst_offset) AT TIME ZONE 'UTC');

    SELECT count(*) + 1 INTO v_daily_rank
    FROM public.user_profiles
    WHERE daily_updated_at >= v_start_of_day_utc
    AND daily_score > p_score;

    RETURN json_build_object(
        'isNewRecord', v_is_new_record,
        'rank', v_rank,
        'dailyRank', v_daily_rank
    );
END;
$$;
