import BaseManager from '../core/BaseManager.js';

/**
 * 감사 로그 탭 관리자
 * 관리자 작업 내역 기록 및 조회 기능을 담당합니다.
 */
export class AuditManager extends BaseManager {
    constructor(adminApp) {
        super('AuditManager');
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
            this.logger.log(`[Audit] ${actionType} logged.`);
        } catch (e) {
            this.logger.error('Audit Log Failed:', e);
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
            // 관계 설정 오류로 인해 단순 조회로 변경 (Join 제거)
            let query = this.client.from('admin_audit_logs').select('*', { count: 'exact' });

            // Global Platform Filter는 user_profiles 관계가 없으므로 임시 비활성화
            /*
            const gp = this.app.state.globalPlatform;
            if (gp && gp !== 'all') {
                // query = query.filter('user_profiles.platform', 'eq', gp);
            }
            */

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
                        try {
                            const detailStr = JSON.stringify(log.details);
                            details = detailStr.substring(0, 50);
                            if (detailStr.length > 50) details += '...';
                        } catch (e) {
                            details = '[Format Error]';
                        }
                    }

                    // user_profiles 조인이 없으므로 target_user_id를 표시
                    const targetName = log.target_user_id || '-';

                    return `
                    <tr>
                        <td><span style="font-size:0.82rem; color:var(--text-muted); font-family:var(--font-mono);">${time}</span></td>
                        <td>${log.admin_email}</td>
                        <td><span class="badge blue">${log.action_type}</span></td>
                        <td><span title="${log.target_user_id || ''}">${targetName}</span></td>
                        <td style="font-size:0.8rem; color:var(--text-secondary);">${details}</td>
                    </tr>
                `;
                })
                .join('');
        }

        // Update Pagination UI
        const { page, limit } = this.app.state.pagination.audit;
        const pageNumbersContainer = document.getElementById('page-numbers-audit');
        const totalItemsSpan = document.getElementById('page-info-audit');

        if (pageNumbersContainer) {
            pageNumbersContainer.innerHTML = '';
            const totalPages = Math.ceil((totalCount || 0) / limit) || 1;

            let startPage = Math.max(1, page - 2);
            let endPage = Math.min(totalPages, startPage + 4);
            if (endPage - startPage < 4) startPage = Math.max(1, endPage - 4);

            for (let i = startPage; i <= endPage; i++) {
                const btn = document.createElement('button');
                btn.innerText = i.toString();
                if (i === page) btn.classList.add('active');
                btn.onclick = () => this.loadAuditLogs(i);
                pageNumbersContainer.appendChild(btn);
            }

            if (totalItemsSpan) {
                totalItemsSpan.innerText = `Total: ${totalCount?.toLocaleString() || 0}`;
            }
        }

        const prevBtn = /** @type {HTMLButtonElement} */ (
            document.getElementById('btn-prev-audit')
        );
        const nextBtn = /** @type {HTMLButtonElement} */ (
            document.getElementById('btn-next-audit')
        );
        if (prevBtn) {
            prevBtn.disabled = page <= 1;
            prevBtn.onclick = () => this.loadAuditLogs(page - 1);
        }
        if (nextBtn) {
            nextBtn.disabled = page * limit >= (totalCount || 0);
            nextBtn.onclick = () => this.loadAuditLogs(page + 1);
        }
    }
}
