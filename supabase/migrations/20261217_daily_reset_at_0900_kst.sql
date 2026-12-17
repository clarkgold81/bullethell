-- 일일 미션/리더보드 기준을 KST 자정에서 매일 09:00 KST로 변경

CREATE OR REPLACE FUNCTION public.daily_reset_date_kst()
RETURNS date
LANGUAGE sql
STABLE
AS $$
    SELECT ((now() AT TIME ZONE 'Asia/Seoul') - interval '9 hours')::date;
$$;

CREATE OR REPLACE FUNCTION public.submit_score(p_user_id text, p_score integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old_score integer := 0;
    v_is_new_record boolean := false;
    v_rank integer := 0;
    v_daily_rank integer := 0;
    v_today_kst date := public.daily_reset_date_kst();
BEGIN
    SELECT COALESCE(score, 0) INTO v_old_score
    FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;

    IF NOT FOUND THEN
        INSERT INTO public.user_stats (user_id, score, updated_at, play_count)
        VALUES (p_user_id, p_score, now(), 1)
        ON CONFLICT (user_id) DO UPDATE
        SET score = GREATEST(public.user_stats.score, EXCLUDED.score),
            updated_at = now(),
            play_count = COALESCE(public.user_stats.play_count, 0) + 1;
        v_is_new_record := p_score > 0;
    ELSIF p_score > v_old_score THEN
        UPDATE public.user_stats
        SET score = p_score, updated_at = now(),
            play_count = COALESCE(play_count, 0) + 1
        WHERE user_id = p_user_id;
        v_is_new_record := true;
    ELSE
        UPDATE public.user_stats
        SET play_count = COALESCE(play_count, 0) + 1
        WHERE user_id = p_user_id;
    END IF;

    INSERT INTO public.daily_scores (user_id, date_kst, score, updated_at)
    VALUES (p_user_id, v_today_kst, p_score, now())
    ON CONFLICT (user_id, date_kst) DO UPDATE
    SET score = GREATEST(public.daily_scores.score, EXCLUDED.score),
        updated_at = now();

    SELECT count(*) + 1 INTO v_rank FROM public.user_stats WHERE score > p_score;
    SELECT count(*) + 1 INTO v_daily_rank
    FROM public.daily_scores WHERE date_kst = v_today_kst AND score > p_score;

    RETURN jsonb_build_object(
        'isNewRecord', v_is_new_record,
        'rank', v_rank,
        'dailyRank', v_daily_rank
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_daily_rank_reward_status(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_yesterday date := public.daily_reset_date_kst() - 1;
    v_my_score integer;
    v_rank integer;
    v_coins integer;
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.daily_rank_reward_claims
        WHERE user_id = p_user_id AND date_kst = v_yesterday
    ) THEN
        RETURN jsonb_build_object('canClaim', false, 'reason', 'already_claimed');
    END IF;

    SELECT score INTO v_my_score
    FROM public.daily_scores
    WHERE user_id = p_user_id AND date_kst = v_yesterday AND score > 0;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('canClaim', false, 'reason', 'no_record');
    END IF;

    SELECT count(*) + 1 INTO v_rank
    FROM public.daily_scores
    WHERE date_kst = v_yesterday AND score > v_my_score;

    v_coins := public._calc_daily_rank_coins(v_rank);
    RETURN jsonb_build_object(
        'canClaim', true,
        'dateKst', v_yesterday::text,
        'rank', v_rank,
        'coins', v_coins
    );
END;
$$;
