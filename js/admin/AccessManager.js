/**
 * AccessManager.js
 * 접속 로그 관리자
 *
 * BaseManager를 상속받아 표준화된 로깅과 공통 기능을 제공합니다.
 * 유저의 게임 접속 기록(access_logs) 조회 및 필터링을 담당합니다.
 */
import BaseManager from '../core/BaseManager.js';

export class AccessManager extends BaseManager {
    /**
     * @param {any} adminApp - AdminApp 메인 인스턴스 (상호작용용)
     */
    constructor(adminApp) {
        super('AccessManager');
        this.app = adminApp;
        this.client = adminApp.state.client;
    }

    /**
     * 접속 로그 로드
     * @param {number} page - 페이지 번호
     */
    async loadAccessLogs(page = 1) {
        const { limit } = this.app.state.pagination.access;
        const { search, category } = this.app.state.filters.access;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        this.logger.log(`Loading page ${page}, search: ${search}`);

        let query = this.client
            .from('access_logs') // access_logs에서 조회
            .select('*, user_profiles!inner(player_name, platform, is_test)', { count: 'exact' })
            .eq('user_profiles.is_test', false); // is_test=false 인 유저만 필터링

        if (search) {
            if (category === 'user_name') {
                query = query.filter('user_profiles.player_name', 'ilike', `%${search}%`);
            } else if (category === 'user_id') {
                query = query.eq('user_id', search);
            }
        }

        // Global Platform Filter
        const gp = this.app.state.globalPlatform;
        if (gp && gp !== 'all') {
            query = query.filter('user_profiles.platform', 'eq', gp);
        }

        const { data, error, count } = await query
            .order('visited_at', { ascending: false })
            .range(from, to);

        const tbody = document.querySelector('#access-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (error) {
            tbody.innerHTML = `<tr><td colspan="5">Error: ${error.message}</td></tr>`;
            return;
        }

        if (!data || data.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="5" style="text-align:center;">접속 기록이 없습니다.</td></tr>';
            return;
        }

        data.forEach((log) => {
            const time = new Date(log.visited_at).toLocaleString();
            const userProfile = log.user_profiles || {};
            const userInfo = {
                name: userProfile.player_name || log.user_id.slice(0, 8),
                platform: userProfile.platform || 'UNKNOWN'
            };

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><span style="font-size:0.85rem; color:#888;">${time}</span></td>
                <td>
                    <span class="user-link" style="color:#00f2ff; cursor:pointer;" onclick="window.adminAction('user', '${
                        log.user_id
                    }')">
                        ${userInfo.name}
                    </span>
                    <br><small style="color:#444; font-size:0.7rem;">${log.user_id}</small>
                </td>
                <td><span class="env-badge ${userInfo.platform === 'TOSS' ? 'prod' : 'dev'}">${
                    userInfo.platform
                }</span></td>
                <td><div class="payload-box">${this.formatMetadata(log.metadata)}</div></td>
                <td>
                    <button class="icon-btn" onclick="window.adminAction('deleteAccess', '${
                        log.id
                    }')">❌</button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Update Pagination UI
        // @ts-ignore
        if (typeof window.updatePaginationUI === 'function') {
            // @ts-ignore
            window.updatePaginationUI('access', page, limit, count, (p) => {
                this.app.state.pagination.access.page = p;
                this.loadAccessLogs(p);
            });
        }
    }

    /**
     * 메타데이터 포맷팅
     * @param {any} metadata
     * @returns {string}
     */
    formatMetadata(metadata) {
        if (!metadata) return '-';
        const parts = [];
        if (metadata.platform)
            parts.push(`<span style="color:#00f2ff;">${metadata.platform}</span>`);
        if (metadata.userAgent) {
            const ua = metadata.userAgent;
            let browser = 'Unknown';
            if (ua.includes('Toss')) browser = 'Toss';
            else if (ua.includes('Chrome')) browser = 'Chrome';
            else if (ua.includes('Safari')) browser = 'Safari';
            parts.push(`<span style="color:#888;">${browser}</span>`);
        }
        if (metadata.type === 'new_user') {
            parts.push(
                `<span style="background:#ff3333; color:#fff; padding:1px 4px; border-radius:3px; font-size:0.7rem;">NEW</span>`
            );
        }
        return parts.join(' | ') || JSON.stringify(metadata);
    }

    /**
     * 기록 삭제
     * @param {string} id
     */
    async deleteAccess(id) {
        if (!confirm('기록을 삭제하시겠습니까?')) return;
        const { error } = await this.client.from('access_logs').delete().eq('id', id);
        if (error) {
            this.logger.error('삭제 실패: ', error.message);
            alert('삭제 실패: ' + error.message);
        } else {
            this.loadAccessLogs(this.app.state.pagination.access.page);
        }
    }
}
