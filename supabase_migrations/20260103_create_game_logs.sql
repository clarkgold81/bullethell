-- 1. game_logs 테이블 생성
CREATE TABLE public.game_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id TEXT, -- Firebase UID (String)
    event_category VARCHAR(50) NOT NULL, -- 'ECONOMY', 'GAMEPLAY', 'SYSTEM', 'SECURITY'
    event_type VARCHAR(50) NOT NULL,     -- 'SHIELD_GRANT', 'GAME_OVER', 'AD_LOAD_FAIL'
    payload JSONB DEFAULT '{}'::jsonb,   -- 상세 데이터
    client_version VARCHAR(20),
    ip_address INET,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. 인덱스 생성
CREATE INDEX idx_logs_user_id ON public.game_logs(user_id);
CREATE INDEX idx_logs_event_type ON public.game_logs(event_type);
CREATE INDEX idx_logs_created_at ON public.game_logs(created_at DESC);

-- 3. RLS (Row Level Security) 설정
ALTER TABLE public.game_logs ENABLE ROW LEVEL SECURITY;

-- 3-1. INSERT: Firebase 유저(Anon)도 로그 적재 가능하도록 허용
CREATE POLICY "Allow anon insert" 
ON public.game_logs FOR INSERT 
TO anon, authenticated
WITH CHECK (true);

-- 3-2. SELECT: 유저는 자신의 로그만 조회 가능 (GDPR 등 고려)
CREATE POLICY "Users can view their own logs" 
ON public.game_logs FOR SELECT 
TO authenticated 
USING (auth.uid() = user_id);

-- 4. (선택) 자동 삭제를 위한 pg_cron 설정 (Supabase Dashboard에서 Extension 활성화 필요)
-- 4. IP 주소 자동 수집 트리거 (서버 사이드)
CREATE OR REPLACE FUNCTION public.set_game_log_ip()
RETURNS TRIGGER AS $$
DECLARE
  headers json;
  xff text;
  first_ip text;
BEGIN
  BEGIN
    headers := current_setting('request.headers', true)::json;
  EXCEPTION WHEN OTHERS THEN
    headers := '{}'::json;
  END;

  xff := headers->>'x-forwarded-for';
  
  IF xff IS NOT NULL THEN
    first_ip := trim(split_part(xff, ',', 1));
    BEGIN
      NEW.ip_address := first_ip::inet;
    EXCEPTION WHEN OTHERS THEN
      NEW.ip_address := NULL;
    END;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER tr_game_logs_ip
BEFORE INSERT ON public.game_logs
FOR EACH ROW
EXECUTE FUNCTION public.set_game_log_ip();

