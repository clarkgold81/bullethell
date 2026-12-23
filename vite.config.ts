import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import pkg from './package.json';

import aitDevtools from "@apps-in-toss/devtools/unplugin";

export default defineConfig(({ mode }) => {
    // [Fix] .env ?뚯씪 濡쒕뱶
    const env = loadEnv(mode, process.cwd(), '');

    // build-debug.bat?먯꽌 ?ㅼ젙???섍꼍蹂???먮뒗 mode ?뺤씤
    const isDebug = env.VITE_DEBUG === 'true';
    const shouldDropConsole = (mode === 'production' || mode === 'toss') && !isDebug;

    // [Toss Cache Fix] ?뚮옯??媛먯? 諛?鍮뚮뱶 ?댁떆 ?앹꽦
    // .env.toss에 VITE_PLATFORM이 없어도 `--mode toss`면 토스 빌드로 본다
    const isTossBuild = mode === 'toss' || env.VITE_PLATFORM === 'TOSS';
    const buildHash = Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
    const buildTime = new Date().toISOString();

    const base = './';

    return {
        base: base,
        plugins: [aitDevtools.vite(), // [Admin Templates] admin ?대뜑瑜?dist??蹂듭궗
        // 관리자 페이지는 토스 패키지에 넣지 않는다
        ...(isTossBuild ? [] : [viteStaticCopy({ targets: [{ src: 'admin', dest: '' }] })]), // [Toss Cache Fix] Service Worker??Toss媛 ?꾨땺 ?뚮쭔 ?쒖꽦??
        VitePWA({
                      // 토스: 이미 설치된 Service Worker를 스스로 해제·캐시 삭제하는 sw.js만 만든다
                      selfDestroying: isTossBuild,
                      registerType: 'prompt', // [Modified] autoUpdate -> prompt
                      injectRegister: 'auto',
                      devOptions: {
                          enabled: mode === 'production'
                      },
                      workbox: {
                          globPatterns: ['**/*.{js,css,html,ico,png,svg,ogg,mp3,wav,json}'],
                          cleanupOutdatedCaches: true,
                          skipWaiting: false, // [Modified] true -> false (Wait for user confirmation)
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
                  })],
        build: {
            outDir: 'dist',
            emptyOutDir: true,
            rollupOptions: {
                input: {
                    main: './index.html',
                    ...(isTossBuild ? {} : { admin: './admin.html' })
                },
                output: {
                    manualChunks(id: string) {
                        if (id.includes('node_modules')) {
                            if (id.includes('pixi.js')) {
                                return 'vendor-pixi';
                            }
                            if (id.includes('gsap')) {
                                return 'vendor-gsap';
                            }
                            if (id.includes('supabase')) {
                                return 'vendor-db';
                            }
                            return 'vendor'; // 洹???紐⑤뱺 ?쇱씠釉뚮윭由?
                        }
                    }
                }
            },

            // ?붾쾭洹?鍮뚮뱶?먯꽌???뺤텞(Minify)???꾨㈃ ?붾쾭源낆씠 ???쎌뒿?덈떎.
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
            'import.meta.env.VITE_DEBUG': JSON.stringify(process.env.VITE_DEBUG || 'false'),
            'import.meta.env.VITE_BUILD_TIME': JSON.stringify(buildTime),
            'import.meta.env.VITE_BUILD_HASH': JSON.stringify(buildHash)
        },
        test: {
            globals: true,
            environment: 'jsdom',
            setupFiles: ['./tests/vitest.setup.js'],
            exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**'],
            include: ['**/*.{test,spec}.{js,ts}']
        },
        server: {
            host: true, // --host flag is redundant if this is set
            hmr: {
                overlay: false, // Disables error overlay
                timeout: 30000 // Increases HMR connection timeout
            }
        }
    };
});
