# Step 0: project-setup — 프로젝트 골격과 디자인 토큰

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 폴더, 환경 변수
- `/docs/ADR.md`의 기술 선택
- `/docs/DESIGN.md`의 색상, 타이포그래피, 레이아웃
- 예전 골격: `git show feat-0-mvp:package.json`처럼 본다. 대상은 `package.json`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `src/app/layout.tsx`, `src/app/globals.css`, `src/lib/format.ts`, `src/lib/format.test.ts`

## 작업

Next.js 앱이 빌드되고 테스트가 도는 최소 골격을 만든다. 예전 골격에서 설정 파일은 검토해서 다시 쓰고, 색과 화면은 `DESIGN.md`로 새로 쓴다.

1. **설정 파일:** `package.json`(name `finsight`, private), `tsconfig.json`(strict, `@/*` → `src/*`), `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `vitest.config.ts`
   - `create-next-app`을 쓰지 말고 파일을 직접 만든다. 이유: 폴더가 비어 있지 않아 실행이 거부된다.
   - 스크립트: `dev`=`next dev`, `build`=`next build`, `lint`=`eslint .`, `test`=`vitest run`
   - 패키지: next 16, react 19, react-dom 19, tailwindcss 4, @tailwindcss/postcss, pretendard, zod, server-only. 개발용은 typescript, eslint, eslint-config-next, vitest, @types/node, @types/react, @types/react-dom
   - Vitest는 node 환경에서 `src/**/*.test.{ts,tsx}`를 돌린다. `@`와 `server-only`(패키지의 빈 모듈 `empty.js`) alias를 둔다. 이유: `server-only`는 테스트에서 import하면 예외를 던진다.
2. **`vercel.json`:** `framework`는 `nextjs`, `regions`는 `["icn1"]`
3. **`.vercelignore`:** `.gitignore`의 모든 항목에 더해 `docs/`, `phases/`, `scripts/`, `.claude/`, `.codex/`를 넣는다. 이유: 이 파일이 있으면 Vercel이 `.gitignore`를 보지 않을 수 있다.
4. **`.env.example`:** `ARCHITECTURE.md`의 환경 변수 8개 이름. `POLAR_SERVER=sandbox`만 채우고 나머지는 비운다.
5. **`src/app/globals.css`:** `DESIGN.md`의 색, 글자 크기, 모서리, 간격을 Tailwind 4 `@theme` 토큰으로 정의한다. 토큰 이름은 용도로 짓는다(예: `--color-ink`, `--color-ink-muted`, `--color-accent`, `--color-section-dark`). 본문 줄 간격 1.6, `word-break: keep-all`, 2px 포커스 테두리, 움직임 줄이기 설정도 여기서 처리한다.
6. **`src/app/layout.tsx`:** `<html lang="ko">`, npm 패키지의 Pretendard. 임시 `src/app/page.tsx`는 서비스 이름만 보여준다.
7. **`src/lib/site.ts`:** `SERVICE_NAME = "Finsight"`. 화면의 서비스 이름은 모두 여기서 가져온다. 이유: 공개 전에 이름이 바뀐다.
8. **`src/lib/format.ts`:** 테스트를 먼저 쓴다.

```ts
formatKrw(12300)            // "12,300원", 음수는 "−50,000원" (U+2212)
formatManKrw(1234300)       // "123만" (추이 막대 전용, 만 원 미만 버림)
formatMonth("2026-11")      // "11월"
formatYearMonth("2026-11")  // "2026년 11월"
formatDate("2026-12-08")    // "2026년 12월 8일"
formatMonthDay("2026-11-09") // "11월 9일"
```

날짜 함수는 문자열을 잘라서 만든다. `Date`로 바꾸지 마라. 이유: 서버 시간대에 따라 하루가 밀린다.

9. `docs/ROADMAP.md`의 0단계와 1단계 상태를 "진행 중"으로 바꾼다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
git check-ignore .env .design/login.jpg .vercel   # 세 줄이 모두 나와야 함
```

## 검증 절차

1. 위 커맨드를 모두 실행한다. 환경 변수와 키가 없어도 통과해야 한다.
2. `ARCHITECTURE.md`의 폴더와 의존 방향, `ADR.md`의 기술 선택, `AGENTS.md`의 CRITICAL 규칙을 지켰는지 확인한다.
3. `phases/1-mock/index.json`의 step 0을 업데이트한다.
   - 성공 → `"status": "completed"`, `"summary": "만든 파일과 핵심 결정 한 줄"`
   - 3회 고쳐도 실패 → `"status": "error"`, `"error_message": "구체적 에러"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 이후 step의 패키지(Papa Parse, SheetJS, Supabase, Anthropic, Polar)를 설치하지 마라. 이유: 이 phase에서 쓰지 않는다.
- Google Fonts나 외부 글꼴 주소를 쓰지 마라. 이유: 빌드가 네트워크에 의존하고 방문자의 IP가 외부로 간다.
- 배포하지 마라. 이유: 배포는 step 10에서만 한다. `AGENTS.md`의 "각 단계"는 로드맵 단계이고 이 step이 아니다.
- `git push`를 하지 마라. 이유: 사용자가 확인한 뒤에만 한다.
- `.env`를 읽거나 실제 카드 명세서를 열지 마라. 이유: 키와 거래 내역이 외부로 나간다.
- 기존 테스트를 깨뜨리거나 지우지 마라. 이유: 이전 step의 계약이다.
