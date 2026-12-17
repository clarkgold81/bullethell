-- 더미 일간 랭킹 운영 정책 조정
--
-- - 더미 점수: 300 ~ 4000
-- - 하루 더미 등록: 최대 10명
-- - 스케줄: 30분마다 1명씩 추가
--
-- 기존 20261217_dummy_leaderboard_seed.sql을 이미 적용한 환경을 위한
-- 후속 마이그레이션이다. 기존 함수의 p_daily_count는 "목표 총원"처럼
-- 동작했기 때문에 cron에서 1을 넘겨도 첫 실행 이후 추가되지 않았다.

CREATE OR REPLACE FUNCTION public.seed_dummy_leaderboard_scores(
    p_daily_count integer DEFAULT 1
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_date_kst date := public.daily_reset_date_kst();
    v_daily_limit integer := 10;
    v_to_insert integer;
    v_inserted integer := 0;
BEGIN
    PERFORM public.seed_dummy_leaderboard_profiles();

    -- 이 인자는 이번 실행에서 추가할 인원 수다.
    v_to_insert := greatest(0, least(coalesce(p_daily_count, 1), v_daily_limit));

    -- 기존 데이터가 정책 변경 전 제한을 초과했다면 오늘 점수 상위 10명만 유지한다.
    -- 동점일 때도 user_id로 순서를 고정해 재실행 결과를 안정적으로 만든다.
    WITH ranked AS (
        SELECT
            ctid,
            row_number() OVER (ORDER BY score DESC, updated_at ASC, user_id) AS row_no
        FROM public.daily_scores
        WHERE date_kst = v_date_kst
          AND user_id LIKE 'dummy_%'
    )
    DELETE FROM public.daily_scores AS ds
    USING ranked
    WHERE ds.ctid = ranked.ctid
      AND ranked.row_no > v_daily_limit;

    -- 전체 랭킹의 더미 데이터도 오늘 일간 랭킹과 일치시킨다.
    DELETE FROM public.user_stats AS us
    WHERE us.user_id LIKE 'dummy_%'
      AND NOT EXISTS (
          SELECT 1
          FROM public.daily_scores AS ds
          WHERE ds.user_id = us.user_id
            AND ds.date_kst = v_date_kst
      );

    IF v_to_insert > 0 THEN
        WITH candidates AS (
            SELECT
                'dummy_' || lower(country_code) || '_' || lpad(ord::text, 2, '0') AS user_id,
                row_number() OVER (
                    ORDER BY md5(v_date_kst::text || country_code || ord::text)
                ) AS pick_order
            FROM (
                SELECT country_code, ord
                FROM unnest(ARRAY['KR','US','JP','GB','CA','AU','DE','FR','BR','ES']::text[]) AS c(country_code)
                CROSS JOIN generate_series(1, 10) AS n(ord)
            ) AS all_dummy_users
        ),
        selected AS (
            SELECT c.user_id
            FROM candidates AS c
            WHERE NOT EXISTS (
                SELECT 1
                FROM public.daily_scores AS existing
                WHERE existing.user_id = c.user_id
                  AND existing.date_kst = v_date_kst
            )
              AND (
                  SELECT count(*)
                  FROM public.daily_scores AS existing_today
                  WHERE existing_today.date_kst = v_date_kst
                    AND existing_today.user_id LIKE 'dummy_%'
              ) < v_daily_limit
            ORDER BY c.pick_order
            LIMIT v_to_insert
        )
        INSERT INTO public.daily_scores (user_id, date_kst, score, updated_at)
        SELECT
            user_id,
            v_date_kst,
            300 + ((hashtext(v_date_kst::text || user_id) % 3701 + 3701) % 3701),
            now()
        FROM selected
        ON CONFLICT (user_id, date_kst) DO NOTHING;

        GET DIAGNOSTICS v_inserted = ROW_COUNT;
    END IF;

    -- 일간 최고 점수는 전체 랭킹에도 반영한다.
    UPDATE public.user_stats AS us
    SET score = greatest(us.score, ds.score),
        updated_at = now()
    FROM public.daily_scores AS ds
    WHERE ds.user_id LIKE 'dummy_%'
      AND ds.date_kst = v_date_kst
      AND us.user_id = ds.user_id;

    INSERT INTO public.user_stats (user_id, score, updated_at, play_count)
    SELECT ds.user_id, ds.score, now(), 1
    FROM public.daily_scores AS ds
    WHERE ds.date_kst = v_date_kst
      AND ds.user_id LIKE 'dummy_%'
    ON CONFLICT (user_id) DO UPDATE
    SET score = greatest(public.user_stats.score, EXCLUDED.score),
        updated_at = EXCLUDED.updated_at;

    RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_dummy_leaderboard_scores(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.seed_dummy_leaderboard_scores(integer) TO service_role;

DO $$
DECLARE
    v_job_id bigint;
BEGIN
    SELECT jobid INTO v_job_id
    FROM cron.job
    WHERE jobname = 'seed-dummy-daily-leaderboard';

    IF v_job_id IS NOT NULL THEN
        PERFORM cron.unschedule(v_job_id);
    END IF;
END;
$$;

-- 마이그레이션 적용 즉시 부족한 인원만 1명 보충한다.
SELECT public.seed_dummy_leaderboard_scores(1);

-- 이후 30분마다 1명씩 추가하고, 하루 최대 10명에서 자동으로 멈춘다.
SELECT cron.schedule(
    'seed-dummy-daily-leaderboard',
    '*/30 * * * *',
    $$
    SELECT public.seed_dummy_leaderboard_scores(1);
    $$
);
