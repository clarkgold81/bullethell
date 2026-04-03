import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
    appName: 'flash-dodge', // 앱인토스 콘솔에서 설정한 앱 이름
    brand: {
        displayName: '총알 피하기 NEXT',
        primaryColor: '#3182F6',
        icon: 'https://static.toss.im/appsintoss/10679/e1c3d1c5-6b7a-4ccc-a773-6ba6f4af2af4.png'
    },

    web: {
        host: 'localhost',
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
