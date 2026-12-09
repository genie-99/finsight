# Step 0: webhook-verify

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md` (서버가 하는 일, 보안, 서버 전용 환경 변수)
- `/docs/ADR.md` ("구독 상태는 Polar에 매번 묻는다" 결정)
- `/src/services/billing.ts` (Polar 연결 코드. `BillingError`와 `errors` 표)
- `/src/services/billing.test.ts` (`server-only`와 환경 변수를 다루는 테스트 방식)
- `/src/app/api/cron/card-sync/route.ts` (`timingSafeEqual` 사용 예)

기존 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 배경

Polar가 보내는 웹훅을 받을 준비를 한다. 이번 phase의 웹훅은 **수신과 서명 검증만** 한다. 구독 판정은 지금처럼 요청마다 Polar API에 묻고, 웹훅 내용은 저장하지 않는다. 이 step은 `src/services/billing.ts`에 서명 검증 함수만 추가한다. 받는 경로는 다음 step에서 만든다.

Polar 웹훅 서명 규칙(Polar 문서 기준):

- 요청 헤더 `webhook-id`, `webhook-timestamp`(유닉스 초), `webhook-signature`가 온다.
- 서명 대상은 `` `${webhook-id}.${webhook-timestamp}.${원본 본문}` `` 문자열이다. HMAC-SHA256 결과를 base64로 인코딩한다.
- `webhook-signature`는 공백으로 구분된 `v1,<base64>` 항목 여러 개일 수 있다. 하나라도 맞으면 통과다. `v1`이 아닌 항목은 무시한다.
- HMAC 키는 비밀값을 만든 시점에 따라 두 가지다. 둘 다 시도하고 하나라도 맞으면 통과한다.
  1. Standard Webhooks 방식(2026-09-08 이후 발급): 비밀값에서 `whsec_` 접두사가 있으면 떼고 나머지를 base64 디코딩한 바이트. 디코딩이 안 되면 이 후보는 건너뛴다.
  2. 예전 Polar 방식(이전 발급, `polar webhook listen`이 출력하는 비밀값 포함): 비밀값 문자열 전체(`whsec_` 포함)의 UTF-8 바이트.
- 본문은 JSON 객체이고 `type`(문자열)과 `data`(객체)를 가진다.

## 작업

`src/services/billing.ts`에 아래를 추가한다.

```ts
// errors 표에 추가
invalid_signature: [403, ...],
invalid_payload: [400, ...],

export type PolarWebhookEvent = { id: string; type: string };

/** 서명과 형식을 확인한 웹훅의 id와 type만 돌려준다. 실패하면 BillingError를 던진다. */
export function verifyPolarWebhook(body: string, headers: Headers, now?: number): PolarWebhookEvent;
```

반드시 지킬 규칙:

- 비밀값은 `process.env.POLAR_WEBHOOK_SECRET`을 **호출할 때** 읽고 `trim()`한다. 없거나 비어 있으면 `BillingError("unconfigured")`(503)를 던진다.
- 세 헤더 중 하나라도 없거나, 타임스탬프가 정수 초가 아니거나, `now`(기본 `Date.now()`)와 5분(300초)을 넘게 차이 나면(과거·미래 모두) `invalid_signature`.
- 서명 비교는 길이가 같은 버퍼끼리 `node:crypto`의 `timingSafeEqual`로 한다. 길이가 다르면 비교하지 않고 불일치로 본다.
- 서명이 맞은 뒤에만 본문을 JSON으로 읽는다. JSON이 아니거나 `type`이 빈 문자열이거나 `data`가 객체가 아니면 `invalid_payload`. 확인은 Zod로 한다.
- 돌려주는 값은 `{ id: webhook-id 헤더 값, type }`뿐이다. `data`는 돌려주지도 보관하지도 않는다.
- 함수는 동기 함수이고 네트워크·DB를 부르지 않는다.

테스트는 **먼저** `src/services/billing.webhook.test.ts`에 작성하고 실패를 확인한 뒤 구현한다. 테스트 안에서 `node:crypto`로 직접 서명을 만든다. 비밀값과 본문은 지어낸 값만 쓴다. 최소한 아래 경우를 검사한다:

1. Standard Webhooks 비밀값(`whsec_` + base64)으로 서명한 정상 요청 → `{ id, type }`
2. 예전 방식(비밀값 문자열 UTF-8 바이트)으로 서명한 정상 요청 → 통과
3. 접두사 없는 비밀값(`polar webhook listen` 형식의 임의 문자열)으로 예전 방식 서명 → 통과
4. 서명 헤더에 틀린 항목과 맞는 항목이 함께 있음 → 통과
5. 본문 한 글자 변조, 틀린 비밀값, `v1` 아닌 버전만 있음 → `invalid_signature`
6. 헤더 하나씩 누락 → `invalid_signature`
7. 타임스탬프 301초 과거·301초 미래 → `invalid_signature`, 299초는 통과
8. 비밀값 없음·공백뿐 → `unconfigured`
9. 서명은 맞지만 JSON 아님, `type` 없음, `data`가 배열 → `invalid_payload`
10. 결과 객체에 `data`의 내용이 들어 있지 않음

## Acceptance Criteria

```bash
npx vitest run src/services/billing.webhook.test.ts
npm run lint && npm run build && npm test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - Polar 관련 코드가 `src/services/billing.ts`에만 있는가?
   - ADR 기술 스택을 벗어나지 않았는가? (새 의존성 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/7-webhook/index.json`의 0번 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (함수 이름, 오류 종류, 테스트 파일 경로 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `@polar-sh/sdk`, `@polar-sh/nextjs`, `standardwebhooks`, `svix` 같은 새 패키지를 설치하지 마라. 이유: ADR이 의존성 최소화를 정했고, 서명 검증은 `node:crypto`로 충분하다.
- 웹훅 본문, 헤더, 비밀값, 계산한 서명을 `console`에 출력하거나 오류 메시지에 넣지 마라. 이유: 결제 이벤트에는 이메일 같은 개인정보가 들어 있고, AGENTS.md가 로그에 개인정보를 남기지 못하게 한다.
- 실제 Polar 토큰·웹훅 비밀값을 코드, 테스트, 커밋에 넣지 마라. 이유: 공개 저장소다.
- 구독 판정(`planOf`, `readMemberBilling` 등)과 기존 Polar API 호출 코드를 바꾸지 마라. 이유: ADR의 "구독 상태는 Polar에 매번 묻는다"를 유지한다.
- 받는 경로(`src/app/api/webhooks/...`)나 문서를 만들지 마라. 이유: 다음 step의 범위다.
- `.env*` 파일을 수정하지 마라. 이유: 로컬 비밀값은 사용자가 관리한다.
- 기존 테스트를 깨뜨리지 마라.
