# Step 1: webhook-route

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`
- `/docs/ADR.md`
- `/src/services/billing.ts` (이전 step에서 추가된 `verifyPolarWebhook`, `PolarWebhookEvent`, `BillingError`의 `invalid_signature`·`invalid_payload`)
- `/src/services/billing.webhook.test.ts` (이전 step의 서명 생성 방식)
- `/src/app/api/cron/card-sync/route.ts`와 `route.test.ts` (세션 없이 비밀값으로 인증하는 기존 경로와 그 테스트)
- `/src/proxy.ts` (`/api` 경로에서 쿠키 세션만 갱신하고 통과시키는 방식)
- `/.env.example`

기존 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 배경

Polar 웹훅을 받는 경로를 만든다. 이번 phase의 웹훅은 **수신과 서명 검증만** 한다. 상태를 바꾸지 않고, 구독 판정은 지금처럼 Polar API에 직접 묻는다. 호출자는 사용자가 아니라 Polar이므로 쿠키 세션이 없고, 인증은 서명으로만 한다.

## 작업

### 1. `src/app/api/webhooks/polar/route.ts`

```ts
export const dynamic = "force-dynamic";
export async function POST(request: Request): Promise<Response>;
```

- 본문을 원본 그대로 읽는다. 실제로 읽은 바이트가 1,048,576을 넘으면 413을 돌려준다. `Content-Length` 헤더만 믿지 마라.
- `verifyPolarWebhook(body, request.headers)`를 부른다.
  - 성공 → 200
  - `BillingError` → 그 `status`(`unconfigured` 503, `invalid_signature` 403, `invalid_payload` 400)
  - 그 밖의 예외 → 500
- 모든 응답의 본문은 비우고 `Cache-Control: private, no-store`를 붙인다.
- 검증된 이벤트로는 아무것도 하지 않는다. 처리하지 않는 `type`도 200이다.

테스트를 **먼저** `src/app/api/webhooks/polar/route.test.ts`에 작성하고 실패를 확인한 뒤 구현한다. 지어낸 비밀값과 본문으로 직접 서명한다. 최소한 아래를 검사한다:

1. 정상 서명 `subscription.active` → 200, 본문 없음, `Cache-Control: private, no-store`
2. 처리하지 않는 이벤트 `order.created` → 200
3. 서명 틀림 → 403, 비밀값 없음 → 503, 서명은 맞지만 JSON 아님 → 400
4. 1,048,577바이트 본문 → 413 (서명 검증 전에 거절)
5. 검증 함수가 예상 밖의 예외를 던지면 → 500
6. 요청 처리 중 `console.log`·`console.error`가 웹훅 본문이나 비밀값으로 불리지 않음

### 2. 문서와 예시 환경 변수

- `/.env.example`: `POLAR_SERVER=sandbox` 다음 줄에 `POLAR_WEBHOOK_SECRET=`을 추가한다.
- `/docs/ARCHITECTURE.md`:
  - "서버가 하는 일" 표에 `POST /api/webhooks/polar` 행을 추가한다. 종류는 API, 처리 순서는 "서명 확인 → 형식 확인 → 응답. 구독 판정과 저장은 하지 않는다"이다.
  - "서버 전용 환경 변수"에 `POLAR_WEBHOOK_SECRET`(Polar 웹훅 서명 확인용, 운영에는 공개 전까지 넣지 않음)을 추가한다.
  - 폴더 설명 `app/` 줄의 "API 2개"를 실제와 맞게 고친다. 분석, 요약, 카드 수집 예약 작업, Polar 웹훅이다.

## Acceptance Criteria

```bash
npx vitest run src/app/api/webhooks/polar/route.test.ts src/services/billing.webhook.test.ts
npm run lint && npm run build && npm test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - 경로 파일이 Polar 세부 규칙 없이 `services/billing`의 함수만 부르는가? (의존 방향 `app → services`)
   - ADR 기술 스택을 벗어나지 않았는가? (새 의존성 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/7-webhook/index.json`의 1번 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (경로, 응답 코드, 고친 문서 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 이 경로에 `SERVICE_OPEN`, 로그인, 가입 동의 확인을 넣지 마라. 이유: 호출자는 Polar 서버라 사용자 쿠키가 없고, 넣으면 모든 웹훅이 거절된다. 인증은 서명 검증이 맡는다. 사용자가 시작하는 결제의 확인 규칙은 기존 서버 액션에 그대로 있다.
- DB 쓰기, Supabase·Polar API 호출, 구독 판정 변경을 하지 마라. 이유: 이번 범위는 수신·검증이고, ADR의 "구독 상태는 Polar에 매번 묻는다"를 유지한다.
- 서명 검증 로직을 경로 파일에 다시 구현하지 마라. 이유: Polar 코드는 `services/billing`에만 둔다(ARCHITECTURE).
- 웹훅 본문, 헤더, 비밀값을 로그나 응답 본문에 넣지 마라. 이유: 결제 이벤트에 개인정보가 들어 있다.
- `src/proxy.ts`를 고치지 마라. 이유: 쿠키 없는 요청은 세션 갱신 없이 통과하므로 변경이 필요 없다.
- 새 패키지를 설치하지 마라. 이유: ADR의 의존성 최소화.
- `.env*` 실제 파일을 수정하거나 `vercel deploy`를 실행하지 마라. 이유: 로컬 비밀값은 사용자가 관리하고, 이 환경에는 Vercel CLI가 없으며 배포는 사용자 확인 후 따로 한다.
- 기존 테스트를 깨뜨리지 마라.
