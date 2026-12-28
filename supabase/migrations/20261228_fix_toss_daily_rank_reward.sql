-- 토스 유저 일간 랭킹 보상 수령 불가 버그 수정 + 지난 미수령 보상 일괄 수령
--
-- 문제 1: 20261217_harden_advisor_functions.sql에서 보상 RPC에
--   auth.uid()::text = p_user_id 검사를 넣었는데, 토스 유저 ID는 토스 익명 키
--   해시이고 Supabase 세션은 별도 익명 계정 UUID라 절대 일치하지 않는다.
--   그래서 토스 유저는 항상 unauthorized로 실패해 보상을 받을 수 없었다.
--   (실제 수령 기록은 GOOGLE 유저 1건뿐이었다.)
--   수정: 본인 auth.uid와 일치하거나, 프로필 플랫폼이 TOSS인 유저 ID면 허용한다.
--   토스 익명 키 해시는 다른 RPC(submit_score 등)와 마찬가지로 유저 식별자로
--   취급하는 기존 신뢰 모델을 따른다.
--
-- 문제 2: 보상이 "어제 기간"만 조회돼서, 다음 날 접속하지 않으면 사라졌다.
--   수정: 오늘 기간 이전의 미수령 보상을 전부 합산해 한 번에 지급한다.
--   응답의 coins는 합계, rank/dateKst는 가장 최근 미수령 날짜 기준이며
--   기존 클라이언트 응답 형태(canClaim/claimed, coins, rank, dateKst)를 유지한다.

CREATE OR REPLACE FUNCTION public.get_daily_rank_reward_status(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count integer;
    v_coins integer;
    v_latest_date date;
    v_latest_rank integer;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role'
       AND auth.uid()::text IS DISTINCT FROM p_user_id
       AND NOT EXISTS (
           SELECT 1 FROM public.profiles
           WHERE id = p_user_id AND platform = 'TOSS'
       ) THEN
        RAISE EXCEPTION 'unauthorized';
    END IF;

    WITH unclaimed AS (
        SELECT
            ds.date_kst,
            (SELECT count(*) + 1
             FROM public.daily_scores d2
             WHERE d2.date_kst = ds.date_kst AND d2.score > ds.score)::integer AS rnk
        FROM public.daily_scores ds
        WHERE ds.user_id = p_user_id
          AND ds.date_kst < public.daily_reset_date_kst()
          AND ds.score > 0
          AND NOT EXISTS (
              SELECT 1 FROM public.daily_rank_reward_claims c
              WHERE c.user_id = ds.user_id AND c.date_kst = ds.date_kst
          )
    )
    SELECT
        count(*)::integer,
        COALESCE(sum(public._calc_daily_rank_coins(rnk)), 0)::integer,
        max(date_kst),
        (array_agg(rnk ORDER BY date_kst DESC))[1]
    INTO v_count, v_coins, v_latest_date, v_latest_rank
    FROM unclaimed;

    IF v_count = 0 THEN
        RETURN jsonb_build_object(
            'canClaim', false,
            'reason', CASE WHEN EXISTS (
                SELECT 1 FROM public.daily_scores
                WHERE user_id = p_user_id
                  AND date_kst < public.daily_reset_date_kst()
                  AND score > 0
            ) THEN 'already_claimed' ELSE 'no_record' END
        );
    END IF;

    RETURN jsonb_build_object(
        'canClaim', true,
        'dateKst', v_latest_date::text,
        'rank', v_latest_rank,
        'coins', v_coins,
        'count', v_count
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
    v_count integer;
    v_coins integer;
    v_latest_date date;
    v_latest_rank integer;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role'
       AND auth.uid()::text IS DISTINCT FROM p_user_id
       AND NOT EXISTS (
           SELECT 1 FROM public.profiles
           WHERE id = p_user_id AND platform = 'TOSS'
       ) THEN
        RAISE EXCEPTION 'unauthorized';
    END IF;

    WITH unclaimed AS (
        SELECT
            ds.date_kst,
            (SELECT count(*) + 1
             FROM public.daily_scores d2
             WHERE d2.date_kst = ds.date_kst AND d2.score > ds.score)::integer AS rnk
        FROM public.daily_scores ds
        WHERE ds.user_id = p_user_id
          AND ds.date_kst < public.daily_reset_date_kst()
          AND ds.score > 0
          AND NOT EXISTS (
              SELECT 1 FROM public.daily_rank_reward_claims c
              WHERE c.user_id = ds.user_id AND c.date_kst = ds.date_kst
          )
    ), inserted AS (
        INSERT INTO public.daily_rank_reward_claims (user_id, date_kst, rank, coins)
        SELECT p_user_id, date_kst, rnk, public._calc_daily_rank_coins(rnk)
        FROM unclaimed
        ON CONFLICT (user_id, date_kst) DO NOTHING
        RETURNING date_kst, "rank", coins
    )
    SELECT
        count(*)::integer,
        COALESCE(sum(coins), 0)::integer,
        max(date_kst),
        (array_agg("rank" ORDER BY date_kst DESC))[1]
    INTO v_count, v_coins, v_latest_date, v_latest_rank
    FROM inserted;

    IF v_count = 0 THEN
        RETURN jsonb_build_object(
            'claimed', false,
            'reason', CASE WHEN EXISTS (
                SELECT 1 FROM public.daily_scores
                WHERE user_id = p_user_id
                  AND date_kst < public.daily_reset_date_kst()
                  AND score > 0
            ) THEN 'already_claimed' ELSE 'no_record' END
        );
    END IF;

    RETURN jsonb_build_object(
        'claimed', true,
        'dateKst', v_latest_date::text,
        'rank', v_latest_rank,
        'coins', v_coins,
        'count', v_count
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_daily_rank_reward_status(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_daily_rank_reward_status(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.claim_daily_rank_reward(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_daily_rank_reward(text) TO authenticated, service_role;
