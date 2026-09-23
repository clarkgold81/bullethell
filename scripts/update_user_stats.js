// Script to halve all scores in user_stats table
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Supabase configuration missing in environment variables.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function halveScores() {
  try {
    // Fetch all rows with id and score
    const { data, error } = await supabase.from('user_stats').select('id, score');
    if (error) throw error;
    if (!data || data.length === 0) {
      console.log('No user_stats rows found.');
      return;
    }
    const updates = data.map(row => ({
      id: row.id,
      score: Math.floor(row.score / 2)
    }));
    // Upsert updates (on conflict id)
    const { error: upsertError } = await supabase
      .from('user_stats')
      .upsert(updates, { onConflict: 'id' });
    if (upsertError) throw upsertError;
    console.log(`Updated ${updates.length} rows, halved scores.`);
  } catch (e) {
    console.error('Failed to halve scores:', e);
  }
}

halveScores();
