/**
 * 시스템 로그 탭 관리자
 * 게임 실행 로그 조회, 페이로드 포맷팅, 세션 로그 상세 조회를 담당합니다.
 */
export class LogManager {
    constructor(adminApp) {
        this.app = adminApp;
        this.client = adminApp.state.client;
    }

    async loadLogs() {
        const { page, limit } = this.app.state.pagination.logs;
        const { search, env, type } = this.app.state.filters.logs;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        let query = this.client.from('game_logs').select('*', { count: 'exact' });

        if (env !== 'all') query = query.eq('env', env);
        if (type !== 'all') query = query.eq('event_category', type);

        if (search) {
            query = query.or(`user_id.eq.${search},event_type.ilike.%${search}%`);
        }

        const { data, error } = await query
            .order('created_at', { ascending: false })
            .range(from, to);

        if (error) {
            const tbody = document.querySelector('#logs-table tbody');
            if (tbody) tbody.innerHTML = `<tr><td colspan="6">Error: ${error.message}</td></tr>`;
            return;
        }

        // User Name Mapping
        const userIds = [...new Set(data.map((l) => l.user_id))];
        const userMap = {};
        if (userIds.length > 0) {
            const { data: users } = await this.client
                .from('user_profiles')
                .select('id, player_name')
                .in('id', userIds);
            users?.forEach((u) => (userMap[u.id] = u.player_name));
        }

        const tbody = document.querySelector('#logs-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (data.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="6" style="text-align:center;">로그가 없습니다.</td></tr>';
            return;
        }

        data.forEach((log) => {
            const time = new Date(log.created_at).toLocaleString();
            const payloadHtml = this.formatPayload(log.payload);
            const name = userMap[log.user_id] || log.user_id.slice(0, 6);

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><span style="font-size:0.8rem; color:#888;">${time}</span></td>
                <td><span class="env-badge ${log.env === 'GOOGLE' ? 'prod' : 'dev'}">${
                log.env
            }</span></td>
                <td><span class="log-type ${log.event_category}">${log.event_category}</span></td>
                <td>${log.event_type}</td>
                <td><span title="${log.user_id}">${name}</span></td>
                <td>${payloadHtml}</td>
             `;
            tbody.appendChild(tr);
        });
    }

    formatPayload(payload) {
        if (!payload || Object.keys(payload).length === 0)
            return '<span style="color:#666">-</span>';

        let html = '<div style="display:flex; flex-wrap:wrap; gap:6px; font-size:0.75rem;">';
        for (const [key, val] of Object.entries(payload)) {
            let valStr = String(val);
            let displayVal = valStr;

            if (key === 'session_id') {
                if (valStr.length > 8) displayVal = valStr.slice(0, 8) + '..';
                html += `<span style="background:rgba(0,255,255,0.1); padding:2px 6px; border-radius:4px; color:#00ffff; cursor:pointer; text-decoration:underline;" onclick="window.adminAction('viewSession', '${valStr}')" title="세션 로그 보기">
                    <span style="color:#888; margin-right:2px;">${key}:</span>${displayVal}
                </span>`;
            } else {
                if (key.includes('id') && valStr.length > 8) displayVal = valStr.slice(0, 8) + '..';
                html += `<span style="background:rgba(255,255,255,0.1); padding:2px 6px; border-radius:4px; color:#ccc;">
                    <span style="color:#888; margin-right:2px;">${key}:</span>${displayVal}
                </span>`;
            }
        }
        html += '</div>';
        return html;
    }

    async viewSessionLogs(sessionId) {
        console.log('[Admin] Viewing Session:', sessionId);

        const modal = document.getElementById('user-detail-modal');
        const content = modal.querySelector('.modal-content');
        modal.classList.add('active');
        content.innerHTML =
            '<div style="padding:20px; text-align:center; color:#fff;">세션 로그 로딩 중...</div>';

        try {
            const { data, error } = await this.client
                .from('game_logs')
                .select('*')
                .filter('payload->>session_id', 'eq', sessionId)
                .order('created_at', { ascending: true });

            if (error) throw error;

            let html = `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; border-bottom:1px solid #444; padding-bottom:10px;">
                    <h2 style="margin:0; color:#00f2ff;">세션 상세 기록</h2>
                    <button class="neon-btn close-btn" style="padding:4px 12px;">닫기</button>
                </div>
                <div style="background:#222; padding:10px; border-radius:8px; font-family:monospace; margin-bottom:15px; color:#aaa;">
                    Session ID: <span style="color:#fff;">${sessionId}</span>
                </div>
                <div style="max-height:60vh; overflow-y:auto; background:#111; border:1px solid #333; border-radius:4px;">
                    <table style="width:100%; border-collapse:collapse; font-size:0.85rem;">
                        <thead style="background:#222; position:sticky; top:0;">
                            <tr>
                                <th style="padding:8px; text-align:left; color:#888;">Time (After Start)</th>
                                <th style="padding:8px; text-align:left; color:#888;">Event</th>
                                <th style="padding:8px; text-align:left; color:#888;">Details</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

            if (!data || data.length === 0) {
                html +=
                    '<tr><td colspan="3" style="padding:20px; text-align:center; color:#666;">해당 세션의 로그를 찾을 수 없습니다.</td></tr>';
            } else {
                const startTime = new Date(data[0].created_at).getTime();
                data.forEach((log) => {
                    const time = new Date(log.created_at);
                    const diffMs = time.getTime() - startTime;
                    const diffSec = (diffMs / 1000).toFixed(2);

                    let detailStr = '';
                    if (log.payload) {
                        const { session_id, ...rest } = log.payload;
                        detailStr = JSON.stringify(rest).replace(/["{}]/g, '').replace(/,/g, ', ');
                    }

                    let color = '#ccc';
                    if (log.event_type.includes('START')) color = '#4caf50';
                    else if (log.event_type.includes('OVER') || log.event_type.includes('DEATH'))
                        color = '#f44336';
                    else if (log.event_type.includes('ITEM') || log.event_type.includes('SHIELD'))
                        color = '#ffeb3b';

                    html += `
                        <tr style="border-bottom:1px solid #222;">
                            <td style="padding:6px 8px; color:#666;">+${diffSec}s</td>
                            <td style="padding:6px 8px; color:${color}; font-weight:bold;">${log.event_type}</td>
                            <td style="padding:6px 8px; color:#aaa; font-family:monospace;">${detailStr}</td>
                        </tr>
                    `;
                });
            }

            html += `</tbody></table></div>`;
            content.innerHTML = html;

            content.querySelector('.close-btn').addEventListener('click', () => {
                modal.classList.remove('active');
            });
        } catch (err) {
            console.error('Session Log Error:', err);
            content.innerHTML = `<div style="padding:20px; color:#ff4444;">오류 발생: ${err.message}</div>`;
            setTimeout(() => modal.classList.remove('active'), 2000);
        }
    }
}
