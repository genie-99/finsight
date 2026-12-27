# Step 2 · 순지출과 확인할 결제

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `src/lib/stats.ts, detection.ts, dashboard-view.ts, local-classification.ts`다.

순지출, 한국 날짜 기준 비교, 중복·가격 인상·구독 중첩·이상 금액을 계산한다. Free 응답의 상세는 보이는 두 달 내 가장 큰 후보 하나다. 입력 행 순서, 환불과 동일 금액 우선순위를 검증한다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm test -- src/lib/stats.test.ts src/lib/detection.test.ts src/lib/dashboard-view.test.ts`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/2-core/index.json`의 2번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
