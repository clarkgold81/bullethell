import BaseManager from '../core/BaseManager.js';

/**
 * 시스템 로그 관리자
 * 게임 실행 로그 조회, 페이로드 포맷팅, 세션 로그 상세 조회를 담당합니다.
 */
export class LogManager extends BaseManager {
    constructor(adminApp) {
        super('LogManager');
        this.app = adminApp;
        this.client = adminApp.state.client;
        this.currentErrors = [];
        this.typesLoaded = false;
    }

    async loadLogs() {
        const { page, limit } = this.app.state.pagination.logs;
        const { search, category, sort, type } = this.app.state.filters.logs;
        this.logger.log(`[LogManager] Loading Logs Page ${page}, search: ${search}`);

        let query = this.client
            .from('game_logs')
            .select('*, user_profiles(player_name, platform)', { count: 'exact' });

        // ERROR 카테고리 제외
        // _fail 타입 중 ECONOMY(광고) 카테고리가 아닌 것도 제외 (에러 탭 대상)
        // → event_category != ERROR AND NOT (event_type ILIKE '%_fail%' AND event_category != 'ECONOMY')
        // Supabase JS: .or()로 역방향 표현 — "_fail이 아니거나, ECONOMY 카테고리인" 로그만 허용
        query = query
            .neq('event_category', 'ERROR')
            .or('event_type.not.ilike.%_fail%,event_category.eq.ECONOMY');

        // [Type Filter]
        if (type && type !== 'all') {
            // 대소문자 무시 (DB 데이터 불일치 대비)
            query = query.ilike('event_type', type);
        }

        if (search) {
            if (category === 'user_name') {
                // DB 레벨 Join Filter 적용 (!inner)
                query = query.filter('user_profiles.player_name', 'ilike', `%${search}%`);
            }
        }

        // Global Platform Filter (DB 레벨 Join Filter)
        const gp = this.app.state.globalPlatform;
        if (gp && gp !== 'all') {
            query = query.filter('user_profiles.platform', 'eq', gp);
        }

        const accessQuery = this.client
            .from('access_logs')
            .select('*, user_profiles(player_name, platform)')
            .order('visited_at', { ascending: sort?.direction === 'asc' })
            .limit(500);
        if (gp && gp !== 'all') accessQuery.filter('user_profiles.platform', 'eq', gp);
        if (search && category === 'user_name') {
            accessQuery.filter('user_profiles.player_name', 'ilike', `%${search}%`);
        }

        const [{ data: gameData, error }, { data: accessData, error: accessError }] = await Promise.all([
            query.order(sort?.field || 'created_at', { ascending: sort?.direction === 'asc' }).limit(500),
            accessQuery
        ]);

        // [Dynamic Filter Population] - 최초 1회 실행
        if (!this.typesLoaded) {
            this.populateEventTypes();
        }

        if (error || accessError) {
            const tbody = document.querySelector('#logs-table tbody');
            if (tbody) tbody.innerHTML = `<tr><td colspan="8">Error: ${(error || accessError).message}</td></tr>`;
            return;
        }

        const normalizedAccessLogs = (accessData || []).map((log) => ({
            ...log,
            id: log.id,
            _source: 'access_logs',
            created_at: log.visited_at,
            event_category: 'SYSTEM',
            event_type: 'USER_ACCESS',
            client_version: log.metadata?.client_version || '-',
            country: '-',
            payload: { ...(log.metadata || {}), access_log_id: log.id }
        }));
        const normalizedGameLogs = (gameData || []).map((log) => ({ ...log, _source: 'game_logs' }));
        let data = normalizedGameLogs.concat(normalizedAccessLogs);
        if (type && type !== 'all') data = data.filter((log) => log.event_type?.toLowerCase() === type.toLowerCase());
        if (search && category !== 'user_name') {
            const needle = search.toLowerCase();
            data = data.filter((log) => JSON.stringify(log.payload || {}).toLowerCase().includes(needle));
        }
        data.sort((a, b) => {
            const direction = sort?.direction === 'asc' ? 1 : -1;
            return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * direction;
        });
        const count = data.length;
        const from = (page - 1) * limit;
        data = data.slice(from, from + limit);

        const tbody = document.querySelector('#logs-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (!data || data.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="8" style="text-align:center;">로그가 없습니다.</td></tr>';
            return;
        }

        data.forEach((log) => {
            const time = new Date(log.created_at).toLocaleString();
            const payloadHtml = this.formatPayload(log.payload);
            const userProfile = log.user_profiles || {};
            const fallbackName = log.user_id
                ? log.user_id.slice(0, 6)
                : log.payload?.anonymous_id
                  ? log.payload.anonymous_id.slice(0, 10)
                  : 'ANONYMOUS';
            const userInfo = {
                name: userProfile.player_name || fallbackName,
                platform: userProfile.platform || log.payload?.platform || 'UNKNOWN',
                country: log.country || '-'
            };
            const deleteAction = log._source === 'access_logs' ? 'deleteAccess' : 'deleteLog';
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><span style="font-size:0.82rem; color:var(--text-muted); font-family:var(--font-mono);">${time}</span></td>
                <td><span style="color:var(--primary); font-family:var(--font-mono); font-size:0.82rem;">v${
                    log.client_version || '-'
                }</span></td>
                <td><span class="log-type ${log.event_category || ''}">${log.event_type}</span></td>
                <td><span title="${log.user_id || '-'}">${userInfo.name}</span></td>
                <td><span style="font-size:0.8rem; color:var(--text-secondary);">${userInfo.country}</span></td>
                <td>${payloadHtml}</td>
                <td>
                    <button class="icon-btn delete-btn" onclick="/** @type {any} */ (window).adminAction('${deleteAction}', '${
                        log.id
                    }')" title="삭제"><i class="fa-solid fa-xmark"></i></button>
                </td>
             `;
            tbody.appendChild(tr);
        });

        // Update Pagination UI
        // @ts-ignore
        window.updatePaginationUI('logs', page, limit, count, (p) => {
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

    async populateEventTypes() {
        try {
            // 최근 500개 로그에서 이벤트 타입 추출
            const { data, error } = await this.client
                .from('game_logs')
                .select('event_type')
                .order('created_at', { ascending: false })
                .limit(500);

            if (error) throw error;
            if (!data) return;

            const types = new Set();
            data.forEach((log) => {
                if (log.event_type) types.add(log.event_type);
            });

            const sortedTypes = Array.from(types).sort();
            const select = document.getElementById('log-type-filter');
            if (select) {
                // 기존 'all' 옵션 유지하고 나머지는 제거 혹은 재생성
                // 하지만 사용자가 이미 선택했을 수 있으므로, 현재 선택값 저장
                const currentVal = /** @type {HTMLSelectElement} */ (select).value;
                select.innerHTML = '<option value="all">모든 타입</option>';

                sortedTypes.forEach((type) => {
                    const option = document.createElement('option');
                    option.value = type;
                    option.textContent = type;
                    select.appendChild(option);
                });

                // 선택값 복구 (만약 리스트에 있다면)
                if (currentVal && sortedTypes.includes(currentVal)) {
                    /** @type {HTMLSelectElement} */ (select).value = currentVal;
                }
            }

            this.typesLoaded = true;
            this.logger.log(`[LogManager] Distinct event types loaded: ${sortedTypes.length}`);
        } catch (e) {
            this.logger.error('[LogManager] Failed to populate event types:', e);
        }
    }

    async viewSessionLogs(sessionId) {
        this.logger.log('[Admin] Viewing Session:', sessionId);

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
                    else if (log.event_type.includes('ITEM'))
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
            this.logger.error('Session Log Error:', err);
            content.innerHTML = `<div style="padding:20px; color:#ff4444;">오류 발생: ${err.message}</div>`;
            setTimeout(() => modal.classList.remove('active'), 2000);
        }
    }

    async loadErrors() {
        const { page, limit } = this.app.state.pagination.errors;
        const { search, sort } = this.app.state.filters.errors;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        this.logger.log(`[LogManager] Loading Errors Page ${page}, search: ${search}`);

        // ERROR 카테고리이거나 event_type에 '_fail'이 포함된 시스템 에러 필터링 (비즈니스/광고 ECONOMY 카테고리 제외)
        let query = this.client
            .from('game_logs')
            .select('*, user_profiles(player_name, platform)', { count: 'exact' })
            .neq('event_category', 'ECONOMY')
            .or('event_category.eq.ERROR,event_type.ilike.%_fail%');

        if (search) {
            query = query.or(
                `event_type.ilike.%${search}%,payload->>error_message.ilike.%${search}%`
            );
        }

        // Global Platform Filter (DB 레벨 Join Filter)
        const gp = this.app.state.globalPlatform;
        if (gp && gp !== 'all') {
            query = query.filter('user_profiles.platform', 'eq', gp);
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

        data.forEach((log) => {
            const time = new Date(log.created_at).toLocaleString();
            const userProfile = log.user_profiles || {};
            const fallbackName = log.user_id
                ? log.user_id.slice(0, 6)
                : log.payload?.anonymous_id
                  ? log.payload.anonymous_id.slice(0, 10)
                  : 'ANONYMOUS';
            const userInfo = {
                name: userProfile.player_name || fallbackName,
                platform: userProfile.platform || log.payload?.platform || 'UNKNOWN'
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
                <td><span style="font-size:0.82rem; color:var(--text-muted); font-family:var(--font-mono);">${time}</span></td>
                <td><span style="color:var(--primary); font-family:var(--font-mono); font-size:0.82rem;">v${
                    log.client_version || '-'
                }</span></td>
                <td style="color:var(--danger); font-weight:600; font-family:var(--font-mono);">${log.event_type}</td>
                <td style="max-width:300px; overflow:hidden; text-overflow:ellipsis;">${errMsg}</td>
                <td><span title="${log.user_id || '-'}">${userInfo.name}</span></td>
                <td style="max-width:400px; overflow:hidden; text-overflow:ellipsis; color:var(--text-muted); font-family:var(--font-mono); font-size:0.78rem;">${stack}</td>
                <td>
                    <button class="icon-btn delete-btn" onclick="/** @type {any} */ (window).adminAction('deleteLog', '${
                        log.id
                    }')" title="삭제"><i class="fa-solid fa-xmark"></i></button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Update Pagination UI
        // @ts-ignore
        window.updatePaginationUI('errors', page, limit, count, (p) => {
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

            this.logger.log(`[Admin] Log deleted: ${logId} (Count: ${count})`);

            // 현재 활성 탭에 따라 데이터 새로고침
            if (this.app.state.currentTab === 'logs') this.loadLogs();
            if (this.app.state.currentTab === 'errors') this.loadErrors();

            // 성공 알림
            this.app.showToast('로그가 삭제되었습니다.', 'success');
        } catch (err) {
            this.logger.error('[Admin] Delete Error:', err);
            alert('로그 삭제 실패: ' + err.message);
        }
    }

    async deleteAccess(logId) {
        if (!confirm('해당 접속 로그를 삭제하시겠습니까? (영구 삭제)')) return;

        try {
            const { error, count } = await this.client
                .from('access_logs')
                .delete({ count: 'exact' })
                .eq('id', logId);

            if (error) throw error;
            if (count === 0) {
                alert('접속 로그를 찾을 수 없거나 삭제 권한이 없습니다.');
                return;
            }

            this.logger.log(`[Admin] Access log deleted: ${logId} (Count: ${count})`);
            if (this.app.state.currentTab === 'logs') this.loadLogs();
            this.app.showToast('로그가 삭제되었습니다.', 'success');
        } catch (err) {
            this.logger.error('[Admin] Access log delete error:', err);
            alert('접속 로그 삭제 실패: ' + err.message);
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
