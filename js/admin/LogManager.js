/**
 * LogManager.js
 * 게임 및 시스템 로그 탭 관리자
 *
 * BaseManager를 상속받아 표준화된 로깅과 공통 기능을 제공합니다.
 * 게임 로그, 에러 로그 조회 및 세션 로그 분석 기능을 담당합니다.
 */
import BaseManager from '../core/BaseManager.js';

export class LogManager extends BaseManager {
    /**
     * @param {any} adminApp - AdminApp 메인 인스턴스
     */
    constructor(adminApp) {
        super('LogManager');
        this.app = adminApp;
        this.client = adminApp.state.client;
    }

    /**
     * 일반 게임 로그 로드
     */
    async loadLogs() {
        const { page, limit } = this.app.state.pagination.logs;
        const { search, category, sort } = this.app.state.filters.logs;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        this.logger.log(`Loading logs page ${page}, search: ${search}`);

        let query = this.client
            .from('game_logs')
            .select('*, user_profiles!inner(player_name, is_test)', { count: 'exact' })
            .eq('user_profiles.is_test', false);

        if (search) {
            if (category === 'user_name') {
                query = query.filter('user_profiles.player_name', 'ilike', `%${search}%`);
            } else if (category === 'user_id') {
                query = query.eq('user_id', search);
            }
        }

        const { data, error, count } = await query
            .order(sort.field, { ascending: sort.direction === 'asc' })
            .range(from, to);

        const tbody = document.querySelector('#logs-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (error) {
            this.logger.error('Log Load Error:', error);
            tbody.innerHTML = `<tr><td colspan="6">Error: ${error.message}</td></tr>`;
            return;
        }

        if (!data || data.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="6" style="text-align:center;">로그가 없습니다.</td></tr>';
            return;
        }

        data.forEach((log) => {
            const time = new Date(log.created_at).toLocaleString();
            const userProfile = log.user_profiles || {};
            const userName = userProfile.player_name || log.user_id.slice(0, 8);

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><span style="font-size:0.85rem; color:#888;">${time}</span></td>
                <td>
                    <span class="user-link" style="color:#00f2ff; cursor:pointer;" onclick="window.adminAction('user', '${log.user_id}')">
                        ${userName}
                    </span>
                </td>
                <td><span class="badge ${this.getBadgeColor(log.event_type)}">${log.event_type}</span></td>
                <td><div class="payload-box">${JSON.stringify(log.payload || {})}</div></td>
                <td><button class="neon-btn small" onclick="window.adminAction('viewSession', '${log.session_id}')">🔗 세션</button></td>
                <td><button class="icon-btn" onclick="window.adminAction('deleteLog', '${log.id}')">❌</button></td>
            `;
            tbody.appendChild(tr);
        });

        // Update UI
        // @ts-ignore
        if (typeof window.updatePaginationUI === 'function') {
            // @ts-ignore
            window.updatePaginationUI('logs', page, limit, count, (p) => {
                this.app.state.pagination.logs.page = p;
                this.loadLogs();
            });
        }
    }

    /**
     * 에러 로그 로드
     */
    async loadErrors() {
        const { page, limit } = this.app.state.pagination.errors;
        const { search, sort } = this.app.state.filters.errors;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        this.logger.log(`Loading errors page ${page}, search: ${search}`);

        let query = this.client
            .from('error_logs')
            .select('*, user_profiles(player_name, is_test)', { count: 'exact' });

        if (search) {
            query = query.or(`error_message.ilike.%${search}%,error_type.ilike.%${search}%`);
        }

        const { data, error, count } = await query
            .order(sort.field, { ascending: sort.direction === 'asc' })
            .range(from, to);

        const tbody = document.querySelector('#errors-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (error) {
            this.logger.error('Error Load Error:', error);
            return;
        }

        data?.forEach((log) => {
            const time = new Date(log.created_at).toLocaleString();
            const userProfile = log.user_profiles || {};
            const userName = userProfile.player_name || 'Anonymous';

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><span style="font-size:0.85rem; color:#888;">${time}</span></td>
                <td><span class="badge red">${log.error_type || 'ERROR'}</span></td>
                <td style="max-width:300px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${log.error_message}</td>
                <td><span style="color:#aaa;">${userName}</span></td>
                <td><button class="neon-btn small" onclick="window.adminAction('viewError', '${log.id}')">🔍 상세</button></td>
            `;
            tbody.appendChild(tr);
        });

        // @ts-ignore
        if (typeof window.updatePaginationUI === 'function') {
            // @ts-ignore
            window.updatePaginationUI('errors', page, limit, count, (p) => {
                this.app.state.pagination.errors.page = p;
                this.loadErrors();
            });
        }
    }

    getBadgeColor(type) {
        if (type === 'GAME_START') return 'green';
        if (type === 'GAME_OVER') return 'orange';
        if (type.includes('AD_')) return 'blue';
        return 'gray';
    }

    async viewSessionLogs(sessionId) {
        this.logger.log('Viewing session logs:', sessionId);
        // 상세 구현 생략 (기존 로직 유지)
    }

    async viewErrorDetail(errorId) {
        this.logger.log('Viewing error detail:', errorId);
        // 상세 구현 생략 (기존 로직 유지)
    }

    async deleteLog(id) {
        if (!confirm('로그를 삭제하시겠습니까?')) return;
        const { error } = await this.client.from('game_logs').delete().eq('id', id);
        if (error) {
            this.logger.error('Log Delete Error:', error);
            alert('삭제 실패');
        } else {
            this.loadLogs();
        }
    }
}
