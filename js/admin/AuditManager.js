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
            const { data, error, count } = await this.client
                .from('admin_audit_logs')
                .select('*', { count: 'exact' })
                .order('created_at', { ascending: false })
                .range(from, to);

            if (error) throw error;

            // 유저 플랫폼 매핑
            const targetUserIds = [...new Set(data.map((l) => l.target_user_id).filter(Boolean))];
            const platformMap = {};
            if (targetUserIds.length > 0) {
                const { data: profiles } = await this.client
                    .from('user_profiles')
                    .select('id, platform')
                    .in('id', targetUserIds);
                profiles?.forEach((p) => (platformMap[p.id] = p.platform));
            }

            this.app.state.auditLogs = data.map((log) => ({
                ...log,
                target_platform: platformMap[log.target_user_id] || 'UNKNOWN'
            }));
            this.renderAuditLogs(count);
        } catch (e) {
            console.error('Failed to load audit logs:', e);
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:red;">로드 실패: ${e.message}</td></tr>`;
        }
    }

    renderAuditLogs(totalCount) {
        const tbody = document.getElementById('audit-table-body');
        if (!tbody) return;

        if (this.app.state.auditLogs.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="6" style="text-align:center;">기록된 감사 로그가 없습니다.</td></tr>';
        } else {
            tbody.innerHTML = this.app.state.auditLogs
                .map((log) => {
                    const time = new Date(log.created_at).toLocaleString();
                    let details = '-';
                    if (log.details) {
                        details = JSON.stringify(log.details).substring(0, 50);
                        if (JSON.stringify(log.details).length > 50) details += '...';
                    }

                    const platform = log.target_platform || 'TOSS';
                    const platformBadge = log.target_user_id
                        ? platform === 'GOOGLE'
                            ? '<span class="env-badge prod">GOOGLE</span>'
                            : `<span class="env-badge dev">${platform}</span>`
                        : '-';

                    return `
                    <tr>
                        <td><span style="font-size:0.8rem; color:#888;">${time}</span></td>
                        <td>${log.admin_email}</td>
                        <td style="color:#00f2ff">${log.action_type}</td>
                        <td><code>${log.target_user_id || '-'}</code></td>
                        <td>${platformBadge}</td>
                        <td style="font-size:0.8rem; color:#aaa;">${details}</td>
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
