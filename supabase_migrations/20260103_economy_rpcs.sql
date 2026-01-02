-- 1. Daily Reward Claim RPC
-- 클라이언트에서의 날짜 계산 및 업데이트를 차단하고, 서버에서 검증 후 처리
CREATE OR REPLACE FUNCTION public.claim_daily_reward()
RETURNS JSON AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_last_claim_time TIMESTAMPTZ;
    v_daily_current_day INT;
    v_shield_count INT;
    v_next_day INT;
    v_reward_amount INT;
    v_kst_now DATE;
    v_kst_last DATE;
BEGIN
    IF v_user_id IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    -- 1. 현재 상태 조회
    SELECT last_claim_time, daily_current_day, shield_count
    INTO v_last_claim_time, v_daily_current_day, v_shield_count
    FROM public.user_assets
    WHERE user_id = v_user_id;

    IF NOT FOUND THEN
        -- 유저 자산 row가 없으면 생성? 보통은 회원가입 시 생김.
        RETURN json_build_object('success', false, 'error', 'User assets not found');
    END IF;

    -- 2. 날짜 체크 (KST 기준)
    -- timezone('Asia/Seoul', now()) -> 한국 시간대의 timestamp
    v_kst_now := (now() AT TIME ZONE 'Asia/Seoul')::date;
    
    IF v_last_claim_time IS NOT NULL THEN
        v_kst_last := (v_last_claim_time AT TIME ZONE 'Asia/Seoul')::date;
        
        IF v_kst_last = v_kst_now THEN
            RETURN json_build_object('success', false, 'isAlreadyClaimed', true);
        END IF;
    END IF;

    -- 3. 다음 보상일 계산 (1~7 반복)
    -- 기존 로직: (current % 7) + 1
    v_next_day := (COALESCE(v_daily_current_day, 0) % 7) + 1;

    -- 4. 보상량 계산
    IF v_next_day = 7 THEN
        v_reward_amount := 3;
    ELSIF v_next_day >= 4 THEN
        v_reward_amount := 2;
    ELSE
        v_reward_amount := 1;
    END IF;

    -- 5. 업데이트
    UPDATE public.user_assets
    SET 
        last_claim_time = now(),
        daily_current_day = v_next_day,
        shield_count = COALESCE(v_shield_count, 0) + v_reward_amount,
        updated_at = now()
    WHERE user_id = v_user_id;

    -- 로그는 트리거로 쌓거나 클라이언트가 결과를 보고 처리? 
    -- DBA 관점에서는 함수 내에서 game_logs에 insert하는게 가장 확실함.
    -- 하지만 LogManager 구조를 유지하기 위해 일단 리턴값만 잘 전달.

    RETURN json_build_object(
        'success', true, 
        'shieldCount', COALESCE(v_shield_count, 0) + v_reward_amount,
        'rewardAmount', v_reward_amount,
        'dayCount', v_next_day
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 2. Use Shield RPC
-- 실드 소모 로직 서버화
CREATE OR REPLACE FUNCTION public.use_shield()
RETURNS JSON AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_shield_count INT;
BEGIN
    IF v_user_id IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    SELECT shield_count INTO v_shield_count
    FROM public.user_assets
    WHERE user_id = v_user_id;

    IF v_shield_count IS NULL OR v_shield_count <= 0 THEN
        RETURN json_build_object('success', false, 'error', 'No shields available');
    END IF;

    UPDATE public.user_assets
    SET 
        shield_count = v_shield_count - 1,
        updated_at = now()
    WHERE user_id = v_user_id;

    RETURN json_build_object('success', true, 'shieldCount', v_shield_count - 1);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
