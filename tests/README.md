# 🧪 Project Test Suite (Refactored)

이 문서는 프로젝트의 새로운 테스트 구조, 작명 규칙, 실행 방법 및 관리 가이드를 설명합니다.

## 🏗️ 디렉토리 구조

```
tests/
 unit/               # 개별 클래스, 함수 등의 최소 단위 테스트 (Logic)
    core/           # EventEmitter, ErrorBoundary 등 핵심 유틸
    managers/       # GameFlow, UI, Sound, Shield 등 관리 계열 클래스
    services/       # Auth, Analytics, Onboarding 등 핵심 서비스 로직
    utils/          # 헬퍼 함수, 데이터 검증기, 마이그레이션 도구
 integration/        # 외부 서비스 연동 및 모듈 간 결합 테스트
    supabase/       # SupabaseManager 연동 및 DB 액션 검증
 helpers/            # 테스트용 공통 Mock 및 유틸리티
    toss-mocks.js   # Toss 환경 시뮬레이션
    supabase-mocks.js # Supabase 클라이언트 모의 객체
 vitest.setup.js     # Vitest 글로벌 설정 (Mocks, Env)
```

## 작명 규칙

- **Unit Test**: module-name.test.js (예: auth-manager.test.js)
- **Integration Test**: service-name.test.js (예: supabase-manager.test.js)

## 실행 명령어

- **전체 테스트 실행**:
  npm test 또는
  npx vitest run tests
- **단일 파일 실행**:
  npx vitest tests/unit/services/auth-manager.test.js
- **변경 사항 감시 (Watch)**:
  npx vitest tests

## 가로 질러 가는 경로 (Path Aliases)

vitest.config.js에 설정된 별칭을 사용하여 경로 관리를 단순화했습니다.

- @/ -> js/ (소스 코드 루트)
- @tests/ -> tests/ (테스트 폴더 루트)

## 주요 테스트 픽스쳐 및 모의 객체 (Helpers)

- tests/vitest.setup.js: LocalStorage, AudioContext, Canvas 등 브라우저 API 글로벌 모킹
- @tests/helpers/supabase-mocks.js: Supabase 인증 및 DB 응답 모킹
- @tests/helpers/toss-mocks.js: Toss 앱 브릿지 및 환경 모킹

## 현재 상태 안내

- 모든 유닛 테스트 및 통합 테스트 성공 (93/93)
- SoundManager 연동 클래스 테스트 시 반드시 vitest.setup.js 또는 개별 파일에서 vi.mock('@/services/SoundManager.js')를 수행해야 함.
