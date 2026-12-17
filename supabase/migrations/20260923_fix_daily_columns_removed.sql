-- Fix: daily_score, daily_updated_at 컬럼이 user_stats에서 제거된 후
-- 해당 컬럼을 참조하던 DB 함수들이 에러를 발생시키는 문제를 해결합니다.
--
-- 원인: user_stats 테이블에는 현재 user_id, score, updated_at, play_count 만 존재.
-- 영향받은 함수:
--   - get_rank_reward_status: daily_score, daily_updated_at 참조 → 항상 canClaim:false 반환으로 교체
--   - admin_grant_yesterday_top3_shields: daily_score, daily_updated_at 참조 → DROP

-- 1. get_rank_reward_status 비활성화 (컬럼 없음으로 인한 에러 방지)
CREATE OR REPLACE FUNCTION public.get_rank_reward_status(p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
BEGIN
    -- daily_score / daily_updated_at 컬럼이 user_stats에서 제거되어
    -- 일일 랭크 보상 기능이 비활성화된 상태입니다.
    RETURN jsonb_build_object('canClaim', false, 'reason', 'feature_disabled');
END;
$$;

-- 2. admin_grant_yesterday_top3_shields 제거 (daily_score, daily_updated_at 참조)
DROP FUNCTION IF EXISTS public.admin_grant_yesterday_top3_shields(integer);
DROP FUNCTION IF EXISTS public.admin_grant_yesterday_top3_shields();
