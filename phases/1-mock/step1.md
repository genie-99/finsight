# Step 1: core-types — 타입과 입력 검증

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/PRD.md`의 기능 표와 사용 횟수
- `/docs/ARCHITECTURE.md`의 데이터, 탐지 규칙, 엣지 케이스
- 예전 타입: `git show feat-0-mvp:src/types/transaction.ts`, `git show feat-0-mvp:src/types/api.ts`, `git show feat-0-mvp:src/types/dashboard.ts`. 계좌, 이체, `kind`, `requestId`는 새 설계에 없다.
- `/vitest.config.ts`, `/src/lib/format.ts`

이전 step에서 만든 코드를 읽고 설계 의도를 이해한 뒤 작업하라.

## 작업

화면, 계산, 서버가 함께 쓸 타입을 `src/types/`에 만든다. 금액은 원 단위 정수, 달은 `"YYYY-MM"`, 날짜는 `"YYYY-MM-DD"`다. 검증 규칙은 테스트를 먼저 쓴다.

**`transaction.ts`**
- `CATEGORIES` 11개와 `SUBSCRIPTION_KINDS` 6개는 `ARCHITECTURE.md`의 이름과 순서를 그대로 쓴다.
- `transactionSchema`: `occurredOn`(실재하는 날짜), `merchant`(앞뒤 공백 제거 후 1~100자), `amountKrw`(정수. 지출은 양수, 환불은 음수, 전액 취소는 0)
- `ClassifiedTransaction`: 위에 `source`, `category`, `subscriptionKind`(구독이 아니면 null)를 더한다.

**`api.ts`**
- `analysisRequestSchema`: `source`(카드 별칭, 1~30자), `period`(`from`, `to`), `unreadRowCount`(0 이상 정수), `transactions`(1~5,000건)
  - `from`이 `to`보다 늦거나 기간 밖의 거래가 있으면 거절한다.
  - 모르는 키가 있으면 거절한다(strict). 이유: 카드번호나 이용자 이름이 섞여 들어오는 것을 막는다. 거래 항목에도 똑같이 적용한다.
- `insightRequestSchema`: `month`

**`dashboard.ts`**

```ts
export type Plan = "free" | "pro";

interface FindingBase { id: string; occurredOn: string; amountKrw: number }
export type Finding = FindingBase & (
  | { reason: "duplicate_kind"; kind: SubscriptionKind; merchants: string[] } // amountKrw는 합계
  | { reason: "price_increase"; merchant: string; previousKrw: number }
  | { reason: "duplicate_charge"; merchant: string; count: number }           // amountKrw는 1건 금액
  | { reason: "unusually_large"; merchant: string; category: Category; medianKrw: number }
);

export interface InsightTip { targetId: string; title: string; body: string; amountKrw: number }
export interface Insight { month: string; createdOn: string; summary: string; tips: InsightTip[] }
export interface Quota { used: number; limit: number }

interface DashboardViewBase {
  month: string;                 // 선택한 달
  months: string[];              // 고를 수 있는 달, 오래된 순
  net: { totalKrw: number; paidKrw: number; refundedKrw: number; count: number };
  comparison: { previousMonth: string; diffKrw: number; untilDay: number | null } | null;
  categories: { category: Category; totalKrw: number; share: number | null }[]; // 금액순
  trend: { month: string; totalKrw: number }[];                                 // 오래된 순
  uploadQuota: Quota;
  resetsOn: string;
}
export interface FreeDashboardView extends DashboardViewBase {
  plan: "free";
  lockedMonths: string[];        // 이름만 보여준다. 금액은 넣지 않는다
  detection: { count: number; revealed: Finding | null; findings: null };
  insight: null;
  insightQuota: null;
}
export interface ProDashboardView extends DashboardViewBase {
  plan: "pro";
  detection: { count: number; findings: Finding[] };
  insight: Insight | null;
  insightQuota: Quota;
}
export type DashboardView = FreeDashboardView | ProDashboardView;
```

- `refundedKrw`는 0 이하이고 `totalKrw = paidKrw + refundedKrw`다.
- `share`는 0~1이고, 그 달의 합계가 0원 이하면 null이다.
- `untilDay`는 이번 달이 안 끝났을 때 비교한 날짜다. 끝난 달이면 null이다.
- 탐지는 선택한 달이 아니라 볼 수 있는 전체 기간을 다룬다. Free는 최근 2개월이다.
- Free의 유료 자리는 타입에서 null로 고정한다. 이유: 유료 데이터를 빼지 않고 넘기면 컴파일이 실패해야 한다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 커맨드를 모두 실행한다. 환경 변수와 키가 없어도 통과해야 한다.
2. `ARCHITECTURE.md`의 폴더와 의존 방향, `ADR.md`의 기술 선택, `AGENTS.md`의 CRITICAL 규칙을 지켰는지 확인한다.
3. `phases/1-mock/index.json`의 step 1을 업데이트한다.
   - 성공 → `"status": "completed"`, `"summary": "만든 파일과 핵심 결정 한 줄"`
   - 3회 고쳐도 실패 → `"status": "error"`, `"error_message": "구체적 에러"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 통계나 탐지 계산을 구현하지 마라. 이유: `2-core` phase의 범위다.
- 배포하지 마라. 이유: 배포는 step 10에서만 한다. `AGENTS.md`의 "각 단계"는 로드맵 단계이고 이 step이 아니다.
- `git push`를 하지 마라. 이유: 사용자가 확인한 뒤에만 한다.
- `.env`를 읽거나 실제 카드 명세서를 열지 마라. 이유: 키와 거래 내역이 외부로 나간다.
- 기존 테스트를 깨뜨리거나 지우지 마라. 이유: 이전 step의 계약이다.
