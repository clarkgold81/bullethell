-- 예전 순위 보상(누적 순위 기준, 2026-09부터 항상 canClaim:false로 막혀 있던 기능) 완전 삭제.
-- 지금 쓰는 보상은 일간 순위 보상(get_daily_rank_reward_status / claim_daily_rank_reward)이며 이 파일과 무관하다.
--
-- 삭제 대상
--   - 함수 public.get_rank_reward_status, public.claim_rank_reward (인자 형태와 관계없이 모두)
--   - 컬럼 public.user_assets.last_rank_reward_time (예전 보상 수령 시각. 클라이언트에서 더 이상 읽지 않음)

DO $$
DECLARE
    fn record;
BEGIN
    FOR fn IN
        SELECT p.oid::regprocedure AS sig
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname IN ('get_rank_reward_status', 'claim_rank_reward')
    LOOP
        EXECUTE format('DROP FUNCTION IF EXISTS %s', fn.sig);
    END LOOP;
END;
$$;

ALTER TABLE IF EXISTS public.user_assets DROP COLUMN IF EXISTS last_rank_reward_time;
