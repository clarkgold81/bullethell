# 테스트 가이드

이 프로젝트의 테스트는 Vitest와 jsdom 환경에서 실행됩니다.

## 구조

```text
tests/
├─ unit/                    # 개별 클래스와 서비스의 단위 테스트
│  ├─ core/
│  ├─ managers/
│  ├─ services/
│  ├─ ui/
│  ├─ admin/
│  └─ utils/
├─ integration/supabase/    # Supabase 경계 및 응답 처리 테스트
├─ helpers/                 # Supabase/Toss mock
└─ vitest.setup.js          # 브라우저 API와 전역 mock
```

## 명령

```powershell
# 전체 테스트
npm test

# 단위 테스트만
npm run test:unit

# Supabase 통합 테스트만
npm run test:integration

# 파일 변경 감시
npm run test:watch

# 특정 파일
npx vitest run tests/unit/core/Game.test.js
```

## 경로 별칭

- `@/` → `js/`
- `@tests/` → `tests/`

## 작업별 권장 검증

- 게임 로직: 관련 `tests/unit/core/`, `tests/unit/managers/` 테스트
- 인증/데이터: `tests/unit/services/`, `tests/unit/integrations/supabase/` 테스트
- UI/팝업: `tests/unit/ui/` 테스트
- 관리자 화면: `tests/unit/admin/` 테스트
- 배포 전: `npm run typecheck`, `npm test`, 해당 플랫폼 빌드

현재 테스트 전체 통과 여부는 코드 변경과 별도로 실행 결과를 기준으로 판단합니다. 이 문서에는 고정된 통과 개수를 기록하지 않습니다.
