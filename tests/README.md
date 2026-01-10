# 테스트 구조 가이드

## 📁 디렉토리 구조

```
tests/
├── unit/                    # 유닛 테스트 (개별 모듈/함수)
│   ├── core/               # 핵심 시스템
│   │   ├── event-emitter.test.js
│   │   └── error-boundary.test.js
│   ├── services/           # 서비스 레이어
│   │   ├── auth-manager.test.js      ⭐ 27개 테스트
│   │   └── onboarding.test.js
│   ├── managers/           # 게임/UI 매니저
│   │   ├── shield-manager.test.js
│   │   ├── game-flow-manager.test.js
│   │   ├── bullet-spawner.test.js
│   │   ├── ui-manager.test.js
│   │   └── game-over-popup.test.js
│   └── utils/              # 유틸리티 함수
│       ├── validation-utils.test.js
│       ├── storage-migration.test.js
│       └── object-pool.test.js
│
├── integration/            # 통합 테스트 (여러 모듈 연동)
│   └── supabase/
│       └── supabase-manager.test.js
│
├── e2e/                    # E2E 테스트 (전체 플로우)
│   ├── toss-platform.e2e.js        🚧 TODO
│   └── google-platform.e2e.js      🚧 TODO (향후)
│
└── helpers/                # 테스트 헬퍼/Mock
    ├── toss-mocks.js
    └── test-utils.js               🚧 TODO (공통 유틸)
```

---

## 🎯 테스트 파일 네이밍 규칙

### 유닛 테스트

- **형식**: `{module-name}.test.js`
- **예시**: `auth-manager.test.js`, `shield-manager.test.js`
- **위치**: `tests/unit/{category}/`

### 통합 테스트

- **형식**: `{feature-name}.test.js`
- **예시**: `supabase-manager.test.js`
- **위치**: `tests/integration/{category}/`

### E2E 테스트

- **형식**: `{platform-or-feature}.e2e.js`
- **예시**: `toss-platform.e2e.js`, `google-platform.e2e.js`
- **위치**: `tests/e2e/`

### 헬퍼/Mock

- **형식**: `{purpose}-{type}.js`
- **예시**: `toss-mocks.js`, `test-utils.js`
- **위치**: `tests/helpers/`

---

## 🚀 테스트 실행 방법

### 전체 테스트

```bash
npm test
```

### 카테고리별 테스트

```bash
# 유닛 테스트만
npm test tests/unit

# 통합 테스트만
npm test tests/integration

# E2E 테스트만
npm test tests/e2e

# 특정 카테고리
npm test tests/unit/services
npm test tests/unit/managers
```

### 특정 파일

```bash
# AuthManager 테스트
npm test tests/unit/services/auth-manager.test.js

# Toss E2E 테스트
npm test tests/e2e/toss-platform.e2e.js
```

### 패턴 매칭

```bash
# 이름에 'auth'가 포함된 모든 테스트
npm test -- -t "auth"

# 특정 describe 블록만
npm test -- -t "TOSS Platform"
```

---

## 📊 현재 테스트 현황

### ✅ 완료된 테스트

#### Unit Tests (12개 파일)

- **Core** (2개)
    - ✅ event-emitter.test.js
    - ✅ error-boundary.test.js

- **Services** (2개)
    - ✅ auth-manager.test.js (27 tests) ⭐
    - ✅ onboarding.test.js

- **Managers** (5개)
    - ✅ shield-manager.test.js
    - ✅ game-flow-manager.test.js
    - ✅ bullet-spawner.test.js
    - ✅ ui-manager.test.js
    - ✅ game-over-popup.test.js

- **Utils** (3개)
    - ✅ validation-utils.test.js
    - ✅ storage-migration.test.js
    - ✅ object-pool.test.js

#### Integration Tests (1개 파일)

- ✅ supabase-manager.test.js

#### E2E Tests (1개 파일)

- 🚧 toss-platform.e2e.js (스켈레톤만, TODO)

#### Helpers (1개 파일)

- ✅ toss-mocks.js

**총계: 15개 파일**

---

## 🎯 향후 추가 예정

### E2E Tests

- [ ] `google-platform.e2e.js` - Google 플랫폼 전체 플로우
- [ ] `game-flow.e2e.js` - 게임 시작 → 플레이 → 종료
- [ ] `ads-integration.e2e.js` - 광고 통합 테스트

### Integration Tests

- [ ] `firebase-analytics.test.js` - Firebase 분석 연동
- [ ] `platform-detection.test.js` - 플랫폼 감지 로직

### Helpers

- [ ] `test-utils.js` - 공통 테스트 유틸리티
- [ ] `firebase-mocks.js` - Firebase Mock
- [ ] `supabase-mocks.js` - Supabase Mock

---

## 📝 테스트 작성 가이드

### 1. 파일 위치 결정

```
단일 모듈/함수 테스트 → tests/unit/
여러 모듈 연동 테스트 → tests/integration/
전체 플로우 테스트 → tests/e2e/
```

### 2. 파일 생성

```bash
# 예: PlayerManager 유닛 테스트
touch tests/unit/managers/player-manager.test.js
```

### 3. 기본 템플릿

```javascript
// @ts-nocheck - 테스트 파일
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ModuleName } from '../../../js/path/to/module.js';

describe('ModuleName', () => {
    beforeEach(() => {
        // 테스트 전 초기화
    });

    describe('기능 그룹 1', () => {
        it('정상 동작 시나리오', () => {
            // Arrange
            // Act
            // Assert
        });

        it('에러 처리 시나리오', () => {
            // ...
        });
    });
});
```

### 4. Import 경로 주의

```javascript
// ❌ 잘못된 경로 (기존 위치 기준)
import { AuthManager } from './AuthManager.js';

// ✅ 올바른 경로 (tests/ 기준)
import { AuthManager } from '../../../js/services/AuthManager.js';
```

---

## 🔧 Vitest 설정

### vitest.config.ts

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        globals: true,
        environment: 'jsdom',
        include: ['tests/**/*.test.js', 'tests/**/*.e2e.js'],
        exclude: [
            'node_modules/**',
            'js/**/*.test.js' // 기존 위치 제외
        ],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'json', 'html'],
            include: ['js/**/*.js'],
            exclude: ['js/**/*.test.js', 'node_modules/**']
        }
    }
});
```

---

## 📈 테스트 커버리지 목표

### 현재 상태

- Unit Tests: ~70% 커버리지
- Integration Tests: ~40% 커버리지
- E2E Tests: 0% (스켈레톤만)

### 목표 (Q1 2026)

- Unit Tests: 85%+
- Integration Tests: 70%+
- E2E Tests: 주요 플로우 100%

---

## 🚨 중요 사항

### 기존 테스트 파일 처리

- ✅ `tests/` 디렉토리로 복사 완료
- ⚠️ 기존 `js/` 내 테스트 파일은 **아직 삭제하지 않음**
- 📝 새 구조 검증 후 기존 파일 삭제 예정

### 마이그레이션 체크리스트

- [x] 디렉토리 구조 생성
- [x] 테스트 파일 복사
- [x] 네이밍 규칙 적용
- [ ] Import 경로 수정
- [ ] 모든 테스트 실행 확인
- [ ] 기존 파일 삭제
- [ ] CI/CD 설정 업데이트

---

## 📚 참고 자료

- [Vitest 공식 문서](https://vitest.dev/)
- [테스트 작성 Best Practices](https://kentcdodds.com/blog/common-mistakes-with-react-testing-library)
- [TDD 전략 문서](.gemini/tdd-strategy-authmanager.md)
- [Toss 플랫폼 TDD](.gemini/tdd-strategy-toss-platform.md)
