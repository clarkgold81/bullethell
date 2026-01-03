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
                details: details,
            });
            console.log(`[Audit] ${actionType} logged.`);
        } catch (e) {
            console.error('Audit Log Failed:', e);
        }
    }

    async loadAuditLogs() {
        const tbody = document.getElementById('audit-table-body');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">로딩 중...</td></tr>';

        try {
            const { data, error } = await this.client
                .from('admin_audit_logs')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(50);

            if (error) throw error;
            this.app.state.auditLogs = data;
            this.renderAuditLogs();
        } catch (e) {
            console.error('Failed to load audit logs:', e);
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:red;">로드 실패: ${e.message}</td></tr>`;
        }
    }

    renderAuditLogs() {
        const tbody = document.getElementById('audit-table-body');
        if (!tbody) return;

        if (this.app.state.auditLogs.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="5" style="text-align:center;">기록된 감사 로그가 없습니다.</td></tr>';
            return;
        }

        tbody.innerHTML = this.app.state.auditLogs
            .map((log) => {
                const time = new Date(log.created_at).toLocaleString();
                let details = '-';
                if (log.details) {
                    details = JSON.stringify(log.details).substring(0, 50);
                    if (JSON.stringify(log.details).length > 50) details += '...';
                }

                return `
                <tr>
                    <td>${time}</td>
                    <td>${log.admin_email}</td>
                    <td style="color:#00f2ff">${log.action_type}</td>
                    <td>${log.target_user_id || '-'}</td>
                    <td style="font-size:0.8rem; color:#aaa;">${details}</td>
                </tr>
            `;
            })
            .join('');
    }
}
