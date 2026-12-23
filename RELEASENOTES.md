# 출시 노트 (Release Notes)

## [1.5.41] - 2026-12-18

<ko-KR>
### 주요 업데이트

- **회피(그레이즈) 점수 시스템 전면 개편**: 기본 10점, 1초 이내 연속 회피 시 단계별 증가(10→20→30→40→50점, 최대 50점)로 변경하여 연속 회피의 보상감을 강화했습니다.
- **일일 미션 & 챌린지 루프 추가**: 매일 새로운 미션이 제공되며, 완료 시 보상과 함께 다음 미션으로 이어지는 챌린지 루프를 도입했습니다.
- **국가별 리더보드 탭 추가**: 국가별 순위를 깃발과 함께 확인할 수 있는 탭을 리더보드에 추가했습니다.
- **에너지 보상 시스템 & 광고 개편**: 실드 광고 시청 전 확인 다이얼로그 추가, 전면 광고 제거, 에너지 보상 지급 방식으로 변경하여 플레이 경험을 개선했습니다.
- **시즌 패스, 주간 토너먼트, 초대 보상**: 시즌 패스(Phase 3), 주간 토너먼트(Phase 2), 일일 미션(Phase 1) 등 장기 플레이 동기 부여 시스템을 단계적으로 도입했습니다.
- **관리자 콘솔 리디자인**: unslop 크래프트 가이드라인에 따라 관리자 대시보드, 사용자 관리, 일일 리더보드 뷰, 감사 로그, 차트 등을 전면 개편했습니다.
- **UI/UX 전면 개선**: 홈 화면, 시작 화면, 게임 오버 화면 등 모든 화면에 스킬 기반 UI 오버홀을 적용하고, 랭크 트래커/표시, 닉네임 표시, 디버그 UI 숨김 등 세부 UX를 다듬었습니다.
- **총알 패턴 다양화**: 깜빡이는 총알 타입 추가, 총알 페이즈 순서 랜덤화로 매 플레이마다 새로운 패턴을 경험할 수 있게 했습니다.
- **인증/플랫폼 안정성**: 중복 시작 인증 방지, 런타임 플랫폼 기록, 토스 풀스크린 동적 스케일링 등 플랫폼별 안정성을 강화했습니다.
- **배포/빌드 자동화**: 원클릭 토스 배포(`toss.bat`), 구글 배포 버전 자동 범프, 캐시 버스팅 개선으로 배포 프로세스를 간소화했습니다.
</ko-KR>

<en-US>
### Major Updates

- **Graze Scoring System Overhaul**: Base 10 points, with chain bonus increasing stepwise within 1 second (10→20→30→40→50, max 50) to reward consecutive dodges.
- **Daily Mission & Challenge Loop**: New daily missions with a challenge loop that rewards completion and leads to the next mission.
- **Country Leaderboard Tab**: Added country-specific rankings with flag icons to the leaderboard.
- **Energy Rewards & Ad Overhaul**: Confirmation dialog before shield ads, removed interstitial ads, switched to energy-based rewards for better player experience.
- **Season Pass, Weekly Tournament, Referral Rewards**: Progressive long-term engagement systems (Phase 1-3: daily missions, weekly tournament, season pass).
- **Admin Console Redesign**: Full overhaul of dashboard, user management, daily leaderboard view, audit logs, and charts following unslop craft guidelines.
- **UI/UX Overhaul**: Skill-based UI overhaul across all screens (home, start, game-over), rank tracker/display, nickname display, debug UI hidden by default.
- **Bullet Pattern Variety**: Added blinking bullet type, randomized bullet phase order for fresh patterns each run.
- **Auth/Platform Stability**: Prevented duplicate startup auth, added runtime platform tracking, Toss dynamic fullscreen scaling.
- **Deploy/Build Automation**: One-click Toss deploy (`toss.bat`), auto version bump for Google deploy, improved cache busting.
</en-US>

---

## [1.5.2] - 2026-04-02

<ko-KR>
### 주요 업데이트

- **토스 미니앱 풀스크린 대응**: 토스 플랫폼 출시 심사 기준을 충족하기 위해, 레터박스(상/하단 검은 영역)를 완전히 제거하고 찌그러짐 없는 동적 해상도 확장 풀스크린 모드를 도입했습니다.
- **다이나믹 총알 패턴 시스템**: 게임 플레이 시마다 매번 새로운 총알 패턴이 무작위로 적용되도록 개선하여, 매 플레이마다 색다른 난이도와 긴장감을 제공합니다.
</ko-KR>

<en-US>
### Major Updates

- **Toss Mini-App Fullscreen Support**: Met Toss App Store review guidelines by eliminating all letterboxes (black margins) and implementing a dynamic-resolution, non-stretching fullscreen mode specifically for the Toss platform.
- **Dynamic Bullet Wave Patterns**: Refined the game loop to apply diverse bullet wave patterns randomly each session, delivering a fresh and unpredictable challenge every run.
</en-US>

---

## [1.5.1] - 2026-04-02

<ko-KR>
### 주요 업데이트

- **앱인토스(AIT) 최신화**: 최신 SDK v2.4.1로 업그레이드하여 번들 오류를 해결하고 시스템 안정성을 높였습니다.
- **강력한 캐시 버스팅**: 새로운 버전 업로드 시 자동으로 브라우저 캐시와 서비스 워커를 초기화하여, 사용자가 항상 최신 버전을 플레이할 수 있도록 개선했습니다.
- **배포 자동화**: 원클릭 빌드 및 배포 스크립트(`toss.bat`)를 도입하여 업데이트 프로세스를 빠르고 정확하게 개선했습니다.
- **리더보드 UI 개선**: 데일리와 전체 랭킹을 탭 형식으로 분리하여 더욱 보기 편하게 개선했습니다.
- **개발 환경 최적화**: Toss 전용 빌드 파이프라인과 환경 변수 관리 체계를 구축했습니다.
  </ko-KR>

<en-US>
### Major Updates

- **AIT Platform Update**: Upgraded to SDK v2.4.1 to resolve bundle errors and improve system stability.
- **Advanced Cache Busting**: Improved version delivery by automatically clearing browser cache and service workers on new deployments, ensuring players always get the latest update.
- **Deployment Automation**: Introduced a one-click build and deploy script (`toss.bat`) for a faster and more reliable update process.
- **Leaderboard UI Refresh**: Refined the leaderboard with tabbed navigation for Daily and Overall rankings.
- **Environment Optimization**: Established a dedicated Toss build pipeline with automated environment management.
  </en-US>

---

## [1.1.0] - 2026-02-09

<ko-KR>
### 주요 업데이트

- **주간 리더보드 시즌제 도입**: 매주 월요일 00:00(KST) 리더보드가 초기화됩니다.
- **업데이트 알림 개선**: 새로운 버전이 있을 때 더욱 간편하게 업데이트할 수 있도록 팝업 방식을 개선했습니다.
- **UI 및 사운드 개선**: 설정 화면의 사운드 버튼 디자인을 다듬고, 메인 화면 UI를 더욱 깔끔하게 개선했습니다.
- **쾌적한 플레이 환경**: 로딩 속도를 최적화하고, 광고 노출 방식을 개선하여 게임 플레이가 더 부드러워졌습니다.
  </ko-KR>

<en-US>
### Major Updates

- **Weekly Leaderboard Season**: The leaderboard resets every Monday at 00:00 (KST).
- **Easier Updates**: Improved the update notification popup for a smoother and faster update experience.
- **UI & Sound Polish**: Refined the settings menu and main screen layout for a cleaner look.
- **Better Performance**: Optimized loading speeds and ad display for smoother gameplay.
  </en-US>

---

## [1.0.1] - 2026-02-08

<ko-KR>
### 초기 릴리스

- 게임 기본 기능 구현
- 다국어 지원 (한국어, 영어, 일본어)
- Firebase 연동 및 분석 서비스 시작
  </ko-KR>

<en-US>
### Initial Release

- Core game mechanics implementation.
- Multi-language support (Korean, English, Japanese).
- Firebase integration and launch of analytics services.
  </en-US>
