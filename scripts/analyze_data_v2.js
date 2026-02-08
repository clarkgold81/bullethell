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
        console.log('--- 🛡️ Flash Dodge Live Data Analysis ---');

        // 1. 전체 유저 수
        const { count: totalUsers } = await supabase
            .from('user_profiles')
            .select('*', { count: 'exact', head: true });

        // 2. 평균 점수 및 생존 시간 분석
        const { data: scores } = await supabase
            .from('game_logs')
            .select('payload')
            .eq('event_type', 'GAME_OVER')
            .order('created_at', { ascending: false })
            .limit(50);

        const avgScore =
            scores.reduce((acc, curr) => acc + (curr.payload.score || 0), 0) / scores.length;
        const avgTime =
            scores.reduce((acc, curr) => acc + (curr.payload.survival_time || 0), 0) /
            scores.length;

        // 3. 광고 시청 완료율 (BM 분석)
        const { count: adRequests } = await supabase
            .from('game_logs')
            .select('*', { count: 'exact', head: true })
            .eq('event_type', 'ad_request');
        const { count: adCompletes } = await supabase
            .from('game_logs')
            .select('*', { count: 'exact', head: true })
            .eq('event_type', 'ad_complete');

        console.log(
            JSON.stringify(
                {
                    totalUsers,
                    avgScore: avgScore.toFixed(0),
                    avgTime: avgTime.toFixed(2),
                    adPerformance: {
                        requests: adRequests,
                        completes: adCompletes,
                        ratio: ((adCompletes / adRequests) * 100).toFixed(1) + '%'
                    },
                    recentSamples: scores.slice(0, 5).map((s) => s.payload)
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
