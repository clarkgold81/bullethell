---
trigger: always_on
---

## trigger: always_on

# 프로젝트 코드 스타일 가이드

> **중요**: 항상 `using-superpowers` 스킬을 먼저 호출하세요.
> **PixiJS**: PixiJS 관련 코드를 작성할 때는 [docs/llms.txt](file:///c:/project/flash-dodge/docs/llms.txt) 문서를 참조하십시오.

## 1. 폴더 구조 (Folder Structure)

프로젝트는 명확한 관심사 분리를 위해 다음 구조를 따릅니다.

### `js/` (Core Logic)

- **`core/`**: 게임 엔진, 메인 루프, 공통 기본 클래스 (예: `Game.js`, `EventEmitter.js`).
- **`services/`**: 외부 시스템 연동 및 전역 상태 관리 (Singleton 패턴). API 호출, Firebase/Supabase 로직은 여기에 위치.
- **`managers/`**: 게임 내 특정 도메인 관리 (예: `GameManager.js`, `SoundManager.js`). `Core`와 `Entities`를 조율.
- **`entities/`**: 게임 오브젝트 (예: `Player.js`, `Enemy.js`). 상태와 렌더링 로직을 포함할 수 있음.
- **`ui/`**: UI 관련 로직 및 컴포넌트.
- **`utils/`**: 순수 헬퍼 함수 모음 (의존성 없음).
- **`hooks/`**: (New) 로직 재사용을 위한 함수형 모듈. 상태 관리나 특정 행위를 캡슐화.
- **`config/`**: 게임 상수, 설정 파일.

## 2. 네이밍 컨벤션 (Naming Conventions)

### 파일 및 폴더

- **클래스 파일**: `PascalCase` (예: `GameManager.js`)
- **유틸리티/설정 파일**: `camelCase` (예: `gameConfig.js`)
- **폴더**: `camelCase` (예: `gameLogic`, `uiComponents`)

### 코드 내부

- **Class**: `PascalCase`
- **Instance/Variable/Function**: `camelCase`
- **Constant**: `UPPER_SNAKE_CASE` (예: `MAX_PLAYER_HEALTH`)
- **Private Field (Convention)**: `_camelCase` (언더스코어 접두사)

### Hooks vs Services

- **Hooks**: `use` 접두사 필수 (예: `useAnimation`, `useScore`).
- **Services**: `Service` 접미사 필수 (예: `AuthService`, `StorageService`).

## 3. Hooks vs Services 분리 기준

| 구분          | **Services (서비스)**                        | **Hooks (훅)**                                                 |
| :------------ | :------------------------------------------- | :------------------------------------------------------------- |
| **스코프**    | **Global (Singleton)**. 앱 전체에서 공유됨.  | **Local / Ephemeral**. 특정 컴포넌트나 호출 컨텍스트에 종속됨. |
| **상태**      | 전역 상태 유지 (예: 로그인 유저, 환경 설정). | 로컬 상태 관리 또는 상태 로직의 캡슐화.                        |
| **의존성**    | 주로 외부 API, DB, 브라우저 API 등.          | 다른 훅, UI 상태, 컴포넌트 생명주기 등.                        |
| **사용 예시** | `AuthService.login()`, `AdService.showAd()`  | `useCooldown()`, `useEntityMovement()`                         |
| **초기화**    | 앱 시작 시 초기화 (`Main.js` 등).            | 필요할 때 호출/생성.                                           |

### 작성 원칙

1. **API 호출은 Service**: 서버 통신, DB 접근은 반드시 Service 계층에서 처리.
2. **비즈니스 로직 재사용은 Hook**: 특정 게임 로직(예: 충돌 감지 로직, 움직임 패턴)을 여러 엔티티에서 쓸 때는 Hook으로 분리.
3. **Manager는 조율자**: Service 데이터를 가져와 Entity에 전달하거나, Game Loop를 제어하는 역할.
