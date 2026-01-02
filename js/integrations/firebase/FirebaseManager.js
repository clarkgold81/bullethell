import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getAnalytics } from 'firebase/analytics';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

/**
 * Firebase 매니저
 * 인증(Auth) 및 분석(Analytics) 서비스를 관리합니다.
 */
class FirebaseManager {
    static instance = null;

    constructor() {
        if (FirebaseManager.instance) return FirebaseManager.instance;
        FirebaseManager.instance = this;

        this.app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
        this.auth = getAuth(this.app);
        this.analytics = typeof window !== 'undefined' ? getAnalytics(this.app) : null;
        this.appCheck = null;

        // App Check 초기화
        const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
        if (siteKey && typeof window !== 'undefined') {
            try {
                this.appCheck = initializeAppCheck(this.app, {
                    provider: new ReCaptchaEnterpriseProvider(siteKey),
                    isTokenAutoRefreshEnabled: true
                });
            } catch (e) {
                console.warn('[Firebase] App Check 실패:', e);
            }
        }
    }
}

export const firebaseManager = new FirebaseManager();
export default FirebaseManager;
