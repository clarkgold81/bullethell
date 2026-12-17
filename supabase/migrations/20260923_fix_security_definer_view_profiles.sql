-- Supabase Lint: 0010_security_definer_view 해결
-- public.profiles 뷰에 security_invoker = true 를 설정하여
-- 뷰 생성자의 권한 대신 쿼리를 실행하는 사용자/역할(Role)의 권한 및 RLS 정책을 준수하도록 변경합니다.

ALTER VIEW public.profiles SET (security_invoker = true);
