/**
 * TrendStrategy.js
 * 트렌드 데이터 로딩 및 처리를 위한 전략 클래스들입니다.
 */

const EXCLUDED_ADMIN_PLAYER_NAME = '넘버원';

class BaseTrendStrategy {
    constructor(title, label, color) {
        this.title = title;
        this.label = label;
        this.color = color;
    }

    /**
     * @param {any} client
     * @param {any} filters
     * @returns {Promise<{labels: string[], values: any[]}>}
     */
    async load(client, filters) {
        return { labels: [], values: [] };
    }

    aggregateByDay(data) {
        const trend = {};
        data.forEach((d) => {
            const dateStr = d.created_at || d.visited_at;
            if (!dateStr) return;
            const date = new Date(dateStr);
            const kstDate = new Date(date.getTime() + 9 * 60 * 60 * 1000);
            const day = kstDate.toISOString().split('T')[0];
            trend[day] = (trend[day] || 0) + 1;
        });
        return Object.keys(trend)
            .sort()
            .reduce((obj, key) => {
                obj[key] = trend[key];
                return obj;
            }, {});
    }
}

class TotalUsersStrategy extends BaseTrendStrategy {
    constructor() {
        super('누적 유저 추이', 'Total Users', '#38bdf8');
    }
    async load(client, filters) {
        const { start } = filters.dateRange;
        const startDate = new Date(start).toISOString();
        const end = new Date().toISOString();

        const { count: baseCount } = await client
            .from('profiles')
            .select('*', { count: 'exact', head: true })
            .eq('is_test', false)
            .neq('player_name', EXCLUDED_ADMIN_PLAYER_NAME)
            .lt('created_at', startDate);
        const { data: newUsers } = await client
            .from('profiles')
            .select('created_at, player_name')
            .eq('is_test', false)
            .neq('player_name', EXCLUDED_ADMIN_PLAYER_NAME)
            .gte('created_at', startDate)
            .lte('created_at', end);

        const dailyNew = this.aggregateByDay(newUsers || []);
        const labels = Object.keys(dailyNew);
        let currentTotal = baseCount || 0;
        const values = labels.map((day) => {
            currentTotal += dailyNew[day];
            return currentTotal;
        });

        return { labels, values };
    }
}

class NewUsersStrategy extends BaseTrendStrategy {
    constructor() {
        super('일별 신규 가입', 'New Users', '#10b981');
    }
    async load(client, filters) {
        const { start } = filters.dateRange;
        const { data } = await client
            .from('profiles')
            .select('created_at, player_name')
            .eq('is_test', false)
            .neq('player_name', EXCLUDED_ADMIN_PLAYER_NAME)
            .gte('created_at', new Date(start).toISOString())
            .lte('created_at', new Date().toISOString());
        const trend = this.aggregateByDay(data || []);
        return { labels: Object.keys(trend), values: Object.values(trend) };
    }
}

class PlaysTrendStrategy extends BaseTrendStrategy {
    constructor() {
        super('일별 플레이 횟수', 'Plays', '#f59e0b');
    }
    async load(client, filters) {
        const { start } = filters.dateRange;
        const { data } = await client
            .from('game_logs')
            .select('created_at, user_profiles!inner(player_name)')
            .eq('user_profiles.is_test', false)
            .neq('user_profiles.player_name', EXCLUDED_ADMIN_PLAYER_NAME)
            .eq('event_type', 'GAME_START')
            .gte('created_at', new Date(start).toISOString())
            .lte('created_at', new Date().toISOString());
        const trend = this.aggregateByDay(data || []);
        return { labels: Object.keys(trend), values: Object.values(trend) };
    }
}

class AdsTrendStrategy extends BaseTrendStrategy {
    constructor() {
        super('일별 광고 노출 추이', 'Ad Impressions', '#818cf8');
    }
    async load(client, filters) {
        const { start } = filters.dateRange;
        const { data } = await client
            .from('game_logs')
            .select('created_at, user_profiles!inner(is_test, player_name)')
            .eq('user_profiles.is_test', false)
            .neq('user_profiles.player_name', EXCLUDED_ADMIN_PLAYER_NAME)
            .eq('event_category', 'ECONOMY')
            .ilike('event_type', '%AD%')
            .gte('created_at', new Date(start).toISOString())
            .lte('created_at', new Date().toISOString());
        const trend = this.aggregateByDay(data || []);
        return { labels: Object.keys(trend), values: Object.values(trend) };
    }
}

class AccessTrendStrategy extends BaseTrendStrategy {
    constructor() {
        super('일별 접속 횟수', 'Daily Connections', '#0ea5e9');
    }
    async load(client, filters) {
        const { start } = filters.dateRange;
        const { data } = await client
            .from('access_logs')
            .select('visited_at, user_profiles!inner(player_name, is_test)')
            .eq('user_profiles.is_test', false)
            .neq('user_profiles.player_name', EXCLUDED_ADMIN_PLAYER_NAME)
            .gte('visited_at', new Date(start).toISOString())
            .lte('visited_at', new Date().toISOString());
        const trend = this.aggregateByDay(data || []);
        return { labels: Object.keys(trend), values: Object.values(trend) };
    }
}

export const TrendStrategies = {
    'total-users': new TotalUsersStrategy(),
    'new-users': new NewUsersStrategy(),
    plays: new PlaysTrendStrategy(),
    ads: new AdsTrendStrategy(),
    access: new AccessTrendStrategy()
};
