# Step 0 · 서버 세션, 로그인, 가입 동의

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `src/services/auth.ts, src/services/supabase.ts, src/proxy.ts, src/app/login/, src/app/consent/, supabase/migrations/`다.

Google·카카오 OAuth와 콜백, 쿠키 갱신, 본인 동의행 RLS를 구현한다. 서비스가 닫혔거나 동의가 누락된 경우 업로드를 막는다. 키가 없는 샘플과 실제 계정 경로를 구분한다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm test -- src/services/auth.test.ts src/services/supabase.test.ts src/app/consent src/app/auth`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/3-backend/index.json`의 0번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
