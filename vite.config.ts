import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json';

export default defineConfig(({ mode }) => {
    // build-debug.bat에서 설정할 환경변수 또는 mode 확인
    const isDebug = process.env.VITE_DEBUG === 'true';
    const shouldDropConsole = mode === 'production' && !isDebug;

    // [New] 버전별 경로 설정을 위한 메타데이터
    const versionPath = `v${pkg.version}`;
    const base = './'; // [Fix] 절대 경로 대신 상대 경로를 사용하여 폴더 구조 이슈 해결

    return {
        base: base,
        plugins: [
            VitePWA({
                registerType: 'autoUpdate',
                injectRegister: 'auto',
                devOptions: {
                    enabled: true // 개발 환경에서도 서비스 워커 테스트 가능
                },
                workbox: {
                    globPatterns: ['**/*.{js,css,html,ico,png,svg,ogg}'], // 캐싱할 파일 유형
                    cleanupOutdatedCaches: true, // 이전 버전 캐시 자동 정리
                    skipWaiting: true, // [New] 대기 중인 서비스 워커를 즉시 활성화
                    clientsClaim: true, // [New] 활성화 즉시 모든 클라이언트 제어
                    sourcemap: true
                },
                includeAssets: ['icon512.png'], // 추가로 포함할 정적 에셋
                manifest: {
                    name: 'Flash Dodge',
                    short_name: 'Flash Dodge',
                    description: 'Dodge the bullets!',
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
        ],
        build: {
            outDir: 'dist',
            emptyOutDir: false,

            // 디버그 빌드에서는 압축(Minify)을 끄면 디버깅이 더 쉽습니다.
            minify: isDebug ? false : 'terser',
            terserOptions: shouldDropConsole ? {
                compress: {
                    drop_console: true,
                    drop_debugger: true,
                },
            } : undefined,
        },
        esbuild: {
            drop: shouldDropConsole ? ['console', 'debugger'] : [],
        },
        define: {
            'import.meta.env.VITE_DEBUG': JSON.stringify(process.env.VITE_DEBUG || 'false'),
        },
    };
});
