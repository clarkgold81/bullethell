BEGIN;

CREATE OR REPLACE FUNCTION public.is_log_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT
        lower(coalesce(auth.jwt() ->> 'email', '')) = 'clarkgold81@gmail.com'
        AND coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') = 'google';
$function$;

REVOKE ALL ON FUNCTION public.is_log_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_log_admin() TO authenticated, service_role;

DROP POLICY IF EXISTS "Allow full read access" ON public.game_logs;
DROP POLICY IF EXISTS "Allow select for all" ON public.access_logs;

ALTER TABLE public.game_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow log admin read" ON public.game_logs
    FOR SELECT TO authenticated
    USING (public.is_log_admin());

CREATE POLICY "Allow log admin read" ON public.access_logs
    FOR SELECT TO authenticated
    USING (public.is_log_admin());

COMMIT;
