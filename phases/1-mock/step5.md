# Step 5: dashboard-pages — 샘플과 대시보드 주소

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "서버가 하는 일", "주소 직접 입력"
- `/src/components/dashboard/`, `/src/lib/sample-dashboard.ts`, `/src/components/ui/`

이전 step에서 만든 코드를 읽고 설계 의도를 이해한 뒤 작업하라.

## 작업

1. **`src/services/config.ts`** (`import "server-only"`): `isServiceOpen(): boolean`. 호출할 때마다 `process.env.SERVICE_OPEN === "true"`를 읽는다. 모듈을 불러올 때 읽어 두지 마라.
2. **`src/services/mock.ts`** (`import "server-only"`): 키가 없을 때 쓰는 mock이다.

```ts
export function mockDashboard(input: { plan?: string; month?: string }): DashboardView;
```

   `plan`이 정확히 `"pro"`일 때만 프로를 주고 나머지는 무료다. 주소의 `?plan=`은 mock 전용이며 `3-backend`에서 구독 조회로 바꾼다고 주석에 적는다.
3. **`/sample`:** 프로 화면에 "샘플이에요. 지어낸 데이터로 만들었어요." 안내를 붙인다. `?month=`를 지원한다. 업그레이드와 시작하기 링크는 `/dashboard`다.
4. **`/dashboard`:** 공개가 꺼져 있으면 `/sample`로 보낸다. 켜져 있으면 `mockDashboard`를 그린다. 제목 줄에 요금제 이름과 버튼을 둔다. 무료는 "프로 시작하기", 프로는 "명세서 올리기"다. mock에서 "프로 시작하기"는 `/dashboard?plan=pro`로 간다.
5. **`src/app/error.tsx`, `src/app/not-found.tsx`:** `ARCHITECTURE.md`의 오류 원칙대로 한국어 한두 문장과 다음 행동 버튼

- 두 주소 모두 요청 시점에 렌더링한다. 빌드 때 `SERVICE_OPEN` 값이 굳으면 안 된다.
- 쿼리 값이 배열로 와도(`?month=a&month=b`) 오류가 나지 않아야 한다.
- 테스트: `isServiceOpen`(값 없음, `"false"`, `"TRUE"`는 닫힘), `mockDashboard`(모르는 plan은 무료)

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
(SERVICE_OPEN=true node node_modules/next/dist/bin/next start -p 3210 & echo $! > /tmp/finsight-next.pid); sleep 4
curl -s localhost:3210/dashboard | grep -cE 'Adobe|넷플릭스|하늘약국'            # 0이어야 함 (무료 응답에 유료 내용 없음)
curl -s 'localhost:3210/dashboard?plan=pro' | grep -c Adobe                     # 1 이상
kill $(cat /tmp/finsight-next.pid)
(node node_modules/next/dist/bin/next start -p 3210 & echo $! > /tmp/finsight-next.pid); sleep 4
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' localhost:3210/dashboard # 307과 /sample
kill $(cat /tmp/finsight-next.pid)
```

## 검증 절차

1. 위 커맨드를 모두 실행한다. 환경 변수와 키가 없어도 통과해야 한다.
2. `ARCHITECTURE.md`의 폴더와 의존 방향, `ADR.md`의 기술 선택, `AGENTS.md`의 CRITICAL 규칙을 지켰는지 확인한다.
- 띄운 서버가 남아 있지 않은지 `lsof -i :3210`으로 확인한다.
3. `phases/1-mock/index.json`의 step 5을 업데이트한다.
   - 성공 → `"status": "completed"`, `"summary": "만든 파일과 핵심 결정 한 줄"`
   - 3회 고쳐도 실패 → `"status": "error"`, `"error_message": "구체적 에러"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 프로 데이터를 브라우저로 보낸 뒤 화면에서만 숨기지 마라. 이유: 응답을 열어 보면 유료 내용이 보인다.
- 로그인이나 쿠키를 흉내 내지 마라. 이유: 실제 로그인은 `3-backend`에서 만든다.
- 배포하지 마라. 이유: 배포는 step 10에서만 한다. `AGENTS.md`의 "각 단계"는 로드맵 단계이고 이 step이 아니다.
- `git push`를 하지 마라. 이유: 사용자가 확인한 뒤에만 한다.
- `.env`를 읽거나 실제 카드 명세서를 열지 마라. 이유: 키와 거래 내역이 외부로 나간다.
- 기존 테스트를 깨뜨리거나 지우지 마라. 이유: 이전 step의 계약이다.
