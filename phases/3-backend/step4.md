# Step 4 · 서버 기능 검증과 미리보기

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `docs/ROADMAP.md`다.

서버 경계, RLS와 지어낸 서비스 응답을 확인하고 미리보기 배포의 READY를 검증한다. 외부 계정에서 필요한 실제 OAuth 로그인, Polar 샌드박스 결제, 모델 비용은 최종 검증에 각각 기록한다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm run lint && npm run build && npm test`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/3-backend/index.json`의 4번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
