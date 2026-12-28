-- 리더보드 비행기 표시용: 유저 프로필에 장착 중인 스킨 저장
ALTER TABLE public.user_profiles
    ADD COLUMN IF NOT EXISTS equipped_skin text NOT NULL DEFAULT 'triangle';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'user_profiles_equipped_skin_check'
    ) THEN
        ALTER TABLE public.user_profiles
            ADD CONSTRAINT user_profiles_equipped_skin_check
            CHECK (equipped_skin IN ('triangle', 'square', 'pentagon', 'hexagon'));
    END IF;
END $$;
