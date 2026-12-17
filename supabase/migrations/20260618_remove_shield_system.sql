-- 1. profiles 뷰에서 shield_count 및 user_assets 조인 제거
CREATE OR REPLACE VIEW public.profiles AS
SELECT 
    up.id,
    up.player_name,
    up.device_id,
    up.gold_medals,
    up.silver_medals,
    up.bronze_medals,
    us.score,
    us.daily_score,
    us.daily_updated_at,
    us.play_count,
    up.updated_at,
    up.created_at
FROM public.user_profiles up
LEFT JOIN public.user_stats us ON up.id = us.user_id;

-- 2. 쉴드 관련 함수(RPC) 제거
DROP FUNCTION IF EXISTS public.claim_ad_shield(text);
DROP FUNCTION IF EXISTS public.use_shield(text);
DROP FUNCTION IF EXISTS public.increment_shield(text);
DROP FUNCTION IF EXISTS public.grant_shield(text, integer);

-- 3. user_assets 테이블에서 쉴드 관련 컬럼 삭제
ALTER TABLE public.user_assets
DROP COLUMN IF EXISTS shield_count,
DROP COLUMN IF EXISTS last_ad_shield_time;
