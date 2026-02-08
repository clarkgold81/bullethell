import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import fs from 'fs';

// .env 파일 로드
const env = dotenv.parse(fs.readFileSync('.env'));
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function analyze() {
    console.log('--- 🛡️ Flash Dodge Live Data Analysis ---');

    // 1. 전체 유저 및 활성 지표
    const { count: totalUsers } = await supabase
        .from('user_profiles')
        .select('*', { count: 'exact', head: true });

    // 2. 플레이 횟수 상위 유저 (Retention 및 Hardcore 유저 확인)
    const { data: topPlayers } = await supabase
        .from('user_stats')
        .select('user_id, play_count')
        .order('play_count', { ascending: false })
        .limit(5);

    // 3. 최근 게임오버 로그 분석 (난이도 및 생존 시간)
    const { data: recentGames } = await supabase
        .from('game_logs')
        .select('payload, created_at')
        .eq('event_type', 'GAME_OVER')
        .order('created_at', { ascending: false })
        .limit(20);

    // 4. 에러 발생 현황 (Stability)
    const { data: recentErrors } = await supabase
        .from('game_logs')
        .select('event_type, payload')
        .eq('event_category', 'ERROR')
        .limit(5);

    console.log(
        JSON.stringify(
            {
                totalUsers,
                topPlayers,
                gameStats: recentGames.map((g) => ({
                    score: g.payload.score,
                    time: g.payload.survival_time,
                    shield: g.payload.with_shield
                })),
                errors: recentErrors
            },
            null,
            2
        )
    );
}

analyze();
