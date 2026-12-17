-- Database Performance Optimization Indexes
-- Generated based on DBA Analysis of application usage patterns
-- FIXED: Target 'user_profiles' table instead of 'profiles' view
-- FIXED: Target 'user_stats' for score columns (deduced from schema structure)

-- 1. Optimize Login & Account Recovery (Identity Table)
CREATE INDEX IF NOT EXISTS idx_users_device_id ON public.user_profiles (device_id);
CREATE INDEX IF NOT EXISTS idx_users_player_name ON public.user_profiles (player_name);

-- 2. Optimize Leaderboard & Ranking (Stats Table)
-- Access logs & Security warnings indicated 'user_stats' table exists.
-- All score data should be indexed there.
CREATE INDEX IF NOT EXISTS idx_stats_daily_rank 
ON public.user_stats (daily_updated_at, daily_score DESC);

CREATE INDEX IF NOT EXISTS idx_stats_total_score 
ON public.user_stats (score DESC);

-- 3. Monitor Dashboard Performance (Logs)
CREATE INDEX IF NOT EXISTS idx_access_logs_visited_at 
ON public.access_logs ((metadata->>'timestamp'));

CREATE INDEX IF NOT EXISTS idx_game_logs_event_type 
ON public.game_logs (event_type);

CREATE INDEX IF NOT EXISTS idx_game_logs_user_id 
ON public.game_logs (user_id);
