# Step 0 · 제휴사와 외부 서비스 실증

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `docs/ROADMAP.md, docs/PRD.md`다.

개발용 Supabase, Google·카카오 등록, Polar sandbox, Anthropic 및 카드정보 제휴사의 테스트 자격이 있는지 비밀값을 출력하지 않고 확인한다. 이용 가능한 시험 환경에서 승인·취소의 이중 수집 방지, 실제 OAuth, 테스트 결제, 모델 비용 측정을 실행한다. 파일 지원 4개사는 소유자가 로컬 계산한 합계와 비교한다. 필요한 권한·근거가 없으면 해당 항목 이름만 blocked_reason에 남긴다. 이전 단계에서 승인이나 실데이터 수집을 대신한 것처럼 표시하지 않는다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm run lint && npm run build && npm test`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/5-verification/index.json`의 0번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
