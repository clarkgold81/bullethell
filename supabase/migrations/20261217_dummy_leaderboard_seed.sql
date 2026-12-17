-- 고정 더미 유저 100명과 랭킹 시드
--
-- 전체 랭킹(user_stats)과 일간 랭킹(daily_scores)을 모두 채운다.
-- 더미 유저 ID는 dummy_ 접두사를 사용해 실제 유저와 분리한다.

CREATE OR REPLACE FUNCTION public.seed_dummy_leaderboard_profiles()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    WITH country_names(country_code, names) AS (
        VALUES
            ('KR', ARRAY['민준이','이서연','달빛러너','최서윤','정도윤','별빛러너','윤지호','장수빈','노히트민수','한유진']::text[]),
            ('US', ARRAY['LiamS','Olivia Brown','NightOwl','Emma Wilson','Ethan Miller','Ava Moore','NoHitRun','Mia Anderson','Lucas Thomas','Sophia Jackson']::text[]),
            ('JP', ARRAY['はると','Yui Suzuki','月影','Aoi Watanabe','Riku Ito','Hina Yamamoto','ねこパンチ','Mei Kobayashi','Kaito Kato','無敵侍']::text[]),
            ('GB', ARRAY['Ollie','Amelia Jones','George Taylor','TeaAndGames','Arthur Wilson','Ava Evans','BulletDodger','Emily Roberts','Jack Johnson','Sophie Lewis']::text[]),
            ('CA', ARRAY['MapleRunner','Emma Gagnon','Noah Roy','NorthernFox','William Tremblay','Charlotte Wilson','EhRunner','Mia MacDonald','Lucas Smith','Sophie Taylor']::text[]),
            ('AU', ARRAY['Jacko','Charlotte Jones','Noah Williams','NoWorries','Henry Wilson','Isla Taylor','OutbackFox','Mia Anderson','Charlie Thompson','Ava White']::text[]),
            ('DE', ARRAY['Paulchen','Anna Schmidt','Leon Schneider','Nachtfuchs','Finn Weber','Mia Meyer','KeinTreffer','Emma Becker','Ben Hoffmann','BlitzLaeufer']::text[]),
            ('FR', ARRAY['Gaby','Emma Bernard','Louis Dubois','RenardNoir','Arthur Robert','Louise Richard','PetitEclair','Alice Durand','Hugo Leroy','Ines Moreau']::text[]),
            ('BR', ARRAY['Joaozinho','Maria Santos','Pedro Oliveira','FeraDoJogo','Lucas Costa','Julia Pereira','CorredorLunar','Laura Almeida','Rafael Nunes','SemDano']::text[]),
            ('ES', ARRAY['Huguito','Lucia Fernandez','Mateo Gonzalez','ZorroNocturno','Leo Lopez','Martina Martinez','RayoLibre','Valeria Perez','Pablo Martin','SinGolpes']::text[])
    ),
    dummy_users AS (
        SELECT
            'dummy_' || lower(country_code) || '_' || lpad(ord::text, 2, '0') AS id,
            name AS player_name,
            country_code AS country
        FROM country_names
        CROSS JOIN LATERAL unnest(names) WITH ORDINALITY AS names(name, ord)
    )
    INSERT INTO public.user_profiles (id, player_name, country, is_test)
    SELECT id, player_name, country, true
    FROM dummy_users
    ON CONFLICT (id) DO UPDATE
    SET player_name = EXCLUDED.player_name,
        country = EXCLUDED.country,
        is_test = true;
END;
$$;

CREATE OR REPLACE FUNCTION public.seed_dummy_leaderboard_scores(
    p_daily_count integer DEFAULT 20
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_date_kst date := public.daily_reset_date_kst();
    v_inserted integer := 0;
BEGIN
    PERFORM public.seed_dummy_leaderboard_profiles();

    -- 전체 랭킹에서도 오늘 일간 랭킹에 없는 더미는 제거한다.
    DELETE FROM public.user_stats AS us
    WHERE us.user_id LIKE 'dummy_%'
      AND NOT EXISTS (
          SELECT 1
          FROM public.daily_scores AS ds
          WHERE ds.user_id = us.user_id
            AND ds.date_kst = v_date_kst
      );

    -- 오늘 일간 랭킹은 아직 등록되지 않은 더미 유저만 추가한다.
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
        ORDER BY c.pick_order
        LIMIT greatest(
            0,
            least(p_daily_count, 20) - (
                SELECT count(*)
                FROM public.daily_scores AS existing_today
                WHERE existing_today.date_kst = v_date_kst
                  AND existing_today.user_id LIKE 'dummy_%'
            )
        )
    )
    INSERT INTO public.daily_scores (user_id, date_kst, score, updated_at)
    SELECT
        user_id,
        v_date_kst,
        (100 + ((hashtext(v_date_kst::text || user_id) % 301 + 301) % 301)) * 10
            + floor(random() * 10)::integer,
        now()
    FROM selected
    ON CONFLICT (user_id, date_kst) DO NOTHING;

    GET DIAGNOSTICS v_inserted = ROW_COUNT;

    -- 일간 최고 점수는 전체 랭킹에도 반영한다. 기존 전체 최고 점수는 낮추지 않는다.
    UPDATE public.user_stats AS us
    SET score = greatest(us.score, ds.score),
        updated_at = now()
    FROM public.daily_scores AS ds
    WHERE ds.user_id LIKE 'dummy_%'
      AND ds.date_kst = v_date_kst
      AND us.user_id = ds.user_id;

    -- 오늘 일간 더미는 전체 랭킹에도 등록한다.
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

-- 클라이언트가 임의로 더미 랭킹을 재생성하지 못하게 한다.
REVOKE ALL ON FUNCTION public.seed_dummy_leaderboard_profiles() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.seed_dummy_leaderboard_scores(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.seed_dummy_leaderboard_profiles() TO service_role;
GRANT EXECUTE ON FUNCTION public.seed_dummy_leaderboard_scores(integer) TO service_role;

-- 기존 함수/스케줄이 있더라도 재적용 가능하도록 정리한다.
DO $$
DECLARE
    v_job_id bigint;
BEGIN
    SELECT jobid INTO v_job_id FROM cron.job WHERE jobname = 'seed-dummy-daily-leaderboard';
    IF v_job_id IS NOT NULL THEN
        PERFORM cron.unschedule(v_job_id);
    END IF;
END;
$$;

-- 즉시 전체 100명과 오늘 일간 20명을 만든다.
SELECT public.seed_dummy_leaderboard_scores(20);

-- 15분마다 실행하지만 날짜별 더미 등록 수는 총 20명을 넘지 않는다.
SELECT cron.schedule(
    'seed-dummy-daily-leaderboard',
    '*/15 * * * *',
    $$
    SELECT public.seed_dummy_leaderboard_scores(1);
    $$
);
