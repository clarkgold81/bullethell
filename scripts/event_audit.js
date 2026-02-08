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

async function analyze() {
    try {
        console.log('--- 🔍 Event Type Full Audit ---');

        // 모든 존재하는 고유 이벤트 타입 조회
        const { data: allTypes } = await supabase.from('game_logs').select('event_type');

        const typeMap = {};
        allTypes.forEach((t) => {
            typeMap[t.event_type] = (typeMap[t.event_type] || 0) + 1;
        });

        // 'SCORE'나 'SUBMIT'이 들어간 이벤트 확인
        const scoreEvents = Object.keys(typeMap).filter(
            (k) => k.includes('SCORE') || k.includes('SUBMIT')
        );

        console.log('All Detected Types:', JSON.stringify(typeMap, null, 2));
        console.log('Score Related Events:', scoreEvents);

        // 최근 10개 로그의 전체 데이터 샘플 확인 (실제 필드명 확인용)
        const { data: samples } = await supabase
            .from('game_logs')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(10);

        console.log('Latest Log Samples (Keys):', Object.keys(samples[0] || {}));
        if (samples[0]) console.log('Sample Payload:', JSON.stringify(samples[0].payload, null, 2));
    } catch (e) {
        console.error('Audit failed:', e);
    }
}

analyze();
