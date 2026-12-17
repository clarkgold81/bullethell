-- 1. `increment_play_count` RPC Function
-- This function allows incrementing play_count securely without exposing direct update access to clients.
CREATE OR REPLACE FUNCTION public.increment_play_count(p_user_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_new_count integer;
BEGIN
    -- Auth check: Users can only increment their own play count (unless service_role)
    IF auth.role() != 'service_role' AND auth.uid()::text != p_user_id THEN
        RAISE EXCEPTION 'Not authorized to increment play count for other users';
    END IF;

    INSERT INTO public.user_stats (user_id, play_count, updated_at)
    VALUES (p_user_id, 1, now())
    ON CONFLICT (user_id)
    DO UPDATE SET
        play_count = user_stats.play_count + 1,
        updated_at = now()
    RETURNING play_count INTO v_new_count;

    RETURN v_new_count;
END;
$$;

-- 2. RLS Policies for user_stats (Fallback Support)
-- If the RPC fails or client fallback is triggered, these policies allow the client to update their own stats.

ALTER TABLE public.user_stats ENABLE ROW LEVEL SECURITY;

-- Drop existing policies to avoid conflicts or duplication
DROP POLICY IF EXISTS "Users can view own stats" ON public.user_stats;
DROP POLICY IF EXISTS "Users can update own stats" ON public.user_stats;
DROP POLICY IF EXISTS "Users can insert own stats" ON public.user_stats;
DROP POLICY IF EXISTS "Allow users to upsert own stats" ON public.user_stats;

-- Allow users to SELECT their own stats
CREATE POLICY "Users can view own stats"
ON public.user_stats FOR SELECT
USING (auth.uid()::text = user_id::text);

-- Allow users to INSERT/UPDATE their own stats
-- We use a comprehensive policy for INSERT and UPDATE (ALL or specific)
CREATE POLICY "Users can upsert own stats"
ON public.user_stats FOR INSERT
WITH CHECK (auth.uid()::text = user_id::text);

CREATE POLICY "Users can update own stats"
ON public.user_stats FOR UPDATE
USING (auth.uid()::text = user_id::text);
