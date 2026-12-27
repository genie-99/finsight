# Step 1: account-rules

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`, `/docs/ARCHITECTURE.md`, `/docs/ADR.md`
- `/src/lib/masking.ts`, `/src/lib/masking.test.ts`
- `/src/lib/statement/columns.ts`, `/src/lib/statement/rows.ts`
- `/src/types/transaction.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 이 phase에서 정해진 것

사용자가 2026-12-27에 승인한 결정이다. 바꾸지 마라.

- 계좌 명세서(CSV·XLS·XLSX·텍스트 PDF)에서 **지출만** 분석한다. 급여 같은 입금은 저장하지 않고 건수만 화면에 보여준다. 예외로, 체크카드 취소·환불임이 분명한 입금은 음수 지출로 센다.
- 송금 상대의 이름은 브라우저에서 가린다. 체크카드 결제, 공과금, 업체 자동이체처럼 결제로 확인되는 거래만 이름을 남기고 나머지는 `계좌이체`로 바꾼다. 자동이체라도 사람 이름 같거나 애매하면 가린다.
- 카드 대금 출금과 본인 계좌 간 이체는 지출에서 자동으로 빼고 확인 화면에 보여준다. 사용자는 뺀 거래를 다시 넣거나 다른 거래를 직접 뺄 수 있다.
- DB 스키마, 분석 API의 요청 형식, 요금제와 사용 횟수는 바꾸지 않는다.

## 작업

`src/lib/statement/account.ts`에 순수 함수만 만든다. 파일 읽기에는 아직 연결하지 않는다. 테스트 `src/lib/statement/account.test.ts`를 먼저 쓰고 실패를 확인한 뒤 구현한다.

```ts
export const TRANSFER_LABEL = "계좌이체";
export const CASH_LABEL = "현금 인출";
export const CARD_BILL_LABEL = "카드 대금";
/** AI 분류와 탐지에서 빼는 이름 */
export function isOpaqueAccountLabel(merchant: string): boolean;

export type AccountExclusion = "card_bill" | "own_transfer";
export interface AccountText {
  type: string;          // 거래구분·적요처럼 거래 방식을 적은 값. 없으면 ""
  description: string;   // 내용·기재내용
  counterpart: string;   // 보낸분/받는분·수취인. 없으면 ""
}
/** 출금 한 건의 표시 이름과 제외 이유. 원문은 돌려주지 않는다. */
export function describeWithdrawal(text: AccountText, holders: readonly string[]):
  { merchant: string; excluded: AccountExclusion | null };
/** 체크카드 취소·환불임이 분명한 입금이면 표시 이름을, 아니면 null을 돌려준다. */
export function describeRefund(text: AccountText): string | null;

export const ACCOUNT_SOURCE_PREFIX = "계좌 · ";
```

규칙(위에서부터 먼저 맞는 것을 적용한다):

1. 카드 대금: 카드사 이름과 결제 대금 표현이 함께 있거나 `카드대금`, `카드결제대금`처럼 분명한 경우 `card_bill`로 제외하고 이름은 `카드 대금`이다. `체크카드`나 가맹점 결제를 카드 대금으로 오인하면 안 된다.
2. 본인 이체: 상대 이름이 `holders`(파일에서 찾은 예금주) 중 하나와 공백을 빼고 정확히 같으면 `own_transfer`로 제외하고 이름은 `계좌이체`다. 부분 일치는 본인으로 보지 않는다.
3. 현금 인출(ATM·CD 출금)은 `현금 인출`이다.
4. 체크카드·직불카드 결제, 공과금·지로·CMS·펌뱅킹처럼 **거래 방식 값**으로 결제가 확인되면 가맹점 이름을 남긴다. 일반 `자동이체`는 업체로 볼 단서(보험, 통신, 전기, 가스, 관리비, 주식회사, (주) 등)가 이름에 있을 때만 남긴다.
5. 4번에서 남길 이름도 한글 2~4자뿐이고 업체 단서가 없으면 `계좌이체`로 바꾼다. 단, 체크카드 결제는 상호가 짧을 수 있으므로 남긴다. 체크카드 결제라도 `holders`와 같은 이름은 가린다.
6. 이자·수수료·세금처럼 은행이 붙인 정해진 표현만 있는 거래는 그 표현을 정해진 이름(`대출 이자`, `이체 수수료` 등)으로 바꾼다. 원문을 이어 붙이지 않는다.
7. 나머지는 전부 `계좌이체`다. **모르면 가린다.**

- 남기는 이름은 `maskSensitiveNumbers`를 거친다. 결과가 비거나 100자를 넘으면 `계좌이체`로 둔다.
- 거래 방식은 `type` 값으로 판단한다. `description`에 적힌 "체크카드"라는 글자는 보내는 사람이 직접 쓸 수 있으므로 그것만으로 이름을 남기지 않는다. `type` 열이 없는 은행 파일은 가리는 쪽이 기본이다.
- NFKC 정규화와 공백 차이를 처리한다.

테스트는 최소한 다음을 검사한다: 사람 이름 이체, 사람 이름 자동이체(월세), 업체 자동이체, 체크카드 결제, 짧은 상호의 체크카드 결제, 카드 대금, 체크카드를 카드 대금으로 오인하지 않음, 본인 이체의 정확 일치와 부분 일치, ATM, 메모에 "체크카드"를 적은 송금, 계좌번호·전화번호가 섞인 설명, 외국인 이름, 상호와 사람 이름이 함께 있는 이체, 빈 값, 체크카드 취소 입금과 급여 입금의 구분. 가린 결과 객체를 `JSON.stringify`해도 원래 이름이 없어야 한다.

## Acceptance Criteria

```bash
npx vitest run src/lib/statement/account.test.ts
npm run lint && npm run build && npm test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - 의존 방향이 `app → services → lib → types` 한쪽인가?
   - ADR 기술 스택을 벗어나지 않았는가? (새 의존성 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/8-account/index.json`의 1번 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (만든 파일, 함수·타입 이름, 다음 step이 알아야 할 결정 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 파일 읽기(`read.ts`, `rows.ts`, `pdf.ts`)와 화면을 고치지 마라. 이유: 다음 step의 범위다.
- 애매한 거래의 이름을 남기지 마라. 이유: 동의하지 않은 다른 사람의 이름이 서버와 AI로 갈 수 있다. 분류가 덜 정확한 것이 낫다.
- 실제 명세서, 실존 인물의 이름, 실제 계좌번호를 코드·테스트·문서·커밋에 넣지 마라. 이유: 공개 저장소다. 지어낸 값만 쓴다.
- `git push`를 하지 마라. 이유: 사용자 확인이 필요하다.
- 기존 테스트를 깨뜨리지 마라.
