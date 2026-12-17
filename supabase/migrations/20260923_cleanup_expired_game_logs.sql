-- game_logs 만료 데이터 정리 스케줄 및 인덱스 정비
-- 1. expires_at 부분 인덱스 (기존 인덱스가 없을 경우 대비)
CREATE INDEX IF NOT EXISTS idx_game_logs_expires_at 
ON public.game_logs (expires_at) 
WHERE expires_at IS NOT NULL;

-- 2. 기존 중복 크론 제거 및 1시간 주기 크론 등록
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'delete-expired-logs') THEN
        PERFORM cron.unschedule('delete-expired-logs');
    END IF;
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup_expired_logs') THEN
        PERFORM cron.unschedule('cleanup_expired_logs');
    END IF;
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-expired-game-logs') THEN
        PERFORM cron.unschedule('cleanup-expired-game-logs');
    END IF;
END $$;

-- 매 시간 정각(0분)마다 만료된 game_logs 삭제
SELECT cron.schedule(
    'cleanup-expired-game-logs',
    '0 * * * *',
    $$DELETE FROM public.game_logs WHERE expires_at IS NOT NULL AND expires_at < now();$$
);
