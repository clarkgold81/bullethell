import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
    test: {
        globals: true,
        environment: 'jsdom',

        // 테스트 파일 위치 - tests/ 디렉토리만
        include: ['tests/**/*.test.js', 'tests/**/*.e2e.js'],

        // 제외할 파일 - 기존 위치 모두 제외
        exclude: [
            'node_modules/**',
            'js/**', // js 내 모든 파일 제외
            'e2e/**', // 기존 e2e 제외
            'test/**', // 기존 test 제외
            'dist/**',
            'build/**'
        ],

        // 테스트 설정
        setupFiles: ['./tests/vitest.setup.js'],

        // 커버리지 설정
        coverage: {
            provider: 'v8',
            reporter: ['text', 'json', 'html', 'lcov'],
            reportsDirectory: './coverage',
            include: ['js/**/*.js'],
            exclude: [
                'js/**/*.test.js',
                'node_modules/**',
                'tests/**',
                '**/*.config.js',
                '**/main.js'
            ],
            // 커버리지 임계값
            thresholds: {
                lines: 70,
                functions: 70,
                branches: 65,
                statements: 70
            }
        },

        // 테스트 타임아웃
        testTimeout: 10000,
        hookTimeout: 10000
    },

    resolve: {
        alias: {
            '@': path.resolve(__dirname, './js'),
            '@tests': path.resolve(__dirname, './tests'),
            'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm': '@supabase/supabase-js'
        }
    }
});
