-- Advisor 보안 경고 정리

-- SECURITY DEFINER 함수가 공개 검색 경로를 사용하지 않도록 고정한다.
ALTER FUNCTION public.daily_reset_date_kst()
    SET search_path = public;

ALTER FUNCTION public._calc_daily_rank_coins(integer)
    SET search_path = public;

-- 보상 RPC는 로그인 사용자 본인 계정에 대해서만 실행할 수 있게 한다.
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
    IF auth.uid() IS NULL OR auth.uid()::text <> p_user_id THEN
        RAISE EXCEPTION 'unauthorized';
    END IF;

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

CREATE OR REPLACE FUNCTION public.claim_daily_rank_reward(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_status jsonb;
    v_date_kst date;
    v_rank integer;
    v_coins integer;
BEGIN
    IF auth.uid() IS NULL OR auth.uid()::text <> p_user_id THEN
        RAISE EXCEPTION 'unauthorized';
    END IF;

    v_status := public.get_daily_rank_reward_status(p_user_id);
    IF COALESCE((v_status->>'canClaim')::boolean, false) = false THEN
        RETURN jsonb_build_object('claimed', false, 'reason', v_status->>'reason');
    END IF;

    v_date_kst := (v_status->>'dateKst')::date;
    v_rank := (v_status->>'rank')::integer;
    v_coins := (v_status->>'coins')::integer;

    INSERT INTO public.daily_rank_reward_claims (user_id, date_kst, rank, coins)
    VALUES (p_user_id, v_date_kst, v_rank, v_coins)
    ON CONFLICT (user_id, date_kst) DO NOTHING;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('claimed', false, 'reason', 'already_claimed');
    END IF;

    RETURN jsonb_build_object(
        'claimed', true,
        'dateKst', v_date_kst::text,
        'rank', v_rank,
        'coins', v_coins
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_daily_rank_reward_status(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_daily_rank_reward_status(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.claim_daily_rank_reward(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_daily_rank_reward(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.seed_dummy_leaderboard_profiles() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.seed_dummy_leaderboard_scores(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_dummy_leaderboard_profiles() TO service_role;
GRANT EXECUTE ON FUNCTION public.seed_dummy_leaderboard_scores(integer) TO service_role;
