/**
 * AuditManager.js
 * 감사 로그 탭 관리자
 *
 * BaseManager를 상속받아 표준화된 로깅과 공통 기능을 제공합니다.
 * 관리자 작업 내역 기록 및 조회 기능을 담당합니다.
 */
import BaseManager from '../core/BaseManager.js';

export class AuditManager extends BaseManager {
    /**
     * @param {any} adminApp - AdminApp 메인 인스턴스 (상호작용용)
     */
    constructor(adminApp) {
        super('AuditManager');
        this.app = adminApp;
        this.client = adminApp.state.client;
    }

    /**
     * 관리자 작업 로그 기록
     * @param {string} actionType - 작업 유형
     * @param {string} targetUserId - 대상 유저 ID
     * @param {any} details - 상세 내역
     */
    async logAdminAction(actionType, targetUserId, details = {}) {
        if (!this.app.state.currentUser) return;
        try {
            await this.client.from('admin_audit_logs').insert({
                admin_email: this.app.state.currentUser.email,
                action_type: actionType,
                target_user_id: targetUserId,
                details: details
            });
            this.logger.log(`${actionType} logged.`);
        } catch (e) {
            this.logger.error('Audit Log Failed:', e);
        }
    }

    /**
     * 감사 로그 로드
     * @param {number|null} targetPage - 불러올 페이지 번호
     */
    async loadAuditLogs(targetPage = null) {
        if (targetPage !== null) this.app.state.pagination.audit.page = targetPage;

        const { page, limit } = this.app.state.pagination.audit;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        const tbody = document.getElementById('audit-table-body');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">로딩 중...</td></tr>';

        try {
            let query = this.client.from('admin_audit_logs').select('*', { count: 'exact' });

            // Global Platform Filter (DB 레벨 Join Filter)
            const gp = this.app.state.globalPlatform;
            if (gp && gp !== 'all') {
                this.logger.warn('Platform filtering temporarily disabled due to schema change');
            }

            const { data, error, count } = await query
                .order('created_at', { ascending: false })
                .range(from, to);

            if (error) throw error;

            this.app.state.auditLogs = data || [];
            this.renderAuditLogs(count);
        } catch (e) {
            this.logger.error('Failed to load audit logs:', e);
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:red;">로드 실패: ${e.message}</td></tr>`;
        }
    }

    /**
     * 감사 로그 렌더링
     * @param {number} totalCount - 전체 데이터 개수
     */
    renderAuditLogs(totalCount) {
        const tbody = document.getElementById('audit-table-body');
        if (!tbody) return;

        if (this.app.state.auditLogs.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="5" style="text-align:center;">기록된 감사 로그가 없습니다.</td></tr>';
        } else {
            tbody.innerHTML = this.app.state.auditLogs
                .map((log) => {
                    const time = new Date(log.created_at).toLocaleString();
                    let details = '-';
                    if (log.details) {
                        details = JSON.stringify(log.details).substring(0, 50);
                        if (JSON.stringify(log.details).length > 50) details += '...';
                    }

                    let targetName = log.target_user_id || '-';
                    // 만약 log.details에 player_name이 백업되어 있다면 그것을 사용 (향후 개선 사항)
                    if (log.details && log.details.player_name_snapshot) {
                        targetName = `${log.details.player_name_snapshot} (${targetName})`;
                    }

                    return `
                    <tr>
                        <td><span style="font-size:0.8rem; color:#888;">${time}</span></td>
                        <td>${log.admin_email}</td>
                        <td style="color:#00f2ff">${log.action_type}</td>
                        <td><span title="${log.target_user_id || ''}">${targetName}</span></td>
                        <td style="font-size:0.8rem; color:#aaa;">${details}</td>
                    </tr>
                `;
                })
                .join('');
        }

        // Update Pagination UI
        const { page, limit } = this.app.state.pagination.audit;
        // @ts-ignore
        if (typeof window.updatePaginationUI === 'function') {
            // @ts-ignore
            window.updatePaginationUI('audit', page, limit, totalCount, (p) => {
                this.loadAuditLogs(p);
            });
        }
    }
}
