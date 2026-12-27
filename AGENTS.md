# 프로젝트: Finsight

카드 명세서나 계좌 명세서(CSV·엑셀·PDF)를 올리면 어디에 돈을 썼고 어디서 새는지 보여주는 유료 구독 웹 서비스.
기준 문서는 `docs/`다. 제품은 `PRD.md`, 구조와 규칙은 `ARCHITECTURE.md`, 결정은 `ADR.md`, 화면은 `DESIGN.md`, 개발 순서와 배포는 `ROADMAP.md`를 따른다.

## 기술 스택
- Next.js 16 (App Router, `src/`), React 19, TypeScript strict
- Tailwind CSS 4, Pretendard, 직접 그린 SVG/CSS 차트
- Papa Parse, SheetJS, Zod, Vitest
- Supabase (Google·카카오 로그인, Postgres), Claude (Free는 `claude-sonnet-5-5`, Pro는 `claude-opus-5-5`), Polar, Vercel

## 아키텍처 규칙
- CRITICAL: 이 저장소는 공개다. API 키, 실제 거래 내역, 개인정보를 코드·테스트·커밋에 넣지 마라. 테스트 데이터는 지어낸 값만 쓴다.
- CRITICAL: 외부 서비스(Supabase, Claude, Polar)는 서버에서만 부른다. `src/services/` 파일은 `import "server-only"`로 시작한다.
- CRITICAL: 사용자 ID는 서버 세션에서만 얻는다. 업로드, AI, 결제는 실행 전에 `SERVICE_OPEN`, 로그인, 가입 동의를 확인하고 AI는 사용 횟수도 확인한다.
- CRITICAL: 명세서 원본, 이용자 이름, 송금 상대 이름, 카드번호, 계좌번호를 서버나 AI로 보내지 마라.
- CRITICAL: `SUPABASE_SECRET_KEY`는 탈퇴에만 쓴다.
- CRITICAL: `docs/PRD.md`의 공개 조건을 채우고 사용자가 확인하기 전에는 운영 환경의 `SERVICE_OPEN`을 켜지 마라.
- CRITICAL: 금액 계산과 탐지는 코드가 한다. AI는 가맹점 분류와 문장 작성만 한다.
- CRITICAL: Pro 내용은 서버에서 뺀 뒤 화면에 보낸다. Pro 요약은 월별로 DB에만 저장하고 데이터 삭제 때 함께 지운다.
- 의존 방향은 `app → services → lib → types` 한쪽이다.
- 환경 변수는 요청 시점에 읽는다. 키가 없어도 빌드되고, 키가 없는 기능은 mock으로 동작해야 한다.
- 거래 내용과 AI 요청을 로그에 남기지 않는다.

## 개발 프로세스
- CRITICAL: 새 기능 구현 시 반드시 테스트를 먼저 작성하고, 테스트가 통과하는 구현을 작성할 것 (TDD). 테스트 파일이 없으면 훅이 구현 파일 작성을 막는다.
- 각 단계는 lint, build, test를 모두 통과해야 끝난다. 통과하면 `docs/ROADMAP.md`의 배포 규칙대로 Vercel CLI로 배포한다.
- `git push`는 사용자에게 확인받은 뒤에만 한다.
- 커밋 메시지는 conventional commits 형식을 따를 것 (feat:, fix:, docs:, refactor:)

## 명령어
npm run dev      # 개발 서버
npm run build    # 프로덕션 빌드
npm run lint     # ESLint
npm run test     # 테스트

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
