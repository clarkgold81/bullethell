-- 일간 리더보드(daily_scores) 및 일간 랭킹 코인 보상(daily_rank_reward_claims) 스키마 & RPC

CREATE TABLE IF NOT EXISTS public.daily_scores (
    user_id text NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    date_kst date NOT NULL,
    score integer NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, date_kst)
);

CREATE INDEX IF NOT EXISTS idx_daily_scores_date_score
    ON public.daily_scores (date_kst, score DESC);

ALTER TABLE public.daily_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_scores_select_all" ON public.daily_scores;
CREATE POLICY "daily_scores_select_all"
    ON public.daily_scores FOR SELECT
    USING (true);

CREATE TABLE IF NOT EXISTS public.daily_rank_reward_claims (
    user_id text NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    date_kst date NOT NULL,
    rank integer NOT NULL,
    coins integer NOT NULL,
    claimed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, date_kst)
);

ALTER TABLE public.daily_rank_reward_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_rank_reward_claims_select_own" ON public.daily_rank_reward_claims;
CREATE POLICY "daily_rank_reward_claims_select_own"
    ON public.daily_rank_reward_claims FOR SELECT
    USING (auth.uid()::text = user_id);

-- 점수 제출 시 전체 최고 점수(user_stats)와 일간 최고 점수(daily_scores, KST)를 함께 기록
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
    v_today_kst date := (now() AT TIME ZONE 'Asia/Seoul')::date;
BEGIN
    SELECT COALESCE(score, 0)
    INTO v_old_score
    FROM public.user_stats
    WHERE user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        INSERT INTO public.user_stats (user_id, score, updated_at, play_count)
        VALUES (p_user_id, p_score, now(), 1)
        ON CONFLICT (user_id) DO UPDATE
        SET score = GREATEST(public.user_stats.score, EXCLUDED.score),
            updated_at = now(),
            play_count = COALESCE(public.user_stats.play_count, 0) + 1;
        v_is_new_record := p_score > 0;
    ELSE
        IF p_score > v_old_score THEN
            UPDATE public.user_stats
            SET score = p_score,
                updated_at = now(),
                play_count = COALESCE(play_count, 0) + 1
            WHERE user_id = p_user_id;
            v_is_new_record := true;
        ELSE
            UPDATE public.user_stats
            SET play_count = COALESCE(play_count, 0) + 1
            WHERE user_id = p_user_id;
        END IF;
    END IF;

    INSERT INTO public.daily_scores (user_id, date_kst, score, updated_at)
    VALUES (p_user_id, v_today_kst, p_score, now())
    ON CONFLICT (user_id, date_kst) DO UPDATE
    SET score = GREATEST(public.daily_scores.score, EXCLUDED.score),
        updated_at = now();

    SELECT count(*) + 1 INTO v_rank
    FROM public.user_stats
    WHERE score > p_score;

    SELECT count(*) + 1 INTO v_daily_rank
    FROM public.daily_scores
    WHERE date_kst = v_today_kst
      AND score > p_score;

    RETURN jsonb_build_object(
        'isNewRecord', v_is_new_record,
        'rank', v_rank,
        'dailyRank', v_daily_rank
    );
END;
$$;

-- 어제 일간 랭킹 기준 코인 보상 계산 헬퍼
CREATE OR REPLACE FUNCTION public._calc_daily_rank_coins(p_rank integer)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE
        WHEN p_rank = 1 THEN 300
        WHEN p_rank = 2 THEN 200
        WHEN p_rank = 3 THEN 150
        WHEN p_rank BETWEEN 4 AND 10 THEN 100
        WHEN p_rank BETWEEN 11 AND 50 THEN 50
        ELSE 20
    END;
$$;

-- 어제 일간 랭킹 보상 수령 가능 여부 조회
CREATE OR REPLACE FUNCTION public.get_daily_rank_reward_status(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_yesterday date := (now() AT TIME ZONE 'Asia/Seoul')::date - 1;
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

-- 어제 일간 랭킹 보상 수령 처리 (중복 수령 방지)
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
