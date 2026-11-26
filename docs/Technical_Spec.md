# 기술 명세서 (Technical Specification)

**버전**: 2.0.0
**작성일**: 2026-01-04
**상태**: 최신 (Android Native 제거 반영됨)

---

## 1. 아키텍처 개요 (Architecture Overview)

'Flash Dodge'는 단일 코드베이스(HTML5/Canvas)로 여러 플랫폼(Web, Toss AIT)을 지원하는 **하이브리드 웹 애플리케이션**입니다.  
복잡한 외부 의존성을 제거하고, 순수 웹 표준 기술을 사용하여 이식성과 유지보수성을 극대화했습니다.

### 1.1 기술 스택

-   **언어**: TypeScript (ES2020+), JavaScript
-   **엔진**: Custom HTML5 Canvas Engine (No external game library)
-   **빌드 도구**: Vite (Bundler)
-   **프레임워크**:
    -   **Core**: Vanilla JS
    -   **Toss**: `@apps-in-toss/web-framework` (Granite)
-   **백엔드**: Firebase (Hosting, Supabase, Auth, Functions)

---

## 2. 모듈 구조 (Module Structure)

프로젝트는 기능별로 명확하게 분리된 모듈 시스템을 따릅니다.

### `/js/core` (핵심 로직)

-   **`Game.js`**: 게임 루프(`requestAnimationFrame`), 상태 관리(Start, Playing, GameOver), 델타 타임(dt) 계산을 담당하는 진입점.
-   **`Config.js`**:
    -   **환경 감지**: `Config.PLATFORM` (WEB, TOSS, GOOGLE)을 통해 실행 환경을 런타임에 결정.
    -   **동적 설정**: 난이도, 광고 주기, 물리 상수 등을 중앙에서 관리.

### `/js/managers` (관리자 계층)

-   **`AssetManager.js`**: 이미지, 사운드 등 리소스의 프리로딩 및 캐싱 관리.
-   **`AdsManager.js` (핵심)**:
    -   플랫폼별 광고 제공자(`AdMobProvider`, `TossAdProvider`)를 추상화하여 단일 인터페이스(`showAd`) 제공.
    -   **Google 모드**: Firebase AdMob(H5) 연동 (예정) 또는 TWA 통신.
    -   **Toss 모드**: AIT 환경의 광고 API 호출.

*   `StorageManager.js`: `localStorage`(유저 설정)와 Supabase(랭킹, 통계) 간의 데이터 동기화.

-   **`LogManager.js`**: 클라이언트 로그 수집 및 중요 이벤트(게임 오버, 에러) 서버 전송.

### `/js/entities` (게임 객체)

-   **`Player.js`**: 터치/마우스 입력을 받아 이동 처리. 관성 및 충돌 범위(Hitbox) 계산.
-   **`Bullet.js`**: 오브젝트 풀링(Object Pooling)을 적용하여 메모리 할당/해제 오버헤드 최소화.

---

## 3. 데이터 및 통신 (Data & Communication)

### 3.1. 로컬 데이터 (`localStorage`)

-   `flash_dodge_high_score`: 최고 점수 (오프라인 캐싱)
-   `flash_dodge_skin`: 현재 장착 중인 스킨 ID
-   `flash_dodge_settings`: 사운드, 진동 On/Off

### 3.2. 서버 데이터 (Supabase)

-   **`users/{uid}`**: 유저 기본 정보 (닉네임, 재화, 보유 스킨).
-   **`scores_v2`**: 글로벌 리더보드용 점수 데이터.
    -   RLS (Row Level Security)를 통해 서버 사이드 검증(Edge Functions) 후 기록.

---

## 4. 빌드 및 배포 파이프라인 (CI/CD)

### 4.1. 환경 변수 분리

배포 타겟에 따라 `.env` 파일을 교체하는 전략을 사용합니다.

-   `google-deploy.bat`: `.env.google` 사용 → Firebase Hosting
-   `toss-build.bat`: `.env.toss` 사용 → `.ait` 패키징

### 4.2. 버전 동기화

빌드 스크립트 실행 시 `package.json`의 버전을 `Config.js`에 자동으로 주입하여, 클라이언트에서 현재 버전을 식별할 수 있도록 합니다.

---

## 5. 최적화 전략 (Optimization)

### 5.1. 렌더링 최적화

-   **Dirty Rectangle**: 전체 화면을 매번 지우지 않고 변경된 영역만 갱신(가능한 경우).
-   **Offscreen Canvas**: 정적인 UI나 배경은 오프스크린 캔버스에 미리 그려두고 복사하여 사용.

### 5.2. 메모리 관리

-   **Object Pooling**: 총알, 파티클 등 빈번하게 생성/파괴되는 객체는 풀링 시스템을 통해 재사용. GC(Garbage Collection) 스파이크 방지.

---

## 6. 보안 (Security)

-   **Supabase RLS**:
    -   유저는 자신의 데이터만 읽기/쓰기 가능.
    -   점수 기록은 서버(RPC)를 통해서만 가능하도록 제한(Client-side 조작 방지).
