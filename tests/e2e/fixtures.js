/**
 * E2E 공용 도구: 메모리 안의 가짜 Supabase와 캔버스(Pixi) 버튼 조작.
 * 모든 외부 요청을 가로채므로 운영 DB는 읽지도 쓰지도 않는다.
 */
import { test as base, expect } from '@playwright/test';

export { expect };

const SUPABASE_HOST = 'supabase.e2e.invalid';
export const USER_ID = '11111111-2222-3333-4444-555555555555';

const CORS = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,HEAD,POST,PATCH,OPTIONS',
    'access-control-expose-headers': 'content-range'
};

function createBackend() {
    const players = (prefix, top) =>
        Array.from({ length: 25 }, (_, i) => ({
            user_id: `${prefix}-${i}`,
            score: top - i * 100,
            user_profiles: { player_name: `${prefix}${i + 1}`, country: 'KR' }
        }));

    return {
        /** null이면 처음 접속한 유저 */
        profile: {
            id: USER_ID,
            player_name: '테스터',
            name_change_count: 1,
            country: 'KR',
            platform: 'WEB',
            device_id: 'e2e-device'
        },
        myScore: 500,
        daily: players('일간', 9000),
        all: players('전체', 50000),
        reward: { canClaim: false },
        /** true면 순위 조회가 실패한다 */
        failLeaderboard: false,
        /** 받은 요청 기록 */
        requests: [],
        rpcCalls(name) {
            return this.requests.filter((r) => r.path === `/rest/v1/rpc/${name}`);
        }
    };
}

function session() {
    const now = Math.floor(Date.now() / 1000);
    const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const user = { id: USER_ID, aud: 'authenticated', role: 'authenticated', is_anonymous: true };
    return {
        access_token: `${part({ alg: 'HS256' })}.${part({ sub: USER_ID, exp: now + 3600 })}.sig`,
        refresh_token: 'e2e-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: now + 3600,
        user
    };
}

async function handleSupabase(route, backend) {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });

    const url = new URL(request.url());
    const path = url.pathname;
    let body = null;
    try {
        body = request.postDataJSON();
    } catch {
        body = null;
    }
    backend.requests.push({ method, path, query: url.search, body });

    const json = (data, status = 200, headers = {}) =>
        route.fulfill({
            status,
            headers: { ...CORS, ...headers },
            contentType: 'application/json',
            body: JSON.stringify(data)
        });

    if (path.startsWith('/auth/v1/signup') || path.startsWith('/auth/v1/token')) {
        return json(session());
    }
    if (path.startsWith('/auth/v1/user')) return json(session().user);

    if (path.startsWith('/rest/v1/rpc/')) {
        const name = path.split('/').pop();
        if (name === 'submit_score') return json({ isNewRecord: true, rank: 3 });
        if (name === 'get_daily_rank_reward_status') return json(backend.reward);
        if (name === 'claim_daily_rank_reward') {
            const coins = backend.reward.coins;
            backend.reward = { canClaim: false };
            return json({ claimed: true, coins });
        }
        return json(null);
    }

    const table = path.split('/').pop();
    // head: true 조회는 개수만 돌려준다 (순위 계산·이름 중복 검사)
    if (method === 'HEAD') {
        const count = table === 'profiles' ? 0 : 4;
        return route.fulfill({ status: 200, headers: { ...CORS, 'content-range': `*/${count}` } });
    }

    const single = (request.headers()['accept'] || '').includes('pgrst.object');
    const rows = (list) => json(single ? (list[0] ?? null) : list);

    if (table === 'user_profiles') {
        if (method === 'POST') {
            backend.profile = { name_change_count: 0, player_name: null, ...body[0] };
            return rows([backend.profile]);
        }
        if (method === 'PATCH') {
            Object.assign(backend.profile, body);
            return rows([backend.profile]);
        }
        if (url.searchParams.get('device_id')) return rows([]);
        if (!backend.profile) return rows([]);
        return rows([
            {
                ...backend.profile,
                user_stats: { score: backend.myScore, high_score: backend.myScore, play_count: 3 },
                user_assets: { daily_current_day: 1 }
            }
        ]);
    }

    if (table === 'user_stats' || table === 'daily_scores') {
        if (method !== 'GET') return json([]);
        if (backend.failLeaderboard) return json({ message: 'e2e failure' }, 500);
        if (url.searchParams.get('user_id')) return rows([{ score: backend.myScore }]);
        const list = table === 'daily_scores' ? backend.daily : backend.all;
        const limit = Number(url.searchParams.get('limit') || list.length);
        const offset = Number(url.searchParams.get('offset') || 0);
        return json(list.slice(offset, offset + limit));
    }

    return json(method === 'GET' ? [] : {}, method === 'POST' ? 201 : 200);
}

export const test = base.extend({
    backend: async ({}, use) => {
        await use(createBackend());
    },

    game: async ({ page, context, backend, baseURL }, use) => {
        const errors = [];
        const blocked = [];
        const appOrigin = new URL(baseURL).origin;

        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await context.route('**/*', (route) => {
            const url = new URL(route.request().url());
            if (url.hostname === SUPABASE_HOST) return handleSupabase(route, backend);
            if (url.origin === appOrigin || url.protocol === 'data:') return route.continue();
            blocked.push(url.host);
            return route.abort();
        });
        page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
        page.on('console', (m) => {
            if (m.type() === 'error') errors.push(`console: ${m.text()}`);
        });

        await use(new GameDriver(page, errors));

        // 어떤 시나리오에서도 삭제 요청은 나가면 안 된다.
        const destructive = backend.requests.filter(
            (r) => r.method === 'DELETE' || r.path.includes('delete')
        );
        expect(destructive, '삭제 요청').toEqual([]);
    }
});

export class GameDriver {
    constructor(page, errors) {
        this.page = page;
        this.errors = errors;
    }

    /** 저장값을 심고 접속한다. 값은 첫 접속에만 쓰고 새로고침 때는 덮어쓰지 않는다. */
    async open({ path = '/', storage = {} } = {}) {
        await this.page.addInitScript((entries) => {
            if (sessionStorage.getItem('e2e-seeded')) return;
            sessionStorage.setItem('e2e-seeded', '1');
            for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
        }, storage);
        await this.page.goto(path);
    }

    /** 접속해서 로비가 눌릴 때까지 기다린다. */
    async openLobby(options) {
        await this.open(options);
        await this.waitForLobby();
    }

    async waitForLobby() {
        await this.page.waitForFunction(
            () => {
                const g = window.game;
                return (
                    g?.screens?.start?.pixiScreen?.container?.visible &&
                    document.getElementById('loading-screen').classList.contains('hidden')
                );
            },
            null,
            { timeout: 30_000 }
        );
        // 진입 애니메이션이 끝나고 버튼 위치가 고정될 때까지
        await this.page.waitForTimeout(1200);
    }

    /**
     * 캔버스에 보이는 Pixi 객체를 실제 마우스로 누른다.
     * @param {string} locate - window.game을 g로 받아 객체를 돌려주는 식
     */
    async tap(locate) {
        const point = await this.page.evaluate((expr) => {
            const g = window.game;
            const target = new Function('g', `return ${expr}`)(g);
            if (!target) throw new Error(`대상이 없음: ${expr}`);
            for (let o = target; o; o = o.parent) {
                if (!o.visible || o.alpha === 0) throw new Error(`화면에 안 보임: ${expr}`);
            }
            // 원형 hitArea를 쓰는 객체는 자식 그림의 중심이 아니라 원점이 눌리는 곳이다.
            const bounds = target.hitArea
                ? { ...target.getGlobalPosition(), width: 0, height: 0 }
                : target.getBounds();
            const canvas = g.pixiApp.canvas.getBoundingClientRect();
            const screen = g.pixiApp.screen;
            return {
                x: canvas.left + ((bounds.x + bounds.width / 2) * canvas.width) / screen.width,
                y: canvas.top + ((bounds.y + bounds.height / 2) * canvas.height) / screen.height
            };
        }, locate);
        await this.page.mouse.click(point.x, point.y);
        // 게임은 캔버스 탭 직후 450ms 동안 따라오는 클릭을 버린다(눌림 통과 방지).
        // 사람처럼 그보다 뒤에 다음 조작을 한다.
        await this.page.waitForTimeout(600);
    }

    /** 화면에 보이는 글자로 캔버스 버튼을 찾아 누른다. */
    async tapText(text) {
        await this.tap(`(() => {
            const find = (node) => {
                if (!node.visible) return null;
                if (node.text === ${JSON.stringify(text)}) return node;
                for (const child of node.children || []) {
                    const hit = find(child);
                    if (hit) return hit;
                }
                return null;
            };
            return find(g.pixiApp.stage);
        })()`);
    }

    state() {
        return this.page.evaluate(() => ({
            state: window.game.stateManager.currentStateName ?? window.game.state,
            energy: window.game.energyService.getStatus().energy,
            shield: Boolean(window.game.isShieldEquipped),
            coins: JSON.parse(localStorage.getItem('flash_dodge_daily_missions') || '{}').coins,
            coreSkin: JSON.parse(localStorage.getItem('flash_dodge_core_skins') || '{}').equipped
        }));
    }

    storage(key) {
        return this.page.evaluate((k) => localStorage.getItem(k), key);
    }

    /** 콘솔·페이지 오류가 없었는지 확인 */
    expectNoErrors(allowed = []) {
        const unexpected = this.errors.filter(
            (e) =>
                // 외부 글꼴 등 일부러 막은 요청
                !e.includes('net::ERR_FAILED') && !allowed.some((a) => a.test(e))
        );
        expect(unexpected, '콘솔 오류').toEqual([]);
    }
}

export const LOBBY = {
    settings: 'g.screens.start.pixiScreen.settingsBtn',
    leaderboard: 'g.screens.start.pixiScreen.leaderboardBtn.container',
    mission: 'g.screens.start.pixiScreen.missionTrigger',
    shield: 'g.screens.start.pixiScreen.shieldBtn',
    shop: 'g.screens.start.pixiScreen.shopBtn.container'
};
