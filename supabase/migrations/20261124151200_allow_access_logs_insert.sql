-- Ensure client can insert into access_logs
-- Select is restricted to admin by 20261101170000_restrict_log_select.sql
-- Delete is restricted to service_role by 20260115_security_fixes.sql

ALTER TABLE public.access_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow insert for all" ON public.access_logs;
CREATE POLICY "Allow insert for all" ON public.access_logs
    FOR INSERT TO anon, authenticated
    WITH CHECK (true);
