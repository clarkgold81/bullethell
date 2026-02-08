import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

const envPath = path.resolve('.env');
const envContent = fs.readFileSync(envPath, 'utf8');
const env = {};
envContent.split('\n').forEach((line) => {
    const [key, value] = line.split('=');
    if (key && value) env[key.trim()] = value.trim();
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function checkRealScore() {
    try {
        console.log('--- 🏆 Real Score & Play Count Check ---');

        // 1. 프로필 테이블에서 점수 보유자 확인
        const { data: topProfiles } = await supabase
            .from('profiles')
            .select('player_name, score, daily_score')
            .gt('score', 0)
            .order('score', { ascending: false })
            .limit(10);

        // 2. 통계 테이블에서 플레이 횟수 확인
        const { data: topStats } = await supabase
            .from('user_stats')
            .select('user_id, play_count')
            .order('play_count', { ascending: false })
            .limit(10);

        console.log('Top 10 Profiles:', JSON.stringify(topProfiles, null, 2));
        console.log('Top 10 Stats:', JSON.stringify(topStats, null, 2));
    } catch (e) {
        console.error('Check failed:', e);
    }
}

checkRealScore();
