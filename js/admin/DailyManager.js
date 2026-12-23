import BaseManager from '../core/BaseManager.js';

export class DailyManager extends BaseManager {
    constructor(app) {
        super('DailyManager');
        this.app = app;
        this.client = app.state.client;
        document.getElementById('btn-refresh-daily')?.addEventListener('click', () => this.load());
        document.getElementById('daily-date')?.addEventListener('change', () => this.load());
    }

    getDateKey() {
        const input = /** @type {HTMLInputElement | null} */ (document.getElementById('daily-date'));
        if (input?.value) return input.value;
        const now = new Date(Date.now() - 9 * 60 * 60 * 1000);
        return now.toISOString().slice(0, 10);
    }

    async load() {
        const date = this.getDateKey();
        const input = /** @type {HTMLInputElement | null} */ (document.getElementById('daily-date'));
        if (input) input.value = date;
        const body = document.getElementById('daily-table-body');
        if (!body) return;
        body.innerHTML = '<tr><td colspan="6" class="empty-state">랭킹을 불러오는 중...</td></tr>';
        let query = this.client.from('daily_scores')
            .select('user_id, date_kst, score, updated_at, user_profiles(player_name, platform, is_test)')
            .eq('date_kst', date).order('score', { ascending: false }).limit(100);
        const platform = this.app.state.globalPlatform;
        if (platform && platform !== 'all') query = query.eq('user_profiles.platform', platform);
        const { data, error } = await query;
        if (error) {
            body.innerHTML = `<tr><td colspan="6" class="empty-state">랭킹을 불러오지 못했습니다: ${error.message}</td></tr>`;
            return;
        }
        const rows = (data || []).filter((row) => !row.user_profiles?.is_test);
        body.innerHTML = rows.length ? rows.map((row, index) => {
            const profile = row.user_profiles || {};
            return `<tr><td><strong>${index + 1}</strong></td><td>${profile.player_name || row.user_id.slice(0, 8)}</td><td>${profile.platform || '-'}</td><td><strong>${Number(row.score || 0).toLocaleString()}</strong></td><td>${row.date_kst}</td><td>${new Date(row.updated_at).toLocaleString()}</td></tr>`;
        }).join('') : '<tr><td colspan="6" class="empty-state">해당 일자의 랭킹 데이터가 없습니다.</td></tr>';
    }
}
