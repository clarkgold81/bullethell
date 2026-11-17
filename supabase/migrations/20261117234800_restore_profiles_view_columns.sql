-- Restore missing columns in public.profiles view (is_test, platform, country, device_info, name_change_count)
-- Fixes "column profiles.is_test does not exist" in Admin UserManager

CREATE OR REPLACE VIEW public.profiles AS
SELECT 
    up.id,
    up.player_name,
    up.device_id,
    up.gold_medals,
    up.silver_medals,
    up.bronze_medals,
    COALESCE(us.score, 0::bigint) AS score,
    COALESCE(us.play_count, 0) AS play_count,
    up.updated_at,
    up.created_at,
    up.name_change_count,
    up.platform,
    up.device_info,
    up.is_test,
    up.country
FROM public.user_profiles up
LEFT JOIN public.user_stats us ON up.id = us.user_id;

ALTER VIEW public.profiles SET (security_invoker = true);
