-- 일간 랭킹 코인 보상 조정: 1위 200, 2위 100, 3위 50, 4위 이하 20
-- (기존: 1위 300, 2위 200, 3위 150, 4~10위 100, 11~50위 50, 51위 이하 20)
CREATE OR REPLACE FUNCTION public._calc_daily_rank_coins(p_rank integer)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE
        WHEN p_rank = 1 THEN 200
        WHEN p_rank = 2 THEN 100
        WHEN p_rank = 3 THEN 50
        ELSE 20
    END;
$$;
