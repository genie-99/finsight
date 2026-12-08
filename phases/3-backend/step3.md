# Step 3 · AI 분류·요약과 API

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `src/services/ai.ts, src/app/api/analyses/, src/app/api/insights/`다.

가맹점만 중복 제거해 분류하고 코드가 계산한 집계로 요약한다. 서버가 요금제와 모델을 결정한다. 위험한 입력, 월 성공·시도 한도, Pro 전용 저장과 이전 결과 보존을 테스트한다. 부족한 키로 실제 API를 호출하지 않고 대체 동작을 구분한다. 원본·로그에 거래가 남지 않게 한다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm test -- src/app/api src/services`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/3-backend/index.json`의 3번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
