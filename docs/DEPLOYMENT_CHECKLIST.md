# 배포 체크리스트

## 1. 사전 확인

- [ ] `package.json` 버전을 올렸는가
- [ ] `.env.google` 또는 `.env.toss`가 로컬에 존재하는가
- [ ] 환경변수 값이 올바른 프로젝트와 플랫폼을 가리키는가
- [ ] `AIT_API_KEY`가 Git이나 클라이언트 코드에 포함되지 않았는가
- [ ] Toss 배포 키를 과거에 노출한 적이 있다면 폐기·재발급했는가

## 2. 자동 검증

```powershell
npm run typecheck
npm test
```

실패하는 기존 테스트가 있다면 배포를 진행하지 말고 실패 원인을 기록합니다.

## 3. 플랫폼별 빌드

Google:

```powershell
npm run build:google
```

Toss:

```powershell
npm run build:toss
```

## 4. 배포

Google Firebase:

```powershell
.\google-deploy.bat
```

Toss AIT:

```powershell
.\toss.bat
```

## 5. 배포 후 확인

- [ ] 실제 배포 URL 또는 Toss 앱에서 로딩 확인
- [ ] 로그인/익명 사용자 초기화 확인
- [ ] 게임 시작, 점수 저장, 리더보드 갱신 확인
- [ ] 보상형 광고 호출 및 보상 지급 확인
- [ ] 콘솔에 환경변수나 인증 키가 출력되지 않는지 확인
- [ ] 관리자 화면과 주요 팝업 로딩 확인
