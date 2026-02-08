# 출시 노트 (Release Notes)

## [1.1.0] - 2026-02-09

<ko-KR>
### 추가 및 개선 사항

- **버튼 중복 클릭 방지 시스템 도입**: 모든 버튼 인터랙션 시 작업이 완료될 때까지 재클릭을 방지하는 동작 완료 기반 잠금 메커니즘을 적용했습니다. (TDD 검증 완료)
- **주간 리더보드 리셋 시스템**: 매주 월요일 00:00(KST) 리더보드가 리셋되며, 상위 3명에게 영구적인 메달이 지급됩니다.
- **메달 시스템 도입**: 금, 은, 동 메달을 리더보드 항목 및 메인 화면 상단에서 확인할 수 있습니다.
- **UI 개선**: 메인 화면 상단에 획득한 메달 개수를 표시하는 영역을 추가했으며, 설정 팝업 사운드 버튼 스타일을 복구했습니다.
- **동적 UI 스프라이트 시스템**: `texture.json` 데이터를 활용하여 UI 아이콘 렌더링을 자동화하고 시각적 품질을 향상했습니다.
- **광고 최적화**: 화면 전환 시 불필요한 배너 광고 노출을 제어하여 쾌적한 환경을 구축했습니다.
- **리소스 최적화**: UI 이미지를 아틀라스로 관리하여 로딩 속도 및 메모리 사용량을 개선했습니다.

### 기술적 수정

- **분석 이벤트 정교화**: 연타 방지 횟수, 신규 유저 이름 설정, 약관 보기 인터랙션 등 데이터 트래킹 지표를 추가했습니다.
- **TDD 기반 안정성 확보**: `UIUtils` 및 `BaseComponent` 잠금 로직에 대한 Vitest 단위 테스트를 추가하여 신뢰성을 확보했습니다.
  </ko-KR>

<en-US>
### New Features & Improvements

- **Button Spam Protection**: Implemented a lock mechanism to prevent double-clicks during button interactions until the action is complete. (TDD Verified)
- **Weekly Leaderboard Reset**: Leaderboards reset every Monday at 00:00 (KST), awarding permanent medals to the top 3 players.
- **Medal System**: Improved the visibility of Gold, Silver, and Bronze medals on the leaderboard and the main screen.
- **UI Improvements**: Added a medal count display to the top of the main screen and restored sound button styles in settings.
- **Dynamic UI Sprite System**: Automated UI icon rendering using `texture.json` for enhanced visual quality.
- **Ad Optimization**: Reduced unnecessary banner ad impressions during screen transitions for a better user experience.
- **Resource Optimization**: Optimized loading speed and memory usage by managing UI images using texture atlases.

### Technical Updates

- **Refined Analytics**: Added event tracking for spam prevention, new user registration, and terms of service interactions.
- **Unit Testing**: Strengthened system stability with new Vitest unit tests for `UIUtils` and `BaseComponent` lock logic.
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
