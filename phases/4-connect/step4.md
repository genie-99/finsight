# Step 4 · 가입부터 계정 관리까지 통합 검증

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `docs/ROADMAP.md`다.

지어낸 거래로 모바일과 데스크톱에서 업로드·대시보드·연결 해제를 확인한다. 전체 lint/build/test 후 보호된 Vercel Preview의 READY와 운영 서비스 비공개 상태를 확인한다. 실행 결과, 외부 자격 증명이 필요한 항목을 기록한다.

실행 기록: 로컬 Supabase와 Next, Chrome으로 회원별 합성 CSV와 XLSX를 각각 파일 입력에서 선택했다. 결제 25,000원과 환불 5,000원이 대시보드에서 순지출 20,000원으로 표시됐다. 파일 선택 중 분석 요청은 0건이었고, 제출 요청에는 가린 카드 별칭, 기간, 오류 건수와 날짜·가맹점·금액만 들어 있었다. 재업로드 한도, Free 월 전환, 390px 화면 폭도 확인했다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm run lint && npm run build && npm test`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/4-connect/index.json`의 4번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
