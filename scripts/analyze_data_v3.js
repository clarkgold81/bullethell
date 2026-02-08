import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// .env 파일 수동 파싱
const envPath = path.resolve('.env');
const envContent = fs.readFileSync(envPath, 'utf8');
const env = {};
envContent.split('\n').forEach((line) => {
    const [key, value] = line.split('=');
    if (key && value) env[key.trim()] = value.trim();
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function analyze() {
    try {
        console.log('--- 🛡️ Flash Dodge Live Data Analysis (v3) ---');

        // 1. 이벤트 타입별 카운트 (현황 파악)
        const { data: eventCounts } = await supabase.rpc('get_event_stats_debug');
        // 만약 RPC가 없다면 직접 쿼리
        let stats = {};
        if (!eventCounts) {
            const { data: types } = await supabase.from('game_logs').select('event_type');
            types.forEach((t) => {
                stats[t.event_type] = (stats[t.event_type] || 0) + 1;
            });
        } else {
            stats = eventCounts;
        }

        // 2. 실제 게임 결과 데이터 (snake_case 확인: game_over)
        const { data: gameLogs } = await supabase
            .from('game_logs')
            .select('payload')
            .eq('event_type', 'game_over')
            .order('created_at', { ascending: false })
            .limit(100);

        // 3. 광고 관련 (ad_request, ad_complete)
        const { count: adReq } = await supabase
            .from('game_logs')
            .select('*', { count: 'exact', head: true })
            .eq('event_type', 'ad_request');
        const { count: adDone } = await supabase
            .from('game_logs')
            .select('*', { count: 'exact', head: true })
            .eq('event_type', 'ad_complete');

        console.log(
            JSON.stringify(
                {
                    eventDistribution: stats,
                    gameCount: gameLogs.length,
                    averages: {
                        score: (
                            gameLogs.reduce((a, c) => a + (c.payload.score || 0), 0) /
                            (gameLogs.length || 1)
                        ).toFixed(0),
                        time: (
                            gameLogs.reduce((a, c) => a + (c.payload.survival_time || 0), 0) /
                            (gameLogs.length || 1)
                        ).toFixed(2)
                    },
                    adRatio: ((adDone / (adReq || 1)) * 100).toFixed(1) + '%',
                    last5Scores: gameLogs.slice(0, 5).map((l) => l.payload.score)
                },
                null,
                2
            )
        );
    } catch (e) {
        console.error('Analysis failed:', e);
    }
}

analyze();
