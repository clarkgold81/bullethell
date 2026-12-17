-- Rollback shield cooldown logic temporarily
-- Remove cooldown check from claim_ad_shield until client is deployed

CREATE OR REPLACE FUNCTION public.claim_ad_shield(p_user_id TEXT)
RETURNS JSON AS $$
DECLARE
    v_now TIMESTAMP WITH TIME ZONE := NOW();
    v_current_count INTEGER;
BEGIN
    -- 쿨타임 체크 제거: 항상 실드 지급
    -- (클라이언트 배포 후 다시 쿨타임 로직 적용 예정)
    
    -- 실드 개수 증가
    UPDATE public.user_assets
    SET shield_count = shield_count + 1,
        last_ad_shield_time = v_now
    WHERE user_id = p_user_id
    RETURNING shield_count INTO v_current_count;

    -- 만약 해당 유저의 assets 행이 없는 경우 (신규 유저 등) insert 처리
    IF NOT FOUND THEN
        INSERT INTO public.user_assets (user_id, shield_count, last_ad_shield_time)
        VALUES (p_user_id, 1, v_now)
        RETURNING shield_count INTO v_current_count;
    END IF;

    RETURN json_build_object(
        'success', true,
        'shieldCount', v_current_count,
        'lastUpdateTime', v_now
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
