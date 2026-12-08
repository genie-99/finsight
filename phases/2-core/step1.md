# Step 1 · 카드 명세서 읽기와 로컬 합계 검증

`AGENTS.md`와 `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`를 따른다.

## 작업

대상 경로는 `src/lib/statement/, scripts/check-statement.ts`다.

CSV(UTF-8·CP949), XLS·XLSX와 표 형식 XLS를 원본 전송 없이 읽는다. 열 자동 선택, 민감한 열 제외, 미확정 열 수동 선택, 부분 취소·별도 환불과 선택 기간을 검증한다. 로컬 명령은 파일명·거래를 인쇄하지 않고 기간별 합계와 오류 건수만 출력한다. 실제 카드사별 파일 대조는 최종 검증에 남긴다.

## 실행과 완료 기준

- 실패하는 테스트를 먼저 실행하고 구현한 뒤 같은 테스트를 다시 실행한다. 이미 구현된 경우 실제 코드와 기존 회귀 테스트를 확인한다.
- `npm test -- src/lib/statement`를 실행해 결과를 확인한다. 단계 종료 시 전체 lint, build, test를 통과해야 한다.
- `phases/2-core/index.json`의 1번 step에 실제 결과와 상태를 기록한다. 외부 실증은 확인한 것만 기록한다. 운영 환경 변경과 Git 푸시는 별도 사용자 확인 대상이다.
