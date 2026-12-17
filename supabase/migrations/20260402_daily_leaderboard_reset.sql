-- 1. 새로운 데일리 메달 지급 및 리셋 RPC 생성
CREATE OR REPLACE FUNCTION public.reset_leaderboard_and_award_medals()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_record RECORD;
    v_updated_count integer := 0;
    v_start_of_yesterday_utc timestamptz;
BEGIN
    -- [KST 자정 기준] 어제의 시작 시간(UTC)을 구합니다
    -- 현재 시간(now)이 15:00 UTC (KST 00:00) 직후라면, 
    -- 24시간 전인 이전 날 15:00 UTC (이전 날 KST 00:00)을 대상 기간으로 잡습니다.
    v_start_of_yesterday_utc := (now() AT TIME ZONE 'UTC') - interval '24 hours';

    -- 어제 데일리 보드 상위 3명 추출 및 메달 지급
    FOR v_record IN (
        SELECT user_id, 
               rank() OVER (ORDER BY daily_score DESC) as ranking
        FROM public.user_stats
        WHERE daily_score > 0
        AND daily_updated_at >= v_start_of_yesterday_utc
        ORDER BY daily_score DESC
        LIMIT 10
    )
    LOOP
        IF v_record.ranking = 1 THEN
            UPDATE public.user_profiles SET gold_medals = COALESCE(gold_medals, 0) + 1 WHERE id = v_record.user_id;
            v_updated_count := v_updated_count + 1;
        ELSIF v_record.ranking = 2 THEN
            UPDATE public.user_profiles SET silver_medals = COALESCE(silver_medals, 0) + 1 WHERE id = v_record.user_id;
            v_updated_count := v_updated_count + 1;
        ELSIF v_record.ranking = 3 THEN
            UPDATE public.user_profiles SET bronze_medals = COALESCE(bronze_medals, 0) + 1 WHERE id = v_record.user_id;
            v_updated_count := v_updated_count + 1;
        END IF;
    END LOOP;

    -- 기존에 일괄로 0으로 만들던 리셋(score=0) 처리는 데일리 탭과 오버올 탭의 분리로 인해 제거합니다.
    -- (daily_score는 submit_score 시 날짜가 다르면 자동 갱신됨)

    RETURN json_build_object(
        'success', true,
        'awarded_count', v_updated_count,
        'reset_at', now()
    );
END;
$$;

-- 2. 기존 주간 스케줄 제거 및 데일리 스케줄 등록
-- 주의: 이 명령들은 Supabase 대시보드의 SQL Editor에서 직접 실행해야 할 수 있습니다 (관리자 권한 필요).
/*
-- 기존 주간 스케줄 제거
SELECT cron.unschedule('weekly-leaderboard-reset');

-- 새로운 데일리 스케줄 등록 (매일 KST 00:00 = UTC 15:00)
SELECT cron.schedule(
    'daily-leaderboard-reset',
    '0 15 * * *', 
    'SELECT public.reset_leaderboard_and_award_medals()'
);
*/
