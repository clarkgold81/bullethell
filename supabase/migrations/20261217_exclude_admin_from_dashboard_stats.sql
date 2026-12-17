-- 관리자 본인 계정은 대시보드 운영 통계에서 제외한다.
-- 이름이 변경되거나 비어 있는 계정은 제외하지 않는다.
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(
    p_start_date timestamp with time zone,
    p_end_date timestamp with time zone,
    p_platform text DEFAULT 'all'::text
)
RETURNS json
LANGUAGE plpgsql
SET search_path = public
AS $function$
DECLARE
    v_total_users bigint;
    v_total_plays bigint;
    v_total_ads bigint;
    v_dau_data json;
    v_action_data json;
    v_error_count bigint;
    v_total_connections bigint;
BEGIN
    SELECT count(*) INTO v_total_users
    FROM public.user_profiles u
    WHERE u.is_test = false
      AND u.player_name IS DISTINCT FROM '넘버원'
      AND (p_platform = 'all' OR u.platform = p_platform);

    SELECT
        count(*) FILTER (WHERE l.event_type = 'GAME_START'),
        count(*) FILTER (WHERE l.event_category = 'ECONOMY' AND l.event_type ILIKE '%AD%'),
        count(*) FILTER (WHERE l.event_category IN ('SYSTEM', 'ERROR'))
    INTO v_total_plays, v_total_ads, v_error_count
    FROM public.game_logs l
    JOIN public.user_profiles u ON l.user_id = u.id
    WHERE u.is_test = false
      AND u.player_name IS DISTINCT FROM '넘버원'
      AND l.created_at >= p_start_date
      AND l.created_at <= p_end_date
      AND (p_platform = 'all' OR u.platform = p_platform);

    SELECT count(*) INTO v_total_connections
    FROM public.access_logs l
    JOIN public.user_profiles u ON l.user_id = u.id
    WHERE u.is_test = false
      AND u.player_name IS DISTINCT FROM '넘버원'
      AND l.visited_at >= p_start_date
      AND l.visited_at <= p_end_date
      AND (p_platform = 'all' OR u.platform = p_platform);

    WITH date_series AS (
        SELECT generate_series(
            (p_start_date AT TIME ZONE 'UTC')::date,
            (p_end_date AT TIME ZONE 'UTC')::date,
            '1 day'::interval
        )::date AS day
    ), daily_stats AS (
        SELECT day, count(DISTINCT user_id) AS dau
        FROM (
            SELECT (l.visited_at AT TIME ZONE 'UTC')::date AS day, l.user_id
            FROM public.access_logs l
            JOIN public.user_profiles u ON l.user_id = u.id
            WHERE u.is_test = false
              AND u.player_name IS DISTINCT FROM '넘버원'
              AND l.visited_at >= p_start_date
              AND l.visited_at <= p_end_date
              AND (p_platform = 'all' OR u.platform = p_platform)
            UNION
            SELECT (l.created_at AT TIME ZONE 'UTC')::date AS day, l.user_id
            FROM public.game_logs l
            JOIN public.user_profiles u ON l.user_id = u.id
            WHERE u.is_test = false
              AND u.player_name IS DISTINCT FROM '넘버원'
              AND l.created_at >= p_start_date
              AND l.created_at <= p_end_date
              AND (p_platform = 'all' OR u.platform = p_platform)
        ) combined_logs
        GROUP BY 1
    )
    SELECT json_agg(
        json_build_object('day', ds.day, 'dau', COALESCE(stats.dau, 0))
        ORDER BY ds.day
    ) INTO v_dau_data
    FROM date_series ds
    LEFT JOIN daily_stats stats ON ds.day = stats.day;

    SELECT json_build_object(
        'starts', v_total_plays,
        'ads', v_total_ads,
        'others', (
            SELECT count(*)
            FROM public.game_logs l
            JOIN public.user_profiles u ON l.user_id = u.id
            WHERE u.is_test = false
              AND u.player_name IS DISTINCT FROM '넘버원'
              AND l.created_at >= p_start_date
              AND l.created_at <= p_end_date
              AND NOT (l.event_type = 'GAME_START')
              AND NOT (l.event_category = 'ECONOMY' AND l.event_type ILIKE '%AD%')
              AND (p_platform = 'all' OR u.platform = p_platform)
        )
    ) INTO v_action_data;

    RETURN json_build_object(
        'total_users', v_total_users,
        'total_plays', v_total_plays,
        'total_ads', v_total_ads,
        'total_connections', v_total_connections,
        'error_count', v_error_count,
        'dau_trend', v_dau_data,
        'action_dist', v_action_data
    );
END;
$function$;
