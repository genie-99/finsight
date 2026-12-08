# Step 3: sample-data — 지어낸 샘플 데이터

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 탐지 규칙
- `/docs/DESIGN.md`의 "시안에서 고쳐 쓸 내용"
- `/src/types/dashboard.ts`, `/src/types/transaction.ts`
- 시안 캡처: `/.design/dashboard-pro-1.jpg`, `/.design/dashboard-pro-3.jpg`, `/.design/dashboard-pro-4.jpg`

이전 step에서 만든 코드를 읽고 설계 의도를 이해한 뒤 작업하라.

## 작업

샘플과 mock 대시보드가 쓸 지어낸 데이터를 `src/lib/sample-dashboard.ts`에 만든다. 테스트를 먼저 쓴다.

```ts
export const SAMPLE_MONTHS: string[]; // 2026-07 ~ 2026-11
export function sampleDashboard(plan: "free", month?: string): FreeDashboardView;
export function sampleDashboard(plan: "pro", month?: string): ProDashboardView;
```

**월별 순지출:** 7월 1,182,400원, 8월 1,441,700원, 9월 1,153,900원, 10월 1,671,200원, 11월 1,234,300원. 11월은 결제 1,284,300원, 환불 −50,000원, 142건이다. 카테고리 금액은 지어내되 합이 그 달의 순지출과 같아야 한다.

**탐지 5건** (규칙으로 실제 찾을 수 있는 것만)

| 날짜 | 이유 | 내용 |
|---|---|---|
| 2026-10-14 | `unusually_large` | 호텔스닷컴 412,000원, 여행, 중앙값 45,000원 |
| 2026-11-21 | `price_increase` | Adobe 18,700원 → 37,400원 |
| 2026-11-09 | `duplicate_kind` | 영상, 넷플릭스와 티빙, 합계 30,900원 |
| 2026-08-16 | `duplicate_charge` | 하루서점 24,000원 2번 |
| 2026-11-27 | `duplicate_charge` | 하늘약국 18,500원 2번 |

**테스트로 확인할 것**
- 모든 달에서 카테고리 합 = 순지출 = 추이의 그 달 금액이고, 비중의 합은 1이다(오차 0.001).
- 10월의 여행 금액은 412,000원 이상이다.
- 무료는 10월과 11월만 보이고 `lockedMonths`는 7~9월이다. 탐지는 4건이고 공개된 1건은 호텔스닷컴이다. 10월을 골라도 같다.
- 무료 결과를 `JSON.stringify`한 문자열에 `Adobe`, `넷플릭스`, `티빙`, `하루서점`, `하늘약국`이 없고 7~9월 금액도 없다.
- 프로는 5개월과 탐지 5건을 모두 본다. 요약은 11월에만 있다.
- 없는 달이나 잘못된 달은 최신 달로 바꾼다. 무료가 7~9월을 고르면 볼 수 있는 가장 최근 달로 바꾼다.
- 7월은 지난달이 없어 `comparison`이 null이다. 무료의 10월도 9월 금액이 드러나므로 null이다.

요약 문장에는 금액을 넣지 않는다. 금액은 `tips[].amountKrw`에만 둔다. `targetId`는 위 탐지의 id다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 커맨드를 모두 실행한다. 환경 변수와 키가 없어도 통과해야 한다.
2. `ARCHITECTURE.md`의 폴더와 의존 방향, `ADR.md`의 기술 선택, `AGENTS.md`의 CRITICAL 규칙을 지켰는지 확인한다.
3. `phases/1-mock/index.json`의 step 3을 업데이트한다.
   - 성공 → `"status": "completed"`, `"summary": "만든 파일과 핵심 결정 한 줄"`
   - 3회 고쳐도 실패 → `"status": "error"`, `"error_message": "구체적 에러"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 안 쓰는 쿠팡 멤버십, 같은 구독의 중복 결제, 6,100원 중복 결제를 넣지 마라. 이유: 탐지 규칙으로 찾을 수 없다.
- 실제 명세서나 실제 사람의 정보를 참고하지 마라. 이유: 저장소가 공개다.
- 배포하지 마라. 이유: 배포는 step 10에서만 한다. `AGENTS.md`의 "각 단계"는 로드맵 단계이고 이 step이 아니다.
- `git push`를 하지 마라. 이유: 사용자가 확인한 뒤에만 한다.
- `.env`를 읽거나 실제 카드 명세서를 열지 마라. 이유: 키와 거래 내역이 외부로 나간다.
- 기존 테스트를 깨뜨리거나 지우지 마라. 이유: 이전 step의 계약이다.
