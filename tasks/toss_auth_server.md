# Toss 인증 서버 연동 작업 계획

## 분석 결과

`doc/toss` 문서들을 분석한 결과, 토스 인증(Toss Cert) 및 로그인 과정에서 보안을 위해 서버 측 처리가 필수적입니다.
클라이언트는 민감한 정보(개인정보, 암호화 키 등)를 직접 다룰 수 없으므로, 암호화/복호화 및 세션 키 생성은 **Supabase Edge Function**에서 수행해야 합니다.

## 필요 작업

1. **Supabase Edge Function 생성 (`toss-api`)**
    - **기능 1: 세션 키 생성 (`generate-session-key`)**
        - 클라이언트가 요청하면 `sessionId`, `secretKey`, `iv`를 생성하고,
        - 토스 공개키(Public Key)로 `secretKey`와 `iv`를 암호화하여 `sessionKey`를 반환.
    - **기능 2: 결과 복호화 및 검증 (`verify-cert`)**
        - 토스 인증 결과(암호화된 데이터)와 `sessionKey`(서버가 알고 있는 키)를 받아 복호화.
        - 최종 유저 정보를 반환.

2. **클라이언트 (`AuthManager.js`) 수정**
    - `requestTossLogin` 흐름 개선.
    - `supabase.functions.invoke('toss-api', ...)`를 통해 서버와 통신하도록 구현.

## 실행 계획

1. **Supabase CLI 설정 및 배포** (완료):
    - `toss-api` 배포 완료.

2. **데이터베이스 설정** (완료):
    - `toss_auth_sessions` 테이블 생성됨.

3. **클라이언트 연동 (`TossManager.js`)** (준비됨):
    - `TossManager.js` 메소드 추가됨.
4. **선택 사항 구현**:
    - [ ] **로그인 토큰 교환**: `appLogin` 연동 시 필요 (Client Secret 필요)
    - [ ] **본인인증 구현**: `generateSessionKey` 사용 로직 구현 필요

## 중요 참고: 인증 방식 구분

- `doc/toss`에 있는 문서들은 **Toss Certificate(본인인증)** 관련 문서입니다. 위 구현 내용(`sessionKey` 생성 및 복호화)은 이 흐름에 맞춘 것입니다.
- 만약 단순 `appLogin` (OAuth) 코드 교환만 필요하다면, 서버 로직은 토스 API (`/token`)를 호출하여 액세스 토큰을 받는 단순 HTTP 요청으로 대체될 수 있습니다. 현재 구현된 `toss-api`는 더 복잡한 **Toss Cert 보안 요구사항**을 만족하도록 작성되었습니다.
