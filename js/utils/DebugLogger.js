/**
 * DebugLogger.js
 * 테스트 유저를 위한 디버그 로그 UI
 */

class DebugLogger {
    constructor() {
        this.logs = [];
        this.maxLogs = 100;
        this.container = null;
        this.isTestUser = false;
        this.isVisible = false;
    }

    /**
     * 테스트 유저 여부 설정
     */
    setTestUser(isTest) {
        this.isTestUser = isTest;
        if (isTest && !this.container) {
            this.createUI();
        } else if (!isTest && this.container) {
            this.destroy();
        }
    }

    /**
     * 디버그 UI 생성
     */
    createUI() {
        if (this.container) return;

        // 컨테이너 생성
        this.container = document.createElement('div');
        this.container.id = 'debug-logger';
        this.container.style.cssText = `
            position: fixed;
            bottom: 60px;
            right: 10px;
            left: 10px;
            max-width: min(90vw, 500px);
            margin-left: auto;
            max-height: 60vh;
            background: rgba(0, 0, 0, 0.95);
            border: 2px solid #00f2ff;
            border-radius: 8px;
            z-index: 999999;
            display: none;
            flex-direction: column;
            font-family: 'Consolas', 'Monaco', monospace;
            font-size: 10px;
            box-shadow: 0 4px 20px rgba(0, 242, 255, 0.3);
        `;

        // 헤더
        const header = document.createElement('div');
        header.style.cssText = `
            padding: 10px;
            background: linear-gradient(135deg, #00f2ff 0%, #0099cc 100%);
            color: #000;
            font-weight: bold;
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-radius: 6px 6px 0 0;
        `;
        header.innerHTML = `
            <span>🐛 Debug Log</span>
            <div>
                <button id="debug-copy-btn" style="
                    background: rgba(255,255,255,0.3);
                    border: none;
                    padding: 4px 8px;
                    border-radius: 4px;
                    cursor: pointer;
                    margin-right: 5px;
                    font-size: 11px;
                ">📋 Copy</button>
                <button id="debug-clear-btn" style="
                    background: rgba(255,255,255,0.3);
                    border: none;
                    padding: 4px 8px;
                    border-radius: 4px;
                    cursor: pointer;
                    margin-right: 5px;
                    font-size: 11px;
                ">🗑️ Clear</button>
                <button id="debug-close-btn" style="
                    background: rgba(255,255,255,0.3);
                    border: none;
                    padding: 4px 8px;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 11px;
                ">✕</button>
            </div>
        `;

        // 로그 영역
        this.logArea = document.createElement('div');
        this.logArea.id = 'debug-log-area';
        this.logArea.style.cssText = `
            flex: 1;
            overflow-y: auto;
            overflow-x: hidden;
            padding: 8px;
            color: #00ff00;
            max-height: 60vh;
            word-break: break-word;
            line-height: 1.4;
        `;

        this.container.appendChild(header);
        this.container.appendChild(this.logArea);
        document.body.appendChild(this.container);

        // 토글 버튼 생성
        this.toggleBtn = document.createElement('button');
        this.toggleBtn.id = 'debug-toggle-btn';
        this.toggleBtn.innerHTML = '🐛';
        this.toggleBtn.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            width: 50px;
            height: 50px;
            background: linear-gradient(135deg, #00f2ff 0%, #0099cc 100%);
            border: 2px solid #00f2ff;
            border-radius: 50%;
            cursor: pointer;
            z-index: 999998;
            font-size: 24px;
            box-shadow: 0 4px 15px rgba(0, 242, 255, 0.5);
            transition: transform 0.2s;
        `;
        this.toggleBtn.addEventListener('mouseenter', () => {
            this.toggleBtn.style.transform = 'scale(1.1)';
        });
        this.toggleBtn.addEventListener('mouseleave', () => {
            this.toggleBtn.style.transform = 'scale(1)';
        });
        document.body.appendChild(this.toggleBtn);

        // 이벤트 리스너
        this.toggleBtn.addEventListener('click', () => this.toggle());
        header.querySelector('#debug-close-btn').addEventListener('click', () => this.hide());
        header.querySelector('#debug-clear-btn').addEventListener('click', () => this.clear());
        header.querySelector('#debug-copy-btn').addEventListener('click', () => this.copyLogs());
    }

    /**
     * 로그 추가
     */
    log(message, type = 'info') {
        if (!this.isTestUser) return;

        const timestamp = new Date().toLocaleTimeString('ko-KR', { hour12: false });
        const logEntry = {
            timestamp,
            message: typeof message === 'object' ? JSON.stringify(message, null, 2) : message,
            type
        };

        this.logs.push(logEntry);
        if (this.logs.length > this.maxLogs) {
            this.logs.shift();
        }

        this.render();
    }

    /**
     * 로그 렌더링
     */
    render() {
        if (!this.logArea) return;

        const colors = {
            info: '#00ff00',
            warn: '#ffaa00',
            error: '#ff0000',
            success: '#00ffff'
        };

        this.logArea.innerHTML = this.logs
            .map(
                (log) => `
            <div style="margin-bottom: 6px; padding: 4px; background: rgba(255,255,255,0.05); border-radius: 3px;">
                <span style="color: #888; font-size: 9px;">[${log.timestamp}]</span>
                <span style="color: ${colors[log.type] || colors.info}; font-size: 10px;">${log.message}</span>
            </div>
        `
            )
            .join('');

        // 자동 스크롤
        this.logArea.scrollTop = this.logArea.scrollHeight;
    }

    /**
     * 로그 복사
     */
    async copyLogs() {
        const text = this.logs.map((log) => `[${log.timestamp}] ${log.message}`).join('\n');

        try {
            await navigator.clipboard.writeText(text);
            this.log('✅ Logs copied to clipboard!', 'success');
        } catch (err) {
            // Fallback for older browsers
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            this.log('✅ Logs copied to clipboard!', 'success');
        }
    }

    /**
     * 로그 클리어
     */
    clear() {
        this.logs = [];
        this.render();
    }

    /**
     * 토글
     */
    toggle() {
        if (this.isVisible) {
            this.hide();
        } else {
            this.show();
        }
    }

    /**
     * 표시
     */
    show() {
        if (this.container) {
            this.container.style.display = 'flex';
            this.isVisible = true;
        }
    }

    /**
     * 숨김
     */
    hide() {
        if (this.container) {
            this.container.style.display = 'none';
            this.isVisible = false;
        }
    }

    /**
     * 파괴
     */
    destroy() {
        if (this.container) {
            this.container.remove();
            this.container = null;
        }
        if (this.toggleBtn) {
            this.toggleBtn.remove();
            this.toggleBtn = null;
        }
        this.logs = [];
        this.isVisible = false;
    }
}

// 싱글톤 인스턴스
export const debugLogger = new DebugLogger();
export default debugLogger;
