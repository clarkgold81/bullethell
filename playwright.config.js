import { defineConfig } from '@playwright/test';

const PORT = 5299;

export default defineConfig({
    testDir: './tests/e2e',
    // 캔버스 게임이라 여러 창을 동시에 띄우면 프레임이 밀려 결과가 흔들린다.
    workers: 1,
    timeout: 90_000,
    expect: { timeout: 15_000 },
    reporter: [['list']],
    use: {
        baseURL: `http://localhost:${PORT}`,
        // 설치된 Chrome을 쓴다 (브라우저를 따로 내려받지 않음)
        channel: 'chrome',
        viewport: { width: 450, height: 800 },
        locale: 'ko-KR',
        serviceWorkers: 'block',
        screenshot: 'only-on-failure'
    },
    webServer: {
        command: `npx vite --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: false,
        // 실제 Supabase 주소를 덮어쓴다. 요청 가로채기가 빠져도 운영 DB에는 닿지 않는다.
        env: {
            VITE_SUPABASE_URL: 'https://supabase.e2e.invalid',
            VITE_SUPABASE_ANON_KEY: 'e2e-fake-anon-key',
            VITE_PLATFORM: 'WEB'
        }
    }
});
