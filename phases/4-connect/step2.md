# Step 2 · 계정 관리, 탈퇴와 정책

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `src/app/settings/, src/app/privacy/, src/app/terms/, next.config.ts`다.

실제 계정의 구독 관리·로그아웃·저장 데이터 전체 삭제·탈퇴를 연결한다. 공개 중단 후에도 본인 데이터를 지울 수 있게 한다. 탈퇴 시 Polar를 먼저 처리하고 비밀 키는 계정 삭제에서만 사용한다. 프록시 캐시와 CSP를 검증한다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm test -- src/app/settings src/app/legal.test.tsx`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/4-connect/index.json`의 2번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
