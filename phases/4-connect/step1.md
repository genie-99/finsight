# Step 1 · 실제 파일 입력과 분석

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `src/app/upload/, src/components/upload/, src/components/landing/`다.

인증·동의 후 브라우저에서 파일을 읽고 열·취소 방식·기간과 제외 금액을 확인한다. 분석 API에 가린 필드만 보낸다. 빈 파일, 한도, 열 선택, 부분 오류 표시와 재시도, 저장한 대시보드로 이동을 검증한다. 키가 없는 체험에는 실제 분석 결과와 예시 자료를 명확히 표시한다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm test -- src/app/upload src/components/upload`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/4-connect/index.json`의 1번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
