import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json';

export default defineConfig(({ mode }) => {
    // [Fix] .env 파일 로드
    const env = loadEnv(mode, process.cwd(), '');

    // build-debug.bat에서 설정할 환경변수 또는 mode 확인
    const isDebug = env.VITE_DEBUG === 'true';
    const shouldDropConsole = mode === 'production' && !isDebug;

    // [New] TOSS 빌드 인지 여부
    const isToss = env.VITE_PLATFORM === 'TOSS';
    const base = './';

    console.log(`[ViteConfig] Mode: ${mode}, Platform: ${env.VITE_PLATFORM}, isToss: ${isToss}`);

    const plugins = [];

    // TOSS 빌드에서는 PWA 플러그인 제외 (인앱의 ait:// 프로토콜과 충돌 가능성)
    if (!isToss) {
        plugins.push(
            VitePWA({
                registerType: 'autoUpdate',
                injectRegister: 'auto',
                devOptions: {
                    enabled: mode === 'production'
                },
                workbox: {
                    globPatterns: ['**/*.{js,css,html,ico,png,svg,ogg,mp3,wav,json}'],
                    cleanupOutdatedCaches: true,
                    skipWaiting: true,
                    clientsClaim: true,
                    sourcemap: true
                },
                includeAssets: ['icon512.png'],
                manifest: {
                    name: 'Bullet Hell: Neon Reflex',
                    short_name: 'Neon Reflex',
                    description:
                        'Test your reflexes! Dodge the endless storm of bullets and survive the chaos!',
                    theme_color: '#00f2ff',
                    background_color: '#000000',
                    display: 'standalone',
                    start_url: './index.html',
                    icons: [
                        {
                            src: 'icon512.png',
                            sizes: '512x512',
                            type: 'image/png'
                        }
                    ]
                }
            })
        );
    } else {
        // [Fix] TOSS 빌드 시 가상 모듈 에러 방지를 위한 Mock 플러그인
        plugins.push({
            name: 'mock-pwa',
            resolveId(id: string) {
                if (id === 'virtual:pwa-register') return id;
            },
            load(id: string) {
                if (id === 'virtual:pwa-register') return 'export const registerSW = () => {}';
            }
        });
    }

    return {
        base: base,
        plugins: plugins,
        build: {
            target: 'es2015', // [Fix] 구형 안드로이드 WebView 호환성 확보
            outDir: 'dist',
            emptyOutDir: false, // [Fix] granite 빌드 시 내부 충돌 방지
            rollupOptions: {
                input: {
                    main: './index.html',
                    admin: './admin.html'
                }
            },

            // 디버그 빌드에서는 압축(Minify)을 끄면 디버깅이 더 쉽습니다.
            minify: isDebug ? false : 'terser',
            terserOptions: shouldDropConsole
                ? {
                      compress: {
                          drop_console: true,
                          drop_debugger: true
                      }
                  }
                : undefined
        },
        esbuild: {
            drop: shouldDropConsole ? ['console', 'debugger'] : []
        },
        define: {
            'import.meta.env.VITE_DEBUG': JSON.stringify(process.env.VITE_DEBUG || 'false')
        },
        test: {
            globals: true,
            environment: 'jsdom',
            setupFiles: ['./tests/vitest.setup.js'],
            exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**'],
            include: ['**/*.{test,spec}.{js,ts}']
        }
    };
});
