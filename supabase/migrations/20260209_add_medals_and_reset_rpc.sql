-- 1. user_profiles 테이블에 메달 컬럼 추가
ALTER TABLE public.user_profiles
ADD COLUMN IF NOT EXISTS gold_medals integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS silver_medals integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS bronze_medals integer DEFAULT 0;

-- 2. profiles 뷰 업데이트 (메달 정보 포함)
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
    ua.shield_count,
    up.updated_at,
    up.created_at
FROM public.user_profiles up
LEFT JOIN public.user_stats us ON up.id = us.user_id
LEFT JOIN public.user_assets ua ON up.id = ua.user_id;

-- 3. 리더보드 리셋 및 메달 지급 RPC 생성
CREATE OR REPLACE FUNCTION public.reset_leaderboard_and_award_medals()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_record RECORD;
    v_updated_count integer := 0;
BEGIN
    -- 현재 리더보드 상위 3명 추출 및 메달 지급
    FOR v_record IN (
        SELECT user_id, 
               rank() OVER (ORDER BY score DESC) as ranking
        FROM public.user_stats
        WHERE score > 0
        ORDER BY score DESC
        LIMIT 10 -- 동점자 처리를 위해 여유 있게 가져옴
    )
    LOOP
        IF v_record.ranking = 1 THEN
            UPDATE public.user_profiles SET gold_medals = gold_medals + 1 WHERE id = v_record.user_id;
            v_updated_count := v_updated_count + 1;
        ELSIF v_record.ranking = 2 THEN
            UPDATE public.user_profiles SET silver_medals = silver_medals + 1 WHERE id = v_record.user_id;
            v_updated_count := v_updated_count + 1;
        ELSIF v_record.ranking = 3 THEN
            UPDATE public.user_profiles SET bronze_medals = bronze_medals + 1 WHERE id = v_record.user_id;
            v_updated_count := v_updated_count + 1;
        END IF;
    END LOOP;

    -- 모든 유저의 리더보드 점수 리셋
    UPDATE public.user_stats
    SET score = 0,
        updated_at = now();

    RETURN json_build_object(
        'success', true,
        'awarded_count', v_updated_count,
        'reset_at', now()
    );
END;
$$;

-- 4. pg_cron 스케줄링 설정 (매주 월요일 00:00 KST = 일요일 15:00 UTC)
-- 주의: 이 명령은 관리자 권한이 필요하며, Supabase 대시보드의 SQL Editor에서 직접 실행하는 것을 권장합니다.
/*
SELECT cron.schedule(
    'weekly-leaderboard-reset',
    '0 15 * * 0', -- 15:00 UTC on Sunday = 00:00 KST on Monday
    'SELECT public.reset_leaderboard_and_award_medals()'
);
*/
