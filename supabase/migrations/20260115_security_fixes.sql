-- 1. Secure View: Ensure 'profiles' view uses invoker's privileges
-- This prevents the view from bypassing RLS of underlying tables using the owner's (likely admin) privileges.
-- Note: Requires Postgres 15+. If older, this might fail or need recreation.
ALTER VIEW public.profiles SET (security_invoker = true);

-- 2. Secure Functions: Set fixed search_path to prevent hijacking
ALTER FUNCTION public.admin_delete_user(text) SET search_path = public;
ALTER FUNCTION public.get_dashboard_stats(timestamp with time zone, timestamp with time zone, text) SET search_path = public;

-- 3. Lock down DELETE on logs
-- Clients never need to delete logs. Restrict to service_role (Admin/Edge Functions).
DROP POLICY IF EXISTS "Allow delete for all" ON public.access_logs;
CREATE POLICY "Service role delete only" ON public.access_logs FOR DELETE TO service_role USING (true);

DROP POLICY IF EXISTS "Allow delete for all" ON public.game_logs;
CREATE POLICY "Service role delete only" ON public.game_logs FOR DELETE TO service_role USING (true);

-- 4. Lock down user_assets UPDATE
-- 'user_assets' are updated exclusively via RPCs (increment_shield, use_shield).
-- Clients should NOT be able to update this table directly via REST.
DROP POLICY IF EXISTS "Allow users to update own assets" ON public.user_assets;
-- We do NOT add a replacement UPDATE policy, effectively disabling client-side updates.
-- SELECT access is still required for the 'profiles' view/client reads.
-- Existing SELECT policy is preserved (or assumed to exist).
