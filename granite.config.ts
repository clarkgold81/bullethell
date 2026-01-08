import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
    appName: 'flash-dodge', // 앱인토스 콘솔에서 설정한 앱 이름
    brand: {
        displayName: '총알 피하기 NEXT',
        primaryColor: '#3182F6',
        icon: 'icon512.png'
    },
    bridgeColorMode: 'basic',

    web: {
        host: '192.168.0.3',
        port: 5173,
        commands: {
            dev: 'vite --host',
            build: 'vite build'
        }
    },
    permissions: [],
    outdir: 'dist',
    webViewProps: {
        type: 'game',
        overScrollMode: 'never'
    }
});
