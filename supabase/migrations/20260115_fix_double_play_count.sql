-- submit_score 함수 재정의: play_count 증가 로직 제거
-- 기존에 submit_score 호출 시 play_count가 중복 증가(Intro + GameOver)하는 문제를 해결함.

CREATE OR REPLACE FUNCTION public.submit_score(p_user_id text, p_score integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old_score integer;
    v_old_daily_score integer;
    v_is_new_record boolean := false;
    v_rank integer;
    v_daily_rank integer;
    v_last_daily_date date;
BEGIN
    -- 유저 정보 조회 (Locking)
    -- user_profiles 테이블 구조를 준수
    SELECT score, daily_score, daily_updated_at::date
    INTO v_old_score, v_old_daily_score, v_last_daily_date
    FROM public.user_profiles
    WHERE id = p_user_id
    FOR UPDATE;

    -- 최고 점수 갱신
    IF p_score > COALESCE(v_old_score, 0) THEN
        UPDATE public.user_profiles
        SET score = p_score, updated_at = now()
        WHERE id = p_user_id;
        v_is_new_record := true;
    END IF;

    -- 일일 점수 갱신
    -- (오늘 날짜가 아니거나, 오늘인데 점수가 더 높으면)
    IF v_last_daily_date IS DISTINCT FROM CURRENT_DATE OR p_score > COALESCE(v_old_daily_score, 0) THEN
        UPDATE public.user_profiles
        SET daily_score = p_score, daily_updated_at = now()
        WHERE id = p_user_id;
    END IF;

    -- 랭킹 계산 (동점자 처리: 공동 등수)
    SELECT count(*) + 1 INTO v_rank
    FROM public.user_profiles
    WHERE score > p_score;

    SELECT count(*) + 1 INTO v_daily_rank
    FROM public.user_profiles
    WHERE daily_updated_at >= CURRENT_DATE::timestamp
    AND daily_score > p_score;

    -- [FIX] play_count 증가는 여기서 수행하지 않음.
    -- increment_play_count() 함수가 IntroState에서 별도로 호출됨.

    RETURN json_build_object(
        'isNewRecord', v_is_new_record,
        'rank', v_rank,
        'dailyRank', v_daily_rank
    );
END;
$$;
