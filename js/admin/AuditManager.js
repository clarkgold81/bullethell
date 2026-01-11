/**
 * 감사 로그 탭 관리자
 * 관리자 작업 내역 기록 및 조회 기능을 담당합니다.
 */
export class AuditManager {
    constructor(adminApp) {
        this.app = adminApp;
        this.client = adminApp.state.client;
    }

    async logAdminAction(actionType, targetUserId, details = {}) {
        if (!this.app.state.currentUser) return;
        try {
            await this.client.from('admin_audit_logs').insert({
                admin_email: this.app.state.currentUser.email,
                action_type: actionType,
                target_user_id: targetUserId,
                details: details
            });
            console.log(`[Audit] ${actionType} logged.`);
        } catch (e) {
            console.error('Audit Log Failed:', e);
        }
    }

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
            // Join이 제거되었으므로 DB 레벨 필터링은 불가능하거나 구조 변경 필요.
            // 현재는 필터링을 건너뛰거나, 필요한 경우 차후에 비정규화된 컬럼을 추가해야 함.
            if (gp && gp !== 'all') {
                console.warn(
                    '[Audit] Platform filtering temporarily disabled due to schema change'
                );
            }

            const { data, error, count } = await query
                .order('created_at', { ascending: false })
                .range(from, to);

            if (error) throw error;

            this.app.state.auditLogs = data || [];
            this.renderAuditLogs(count);
        } catch (e) {
            console.error('Failed to load audit logs:', e);
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:red;">로드 실패: ${e.message}</td></tr>`;
        }
    }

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
