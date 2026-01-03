/**
 * 시스템 로그 관리자
 * 게임 실행 로그 조회, 페이로드 포맷팅, 세션 로그 상세 조회를 담당합니다.
 */
export class LogManager {
    constructor(adminApp) {
        this.app = adminApp;
        this.client = adminApp.state.client;
        this.currentErrors = [];
    }

    async loadLogs() {
        const { page, limit } = this.app.state.pagination.logs;
        const { search, category, type, sort } = this.app.state.filters.logs;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        let query = this.client.from('game_logs').select('*', { count: 'exact' });

        // 에러 로그(SYSTEM 카테고리 또는 _fail 포함) 제외
        query = query.neq('event_category', 'SYSTEM').not('event_type', 'ilike', '%_fail%');

        if (type !== 'all') query = query.eq('event_category', type);

        if (search) {
            if (category === 'user_name') {
                const { data: users } = await this.client
                    .from('user_profiles')
                    .select('id')
                    .ilike('player_name', `%${search}%`);

                if (users && users.length > 0) {
                    const uids = users.map((u) => u.id);
                    query = query.in('user_id', uids);
                } else {
                    query = query.eq('user_id', 'no_match_user_id');
                }
            }
        }

        // Global Platform Filter
        const gp = this.app.state.globalPlatform;
        if (gp && gp !== 'all') {
            const { data: platformUsers } = await this.client
                .from('user_profiles')
                .select('id')
                .eq('platform', gp);
            const uids = platformUsers?.map((u) => u.id) || [];
            if (uids.length > 0) {
                query = query.in('user_id', uids);
            } else {
                query = query.eq('user_id', 'no_match_platform_user');
            }
        }

        const { data, error, count } = await query
            .order(sort?.field || 'created_at', { ascending: sort?.direction === 'asc' })
            .range(from, to);

        if (error) {
            const tbody = document.querySelector('#logs-table tbody');
            if (tbody) tbody.innerHTML = `<tr><td colspan="7">Error: ${error.message}</td></tr>`;
            return;
        }

        const userIds = [...new Set(data.map((l) => l.user_id))];
        const userMap = {};
        if (userIds.length > 0) {
            const { data: users } = await this.client
                .from('user_profiles')
                .select('id, player_name, platform')
                .in('id', userIds);
            users?.forEach((u) => (userMap[u.id] = { name: u.player_name, platform: u.platform }));
        }

        const tbody = document.querySelector('#logs-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (data.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="7" style="text-align:center;">로그가 없습니다.</td></tr>';
            return;
        }

        data.forEach((log) => {
            const time = new Date(log.created_at).toLocaleString();
            const payloadHtml = this.formatPayload(log.payload);
            const userInfo = userMap[log.user_id] || {
                name: log.user_id.slice(0, 6),
                platform: 'UNKNOWN'
            };
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><span style="font-size:0.8rem; color:#888;">${time}</span></td>
                <td><span style="color:#00f2ff; font-family:'JetBrains Mono'; font-size:0.85rem;">v${
                    log.client_version || '-'
                }</span></td>
                <td><span class="log-type ${log.event_category}">${log.event_category}</span></td>
                <td>${log.event_type}</td>
                <td><span title="${log.user_id}">${userInfo.name}</span></td>
                <td>${payloadHtml}</td>
                <td>
                    <button class="icon-btn delete-btn" onclick="/** @type {any} */ (window).adminAction('deleteLog', '${
                        log.id
                    }')" title="삭제">❌</button>
                </td>
             `;
            tbody.appendChild(tr);
        });

        // Update Pagination UI
        updatePaginationUI('logs', page, limit, count, (p) => {
            this.app.state.pagination.logs.page = p;
            this.loadLogs();
        });
    }

    formatPayload(payload) {
        if (!payload || Object.keys(payload).length === 0)
            return '<span style="color:#666">-</span>';

        let html = '<div style="display:flex; flex-wrap:wrap; gap:6px; font-size:0.85rem;">';
        for (const [key, val] of Object.entries(payload)) {
            let displayVal = '';
            let valStr = '';

            if (val !== null && typeof val === 'object') {
                valStr = JSON.stringify(val);
                displayVal = valStr.length > 20 ? valStr.slice(0, 20) + '...' : valStr;
            } else {
                valStr = String(val);
                displayVal = valStr;
            }

            if (key === 'session_id') {
                if (valStr.length > 8) displayVal = valStr.slice(0, 8) + '..';
                html += `<span style="background:rgba(0,255,255,0.1); padding:2px 6px; border-radius:4px; color:#00ffff; cursor:pointer; text-decoration:underline;" onclick="/** @type {any} */ (window).adminAction('viewSession', '${valStr}')" title="세션 로그 보기">
                    <span style="color:#888; margin-right:2px;">${key}:</span>${displayVal}
                </span>`;
            } else {
                if (key.includes('id') && valStr.length > 8) displayVal = valStr.slice(0, 8) + '..';
                html += `<span style="background:rgba(255,255,255,0.1); padding:2px 6px; border-radius:4px; color:#ccc;" title="${valStr.replace(
                    /"/g,
                    '&quot;'
                )}">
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

    async loadErrors() {
        const { page, limit } = this.app.state.pagination.errors;
        const { search, sort } = this.app.state.filters.errors;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        // SYSTEM 카테고리이거나 event_type에 '_fail'이 포함된 로그 필터링
        let query = this.client
            .from('game_logs')
            .select('*', { count: 'exact' })
            .or('event_category.eq.SYSTEM,event_type.ilike.%_fail%');

        if (search) {
            query = query.or(
                `event_type.ilike.%${search}%,payload->>error_message.ilike.%${search}%`
            );
        }

        // Global Platform Filter
        const gp = this.app.state.globalPlatform;
        if (gp && gp !== 'all') {
            const { data: platformUsers } = await this.client
                .from('user_profiles')
                .select('id')
                .eq('platform', gp);
            const uids = platformUsers?.map((u) => u.id) || [];
            if (uids.length > 0) {
                query = query.in('user_id', uids);
            } else {
                query = query.eq('user_id', 'no_match_platform_user');
            }
        }

        const { data, error, count } = await query
            .order(sort?.field || 'created_at', { ascending: sort?.direction === 'asc' })
            .range(from, to);

        // 상세 보기를 위해 현재 에러 데이터 저장
        this.currentErrors = data || [];

        const tbody = document.querySelector('#errors-table-body');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (error) {
            tbody.innerHTML = `<tr><td colspan="7">Error: ${error.message}</td></tr>`;
            return;
        }

        if (!data || data.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="7" style="text-align:center;">에러 로그가 없습니다.</td></tr>';
            return;
        }

        // 유저 이름 매핑
        const userIds = [...new Set(data.map((l) => l.user_id))];
        const userMap = {};
        if (userIds.length > 0) {
            const { data: users } = await this.client
                .from('user_profiles')
                .select('id, player_name, platform')
                .in('id', userIds);
            users?.forEach((u) => (userMap[u.id] = { name: u.player_name, platform: u.platform }));
        }

        data.forEach((log) => {
            const time = new Date(log.created_at).toLocaleString();
            const userInfo = userMap[log.user_id] || {
                name: log.user_id.slice(0, 6),
                platform: 'UNKNOWN'
            };
            const errMsg = log.payload?.error_message || '-';
            const stack =
                log.payload?.stack_trace || (log.payload ? JSON.stringify(log.payload) : '-');

            const tr = document.createElement('tr');
            tr.style.cursor = 'pointer';

            tr.onclick = (e) => {
                if (/** @type {any} */ (e.target).closest('.delete-btn')) return;
                /** @type {any} */ (window).adminAction('viewError', log.id);
            };

            tr.innerHTML = `
                <td><span style="font-size:0.8rem; color:#888;">${time}</span></td>
                <td><span style="color:#00f2ff; font-family:'JetBrains Mono'; font-size:0.85rem;">v${
                    log.client_version || '-'
                }</span></td>
                <td style="color:#ff3333; font-weight:bold;">${log.event_type}</td>
                <td style="max-width:300px; overflow:hidden; text-overflow:ellipsis;">${errMsg}</td>
                <td><span title="${log.user_id}">${userInfo.name}</span></td>
                <td style="max-width:400px; overflow:hidden; text-overflow:ellipsis; color:#888; font-family:monospace; font-size:0.8rem;">${stack}</td>
                <td>
                    <button class="icon-btn delete-btn" onclick="/** @type {any} */ (window).adminAction('deleteLog', '${
                        log.id
                    }')" title="삭제">❌</button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Update Pagination UI
        updatePaginationUI('errors', page, limit, count, (p) => {
            this.app.state.pagination.errors.page = p;
            this.loadErrors();
        });
    }

    async deleteLog(logId) {
        if (!confirm('해당 로그를 삭제하시겠습니까? (영구 삭제)')) return;

        try {
            // 실제 삭제된 행의 수를 확인하기 위해 count 옵션 추가
            const { error, count } = await this.client
                .from('game_logs')
                .delete({ count: 'exact' })
                .eq('id', logId);

            if (error) throw error;

            if (count === 0) {
                alert('로그를 찾을 수 없거나 삭제 권한이 없습니다.');
                return;
            }

            console.log(`[Admin] Log deleted: ${logId} (Count: ${count})`);

            // 현재 활성 탭에 따라 데이터 새로고침
            if (this.app.state.currentTab === 'logs') this.loadLogs();
            if (this.app.state.currentTab === 'errors') this.loadErrors();

            // 성공 알림
            this.app.showToast('로그가 삭제되었습니다.', 'success');
        } catch (err) {
            console.error('[Admin] Delete Error:', err);
            alert('로그 삭제 실패: ' + err.message);
        }
    }

    async viewErrorDetail(logId) {
        const log = this.currentErrors?.find((l) => l.id === logId);
        if (!log) return;

        const modal = document.getElementById('user-detail-modal');
        const content = modal.querySelector('.modal-content');
        modal.classList.add('active');

        const errMsg = log.payload?.error_message || 'N/A';
        const stack = log.payload?.stack_trace || 'No stack trace available.';
        const extra = { ...log.payload };
        delete extra.error_message;
        delete extra.stack_trace;

        content.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; border-bottom:1px solid #444; padding-bottom:10px;">
                <h2 style="margin:0; color:#ff4444;"><i class="fas fa-bug"></i> 에러 상세 정보</h2>
                <button class="neon-btn close-btn" style="padding:4px 12px;">닫기</button>
            </div>
            
            <div style="margin-bottom:20px;">
                <label style="color:#888; font-size:0.9rem; display:block; margin-bottom:5px;">에러 메시지</label>
                <div style="background:rgba(255,0,0,0.1); border:1px solid rgba(255,0,0,0.2); padding:15px; border-radius:8px; color:#fff; font-size:1.1rem; word-break:break-all;">
                    ${errMsg}
                </div>
            </div>

            <div style="margin-bottom:20px;">
                <label style="color:#888; font-size:0.9rem; display:block; margin-bottom:5px;">스택 트레이스 (Stack Trace)</label>
                <pre style="background:#111; border:1px solid #333; padding:15px; border-radius:8px; color:#aaa; font-family:'JetBrains Mono', monospace; font-size:0.85rem; overflow-x:auto; max-height:300px; white-space:pre-wrap;">${stack}</pre>
            </div>

            ${
                Object.keys(extra).length > 0
                    ? `
                <div style="margin-bottom:20px;">
                    <label style="color:#888; font-size:0.9rem; display:block; margin-bottom:5px;">추가 데이터 (Payload)</label>
                    <pre style="background:#1a1a1a; padding:10px; border-radius:4px; color:#88d8ff; font-size:0.85rem;">${JSON.stringify(
                        extra,
                        null,
                        2
                    )}</pre>
                </div>
            `
                    : ''
            }

            <div style="font-size:0.8rem; color:#666; border-top:1px solid #333; pt:10px;">
                Log ID: ${log.id} | 시간: ${new Date(log.created_at).toLocaleString()} | 버전: v${
            log.client_version
        }
            </div>
        `;

        content.querySelector('.close-btn').addEventListener('click', () => {
            modal.classList.remove('active');
        });
    }
}

/**
 * 페이지네이션 UI 업데이트 유틸리티
 * @param {string} suffix - ID 접미사 (logs, errors 등)
 * @param {number} page - 현재 페이지
 * @param {number} limit - 페이지당 아이템 수
 * @param {number|null} count - 전체 아이템 수
 * @param {Function} onPageChange - 페이지 변경 콜백
 */
function updatePaginationUI(suffix, page, limit, count, onPageChange) {
    const pageNumbersContainer = document.getElementById(`page-numbers-${suffix}`);
    const totalItemsSpan = document.getElementById(`page-info-${suffix}`);
    const prevBtn = /** @type {HTMLButtonElement} */ (
        document.getElementById(`btn-prev-${suffix}`)
    );
    const nextBtn = /** @type {HTMLButtonElement} */ (
        document.getElementById(`btn-next-${suffix}`)
    );

    if (pageNumbersContainer) {
        pageNumbersContainer.innerHTML = '';
        const totalPages = Math.ceil((count || 0) / limit) || 1;

        let startPage = Math.max(1, page - 2);
        let endPage = Math.min(totalPages, startPage + 4);
        if (endPage - startPage < 4) startPage = Math.max(1, endPage - 4);

        for (let i = startPage; i <= endPage; i++) {
            const btn = document.createElement('button');
            btn.innerText = i.toString();
            if (i === page) btn.classList.add('active');
            btn.onclick = () => onPageChange(i);
            pageNumbersContainer.appendChild(btn);
        }

        if (totalItemsSpan) {
            totalItemsSpan.innerText = `Total: ${count?.toLocaleString() || 0}`;
        }
    }

    if (prevBtn) {
        prevBtn.disabled = page <= 1;
        prevBtn.onclick = () => onPageChange(page - 1);
    }
    if (nextBtn) {
        nextBtn.disabled = page * limit >= (count || 0);
        nextBtn.onclick = () => onPageChange(page + 1);
    }
}
