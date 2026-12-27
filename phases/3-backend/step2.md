# Step 2 · Polar 구독

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `src/services/billing.ts, src/app/settings/`다.

공식 SDK나 문서화된 API로 구독 조회, 상품·활성 상태 확인, 결제 세션·관리 포털, 탈퇴 전 구독 해지를 구현한다. 서버 세션 ID를 사용한다. 조회 장애 시 Free 읽기와 쓰기 차단을 검증한다. 키가 없으면 유료 결제를 실행할 수 없음을 명시한다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm test -- src/services/billing`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/3-backend/index.json`의 2번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
