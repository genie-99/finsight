# Step 2: account-reader

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`, `/docs/ARCHITECTURE.md`, `/docs/ADR.md`
- `/src/lib/statement/account.ts` (step 1에서 만든 규칙)
- `/src/lib/statement/` 전체와 테스트
- `/src/lib/masking.ts`, `/src/types/api.ts`, `/src/types/transaction.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 이 phase에서 정해진 것

사용자가 2026-12-27에 승인한 결정이다. 바꾸지 마라.

- 계좌 명세서(CSV·XLS·XLSX·텍스트 PDF)에서 **지출만** 분석한다. 급여 같은 입금은 저장하지 않고 건수만 화면에 보여준다. 예외로, 체크카드 취소·환불임이 분명한 입금은 음수 지출로 센다.
- 송금 상대의 이름은 브라우저에서 가린다. 체크카드 결제, 공과금, 업체 자동이체처럼 결제로 확인되는 거래만 이름을 남기고 나머지는 `계좌이체`로 바꾼다. 자동이체라도 사람 이름 같거나 애매하면 가린다.
- 카드 대금 출금과 본인 계좌 간 이체는 지출에서 자동으로 빼고 확인 화면에 보여준다. 사용자는 뺀 거래를 다시 넣거나 다른 거래를 직접 뺄 수 있다.
- DB 스키마, 분석 API의 요청 형식, 요금제와 사용 횟수는 바꾸지 않는다.

## 작업

CSV·엑셀·PDF에서 계좌 파일을 막는 대신 읽는다. 테스트를 먼저 쓴다.

```ts
// StatementFile에 추가
kind: "card" | "account";

// StatementPreview에 추가. 카드 파일이면 null이다.
account: {
  entries: { row: number; transaction: Transaction; excluded: AccountExclusion | null }[];
  depositCount: number;
} | null;

export function confirmStatement(preview: StatementPreview, source: string, period: StatementPeriod,
  excludedRows?: ReadonlySet<number>): { request: AnalysisRequest; excludedCount: number; excludedAmount: number };
```

**열 인식** (`columns.ts`)
- 날짜(거래일자·거래일시 등), 내용(내용·적요·기재내용·거래내용·거래기록사항), 거래 방식(거래구분·구분·거래종류·적요), 상대(보낸분/받는분·수취인·상대 예금주), 출금액(출금액·찾으신금액·지급금액·출금 등), 입금액, 잔액을 찾는다. `적요`는 은행마다 방식이나 내용을 뜻한다. 별도의 내용 열이 있으면 방식으로, 없으면 내용으로 본다.
- `보낸분/받는분` 열에 가맹점이 들어 있는 은행이 있다. 내용이 방식 값뿐이거나 비었으면 상대 값을 `counterpart`로 넘겨 step 1의 규칙이 이름을 정하게 한다. 필요하면 `describeWithdrawal`이 결제로 확인된 거래에서 `counterpart`를 가맹점으로 쓰도록 보완한다.
- 출금 표기는 세 가지를 지원한다: 출금·입금 두 열, 부호 있는 거래금액 한 열, 거래금액과 입출금 구분 열. 어느 쪽인지 알 수 없는 행은 읽기 오류로 둔다. 부호 없는 거래금액만 있고 방향을 알 수 없는 파일은 계좌 파일로 읽지 말고 이유를 알린다.
- 카드 명세서 판별은 그대로 유지한다. 카드 헤더가 계좌로 바뀌면 안 된다.

**행 읽기** (`rows.ts`)
- 원문 이름은 `prepareRows` 안에서 바로 step 1 규칙으로 바꾸고, 그 결과만 `StatementFile`이 붙잡는다. 거래 방식·내용·상대·잔액의 원문을 클로저, 반환값, 오류 문구에 남기지 않는다.
- 예금주는 표 위쪽의 `예금주`, `성명`, `고객명` 등에서 찾는다. 찾은 이름도 밖으로 내보내지 않는다.
- 출금은 양수 지출이다. 입금은 `describeRefund`가 이름을 돌려줄 때만 음수로 넣고 나머지는 `depositCount`만 늘린다. 이월·합계 행은 빼고, 출금과 입금이 모두 0인 행은 건수에 넣지 않는다.
- 사용자가 열을 바꿔 고르면 계좌 규칙이 다시 적용돼야 한다. 계좌 파일에서 상대 열이나 원문 열을 그대로 가맹점으로 노출하는 경로가 있으면 안 된다. 원문을 보관하지 않고 다시 적용할 수 없다면 계좌 파일의 `columns`는 비우고 자동 인식한 열만 쓴다. 인식하지 못하면 어떤 열이 필요한지 알린다.
- `preview.transactions`는 제외되지 않은 거래만 담는다. `confirmStatement`는 계좌 파일이면 `excludedRows`에 없는 모든 entry를 보내고, 생략하면 기본 제외를 따른다. 기간 밖 처리는 카드와 같다.
- 계좌의 `source`는 `ACCOUNT_SOURCE_PREFIX + 별칭`이다. 합쳐서 30자를 넘으면 이유를 알린다. 이미 접두사가 붙은 값을 다시 붙이지 않는다. 카드 파일의 별칭이 `계좌 ·`로 시작하면 거절한다.

**PDF** (`pdf.ts`)
- 같은 헤더 인식과 규칙을 쓴다. 두 페이지에 걸친 표, 반복되는 열 제목, 출금 또는 입금 칸이 빈 행을 처리한다. 열 경계가 모호한 행은 지금처럼 원문을 남기지 않고 오류로 표시한다.

"지금은 카드 명세서만 분석할 수 있어요."는 없앤다. 이 문구를 기대하는 기존 테스트는 새 동작에 맞게 바꾼다.

테스트는 CSV·XLSX·PDF 각각에 대해 출금 합계와 기본 제외 합계를 확인한다. `JSON.stringify(file.preview(...))`와 `confirmStatement` 결과에 지어낸 송금 상대 이름, 예금주 이름, 계좌번호, 잔액이 없음을 확인한다. 5,000건 제한, 날짜 오류, 금액 오류, 모든 거래가 제외된 파일, 체크카드 취소, 같은 별칭의 카드와 계좌가 서로 다른 `source`가 되는 것도 검사한다.

## Acceptance Criteria

```bash
npx vitest run src/lib/statement
npm run lint && npm run build && npm test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - 의존 방향이 `app → services → lib → types` 한쪽인가?
   - ADR 기술 스택을 벗어나지 않았는가? (새 의존성 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
   - 원본 이름과 잔액이 `readStatement`의 반환값 어디에도 남지 않는가?
3. 결과에 따라 `phases/8-account/index.json`의 2번 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (만든 파일, 함수·타입 이름, 다음 step이 알아야 할 결정 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 화면 컴포넌트의 모양을 바꾸지 마라. 이유: step 4의 범위다. 타입 때문에 필요한 최소 수정만 한다.
- `src/types/api.ts`의 요청 형식과 DB를 바꾸지 마라. 이유: 계좌도 같은 거래 형식으로 저장한다.
- 카드 명세서의 금액·취소 규칙을 바꾸지 마라. 이유: 이미 검증한 순지출 계산이 달라진다.
- 실제 명세서, 실존 인물의 이름, 실제 계좌번호를 코드·테스트·문서·커밋에 넣지 마라. 이유: 공개 저장소다. 지어낸 값만 쓴다.
- `git push`를 하지 마라. 이유: 사용자 확인이 필요하다.
- 기존 테스트를 깨뜨리지 마라.
