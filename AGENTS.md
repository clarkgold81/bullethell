# Flash Dodge 작업 가이드

## 프로젝트 개요

- JavaScript ES Modules 기반의 Vite 게임
- PixiJS 렌더링과 Canvas 2D를 함께 사용
- Supabase 인증/데이터 저장
- Google Web과 Toss Mini-App을 플랫폼별로 지원
- 테스트는 Vitest, 타입 검사는 TypeScript `tsc --noEmit`

## 주요 구조

- `js/core/`: 게임 초기화, 루프, 상태 전환, 서비스 레지스트리
- `js/managers/`: 게임 플레이와 UI 관리 매니저
- `js/entities/`: 플레이어와 게임 엔티티
- `js/services/`: 인증, 광고, 분석, 에너지 등 외부 서비스
- `js/integrations/`: Supabase와 Toss 연동
- `js/ui/`: 화면과 팝업
- `js/config/`: 환경값을 포함한 정적 설정
- `tests/unit/`: 단위 테스트
- `tests/integration/`: 외부 연동 경계 테스트
- `supabase/migrations/`: 데이터베이스 변경 이력

## 작업 시 우선 확인할 파일

1. 기능 소유 모듈과 관련 테스트
2. `js/config/Config.js` 및 `vite.config.ts`의 플랫폼/환경 처리
3. `package.json`의 검증 명령
4. Supabase 관련 기능이면 `js/integrations/supabase/`와 `supabase/migrations/`

## 명령

```powershell
npm run dev
npm run dev:google
npm test
npm run test:unit
npm run test:integration
npm run test:watch
npm run typecheck
npm run check
npm run build:google
npm run build:toss
```

Toss 배포는 환경 파일의 API 키를 직접 출력하지 않는 `toss.bat`를 사용합니다.

## 환경변수 규칙

- `.env.toss`, `.env.google`, `.env`는 비밀값이 포함될 수 있으므로 절대 커밋하거나 AI 대화에 원문으로 붙여 넣지 않습니다.
- 키 이름과 필요한 mode만 확인하고 실제 값은 로컬 환경 또는 CI Secret에서 읽습니다.
- 새 환경변수는 `.env.example`에 이름만 추가합니다.
- `VITE_` 접두사가 붙은 값은 클라이언트 번들에 포함될 수 있으므로 비밀값을 넣지 않습니다.

## 변경 및 검증 규칙

- 요청 범위 밖의 구조 개편은 하지 않습니다.
- 게임 로직 변경은 관련 단위 테스트를 먼저 실행하고, 완료 전에 `npm run check` 또는 해당 범위의 동등한 검증을 실행합니다.
- 인증, 광고, Supabase, Toss 변경은 기존 mock/integration 테스트를 함께 확인합니다.
- 배포 산출물(`dist/`, `*.ait`)과 의존성 폴더는 직접 수정하지 않습니다.
