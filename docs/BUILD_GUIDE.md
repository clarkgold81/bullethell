# 빌드 및 배포 가이드

모든 명령은 프로젝트 루트(`C:\project\flash-dodge`)에서 실행합니다.

## 환경 파일

- `.env.google`: Google mode용 로컬 환경 파일
- `.env.toss`: Toss mode용 로컬 환경 파일
- `.env.example`: 필요한 키 이름만 담은 예시 파일

환경 파일은 Git에 커밋하지 않습니다. `VITE_` 값은 클라이언트 번들에 포함될 수 있으므로 비밀값을 넣지 않습니다.

## 로컬 개발

```powershell
npm run dev
npm run dev:google
npm run dev:toss
```

`dev:google`과 `dev:toss`는 각각 Vite의 `google`/`toss` mode를 사용합니다.

## Google 빌드 및 배포

검증용 빌드만 실행하려면:

```powershell
npm run build:google
```

Firebase Hosting까지 배포하려면:

```powershell
.\google-deploy.bat
```

배포 스크립트가 버전 동기화, Google 환경 적용, Vite 빌드, Firebase 배포를 수행합니다.

## Toss 빌드 및 배포

빌드만 실행하려면:

```powershell
npm run build:toss
```

Toss AIT 빌드와 배포까지 실행하려면:

```powershell
.\toss.bat
```

배포 API 키는 `AIT_API_KEY` 환경변수로 전달하며 명령 출력에 직접 표시하지 않습니다.

## 공통 검증

```powershell
npm run typecheck
npm test
npm run check
```

`npm run check`는 타입 검사 후 전체 테스트를 실행하는 품질 게이트입니다.
