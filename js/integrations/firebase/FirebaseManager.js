import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getAnalytics } from 'firebase/analytics';
import { Logger } from '../../utils/Logger.js';
import BaseSingleton from '../../core/BaseSingleton.js';

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

/**
 * FirebaseManager.js
 * Firebase 매니저
 *
 * BaseSingleton을 상속받아 싱글톤으로 관리되며,
 * 인증(Auth) 및 분석(Analytics) 서비스를 제공합니다.
 */
export class FirebaseManager extends BaseSingleton {
    constructor() {
        super();
        if (this.initialized) return FirebaseManager.instance;

        this.logger = new Logger('FirebaseManager');

        try {
            this.app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
            this.auth = getAuth(this.app);
            this.analytics = typeof window !== 'undefined' ? getAnalytics(this.app) : null;

            this.initialized = true;
            this.logger.log('Firebase Initialized');
        } catch (e) {
            this.logger.error('Firebase Initialization Failed:', e);
        }
    }
}

export const firebaseManager = new FirebaseManager();
export default FirebaseManager;
