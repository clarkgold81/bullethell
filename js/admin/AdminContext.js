/**
 * AdminContext.js
 * Admin 시스템의 상태 및 구조를 XML 형식으로 정의합니다.
 */
import XMLContextBuilder from '../utils/XMLContextBuilder.js';

export class AdminContext {
    static getSystemContext() {
        const builder = new XMLContextBuilder('AdminSystem');

        builder.addSection('StateStructure', {
            Client: 'Supabase Client Instance',
            CurrentUser: 'auth.user object',
            CurrentTab: 'dashboard | users | logs | access | errors | audit',
            GlobalPlatform: 'all | TOSS | GOOGLE | web',
            Pagination: {
                users: 'page, limit, total',
                logs: 'page, limit',
                access: 'page, limit',
                errors: 'page, limit',
                audit: 'page, limit'
            }
        });

        builder.addSection('ManagerRegistry', [
            'DashboardManager: 통계 및 차트',
            'UserManager: 유저 정보 및 자산 관리',
            'LogManager: 게임 및 시스템 로그',
            'AccessManager: 접속 기록',
            'AuditManager: 관리자 활동 감사',
            'Sidebar: 네비게이션'
        ]);

        return builder.build();
    }
}

export default AdminContext;
