import { LoggerFactory } from '../../utils/LoggerFactory.js';
import { SupabaseAuthStrategy } from './SupabaseAuthStrategy.js';
import { TossAuthStrategy } from './TossAuthStrategy.js';
import CONFIG from '../../config/Config.js';

/**
 * AuthFactory
 * 실행 환경(Platform)에 맞는 인증 전략을 생성하여 반환합니다.
 */
export class AuthFactory {
    static create() {
        // Auth 관련 로거 생성
        const logger = LoggerFactory.create('AuthStrategy');

        const platform = CONFIG.PLATFORM;

        if (platform === 'TOSS') {
            return new TossAuthStrategy(logger);
        } else {
            // GOOGLE, WEB 등 나머지는 Supabase (Google/Anonymous) 전략 사용
            return new SupabaseAuthStrategy(logger);
        }
    }
}
