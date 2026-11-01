export {};

declare global {
    interface Window {
        onNativeAdEvent: (type: string, adType: string) => void;
        AndroidAdMob: {
            loadRewarded: (id: string) => void;
            showRewarded: (id: string) => void;
            showBanner: (id: string) => void;
            hideBanner: () => void;
            openAdInspector: () => void;
        };
        addDebugLog: (msg: string) => void;
        // globally exposed game instance
        game?: any;
    }
}
