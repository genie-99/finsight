# Step 4: dashboard-ui — 대시보드 화면 조각

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DESIGN.md`의 컴포넌트, 차트, 화면
- `/src/types/dashboard.ts`, `/src/lib/sample-dashboard.ts`, `/src/lib/format.ts`, `/src/components/ui/`
- 시안 캡처: `/.design/dashboard-pro-1.jpg`부터 `-4.jpg`, `/.design/dashboard-free-1.jpg`, `/.design/dashboard-free-2.jpg`, `/.design/dashboard-free-mobile-1.jpg`, `/.design/dashboard-free-mobile-2.jpg`

이전 step에서 만든 코드를 읽고 설계 의도를 이해한 뒤 작업하라.

## 작업

`DashboardView`를 받아 그리는 조각을 `src/components/dashboard/`에 만든다. 나중에 실제 데이터가 들어와도 그대로 쓴다. 테스트를 먼저 쓴다.

```ts
export function Dashboard(props: {
  view: DashboardView;
  basePath: "/dashboard" | "/sample";
  query?: Record<string, string>; // 달 링크에 함께 붙일 값
  upgradeHref: string;
}): React.ReactElement;
```

위에서 아래 순서로 놓는다.
1. **순지출:** "2026년 11월 순지출", 금액, "10월보다 436,900원 적어요.", 결제·환불·건수. `comparison`이 null이면 비교 문장을 숨긴다. `untilDay`가 있으면 "지난달 8일까지보다"처럼 쓴다.
2. **월 선택:** 링크로 만든다(`?month=`). 선택한 달은 `aria-current`로도 알린다. 잠긴 달은 자물쇠와 "7월–9월 · 프로" 하나로 묶는다.
3. **탐지(어두운 구간):** 제목은 "확인할 결제 5건." 무료는 공개된 1건 아래에 "나머지 3건은 프로에서 볼 수 있어요."와 버튼을 둔다. 0건이면 0건이라고 쓴다.
4. **카테고리:** 가로 막대(검정)와 이름·금액·비중. `share`가 null이면 비중과 막대를 빼고 금액만 쓴다. 금액이 음수면 막대 길이는 0이다.
5. **추이:** 세로 막대. 선택한 달만 파랑. 음수 달도 깨지지 않아야 한다. 스크린 리더용 대체 텍스트를 넣는다.
6. **요약:** 프로는 요약, 팁, "AI가 작성했어요", 만든 날짜. 요약이 없으면 "요약 만들기" 버튼(아직 동작하지 않으므로 `disabled`). 무료는 제목과 업그레이드 버튼만 보여준다.
7. **남은 횟수:** "이번 달 1회 남음"과 초기화 날짜

탐지 이유 문장은 `src/lib/finding-text.ts`의 `findingText(finding)`이 만든다. "확인해 보세요" 말투로 쓰고 단정하지 않는다.

`Dashboard`와 하위 조각은 서버 컴포넌트로 둔다. `"use client"`가 필요 없다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 커맨드를 모두 실행한다. 환경 변수와 키가 없어도 통과해야 한다.
2. `ARCHITECTURE.md`의 폴더와 의존 방향, `ADR.md`의 기술 선택, `AGENTS.md`의 CRITICAL 규칙을 지켰는지 확인한다.
3. `phases/1-mock/index.json`의 step 4을 업데이트한다.
   - 성공 → `"status": "completed"`, `"summary": "만든 파일과 핵심 결정 한 줄"`
   - 3회 고쳐도 실패 → `"status": "error"`, `"error_message": "구체적 에러"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 잠긴 자리에 흐린 가짜 데이터를 넣지 마라. 이유: 시안에는 있지만 `DESIGN.md`가 금지했다.
- 탐지 제목에 "새는 돈"을 쓰지 마라. 이유: 정상 결제일 수도 있다.
- 차트 라이브러리를 설치하지 마라. 이유: 막대 2종류뿐이다.
- 배포하지 마라. 이유: 배포는 step 10에서만 한다. `AGENTS.md`의 "각 단계"는 로드맵 단계이고 이 step이 아니다.
- `git push`를 하지 마라. 이유: 사용자가 확인한 뒤에만 한다.
- `.env`를 읽거나 실제 카드 명세서를 열지 마라. 이유: 키와 거래 내역이 외부로 나간다.
- 기존 테스트를 깨뜨리거나 지우지 마라. 이유: 이전 step의 계약이다.
