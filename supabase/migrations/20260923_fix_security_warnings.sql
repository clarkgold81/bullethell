-- ============================================================
-- Supabase 보안 경고(WARN) 해결
-- 1. function_search_path_mutable: search_path 미설정 함수 수정
-- 2. anon/authenticated_security_definer_function_executable:
--    PUBLIC 박탈 후 필요한 역할에만 EXECUTE 재부여
-- ============================================================

-- ============================================================
-- [1] function_search_path_mutable 해결
--     get_daily_reset_time, get_rank_reward_status 에 search_path 추가
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_daily_reset_time()
RETURNS timestamp with time zone
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $$
BEGIN
    -- 현재 KST 날짜의 00:00:00을 UTC로 반환
    RETURN (CURRENT_DATE AT TIME ZONE 'Asia/Seoul');
END;
$$;

CREATE OR REPLACE FUNCTION public.get_rank_reward_status(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
    -- daily_score / daily_updated_at 컬럼이 user_stats에서 제거되어
    -- 일일 랭크 보상 기능이 비활성화된 상태입니다.
    RETURN jsonb_build_object('canClaim', false, 'reason', 'feature_disabled');
END;
$$;

-- ============================================================
-- [2] 함수 EXECUTE 권한 정리
--     전략: PUBLIC 박탈 → 실제로 필요한 역할에만 재부여
--           anon이 SECURITY DEFINER 함수를 호출할 수 없도록 차단
-- ============================================================

-- [admin_add_shields] 앱 어디에서도 호출하지 않음 → service_role 만
REVOKE EXECUTE ON FUNCTION public.admin_add_shields(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_add_shields(text, integer) TO service_role;

-- [admin_delete_user] admin 페이지(authenticated)가 호출 → authenticated + service_role
REVOKE EXECUTE ON FUNCTION public.admin_delete_user(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(text) TO authenticated, service_role;

-- [handle_new_user] 트리거 함수, RPC 직접 호출 불필요 → service_role 만
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;

-- [set_game_log_ip] 트리거 함수, RPC 직접 호출 불필요 → service_role 만
REVOKE EXECUTE ON FUNCTION public.set_game_log_ip() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_game_log_ip() TO service_role;

-- [increment_shield] 어드민/서버에서만 사용 → authenticated + service_role
REVOKE EXECUTE ON FUNCTION public.increment_shield(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_shield(text, integer) TO authenticated, service_role;

-- [claim_daily_reward] 로그인 유저만 사용 → authenticated + service_role
REVOKE EXECUTE ON FUNCTION public.claim_daily_reward(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_daily_reward(text) TO authenticated, service_role;

-- [claim_rank_reward] 로그인 유저만 사용 → authenticated + service_role
REVOKE EXECUTE ON FUNCTION public.claim_rank_reward(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_rank_reward(text) TO authenticated, service_role;

-- [submit_score] 로그인 유저만 점수 제출 → authenticated + service_role
REVOKE EXECUTE ON FUNCTION public.submit_score(text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_score(text, integer) TO authenticated, service_role;

-- [increment_play_count] 로그인 유저만 → authenticated + service_role
REVOKE EXECUTE ON FUNCTION public.increment_play_count(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_play_count(text) TO authenticated, service_role;

-- [get_daily_reset_time] 로그인 유저만 → authenticated + service_role
REVOKE EXECUTE ON FUNCTION public.get_daily_reset_time() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_daily_reset_time() TO authenticated, service_role;

-- [get_rank_reward_status] 로그인 유저만 → authenticated + service_role
REVOKE EXECUTE ON FUNCTION public.get_rank_reward_status(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_rank_reward_status(text) TO authenticated, service_role;
