# Step 0 · 내 거래 대시보드

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `src/app/dashboard/, src/components/dashboard/`다.

서버 세션, 실제 구독, 이번 달 사용 횟수로 저장한 거래를 1,000건씩 끝까지 읽는다. 빈 계정, 닫힌 서비스, 미동의, 만료 구독, Pro 정보 제거를 검증한다. query로 요금제를 고르는 샘플은 실제 계정 경로와 구분한다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm test -- src/app/dashboard src/components/dashboard`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/4-connect/index.json`의 0번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
