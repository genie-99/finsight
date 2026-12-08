# Step 1 · 운영 공개 조건 확인

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `docs/PRD.md, docs/ROADMAP.md`다.

법률·규제 검토, 제휴 및 결제 승인, 개인정보 처리방침, 사업자 정보, 계정 설정과 사용자 확인을 실제 근거에 맞춰 점검한다. 누락 항목은 blocked로 기록한다. 운영 SERVICE_OPEN과 신규 가입을 켜는 일은 사용자가 직접 한다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `운영 주소의 현재 공개 범위와 PRD 공개 조건 대조`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/5-verification/index.json`의 1번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
