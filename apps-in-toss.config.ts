import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
    // 앱인토스 콘솔에서 설정한 앱 이름
    appName: 'flash-dodge',

    brand: {
        primaryColor: '#3182F6'
    },

    permissions: [],
    webBundleDir: 'dist',

    webView: {
        overScrollMode: 'never'
    }
});
