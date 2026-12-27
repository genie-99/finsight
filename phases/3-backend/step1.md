# Step 1 · 분석 저장, 횟수, 데이터 삭제

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `supabase/migrations/, src/services/data.ts`다.

ARCHITECTURE.md의 transactions, insights, ai_attempts와 원자적 SQL 함수를 구현한다. 사용자별 직렬화, 사용량·시도 한도, 기한 지난 처리, 부분 파일 겹침, 전체 삭제와 늦은 저장, RLS를 지어낸 계정 두 개의 Postgres 테스트로 검증한다. 실제 익명/인증 사용자에게 서버 전용 요금제나 저장 결과를 위조할 쓰기 권한을 부여하지 않는다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm test -- src/services`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/3-backend/index.json`의 1번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
