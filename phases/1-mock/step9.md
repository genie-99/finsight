# Step 9: screen-check — 전체 화면 확인

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DESIGN.md` 전체
- `/src/app/`, `/src/components/`
- 시안 캡처: `/.design/*.jpg` 전부

이전 step에서 만든 코드를 읽고 설계 의도를 이해한 뒤 작업하라.

## 작업

만든 화면을 실제 브라우저로 열어 시안, 문서와 비교하고 어긋난 곳을 고친다. 새 기능은 넣지 않는다.

1. Playwright는 저장소 밖 임시 폴더(`mktemp -d`)에 설치하고 이미 설치된 Chrome(`channel: "chrome"`)을 쓴다. 저장소의 `package.json`은 바꾸지 않는다.
2. `npm run build` 후 `SERVICE_OPEN=true`로 서버를 띄워 아래 주소를 너비 375px과 1440px로 찍고 `.design/actual/`에 저장한다.
   `/`, `/sample`, `/login`, `/consent`, `/upload`(단계마다), `/dashboard`, `/dashboard?plan=pro`, `/settings`, `/settings?plan=pro`, `/terms`, `/privacy`
3. `SERVICE_OPEN` 없이 `/`, `/login`, `/settings`도 찍는다.
4. 자동으로 확인할 것
   - 모든 화면에서 `document.documentElement.scrollWidth <= window.innerWidth`
   - 375px에서 누를 수 있는 요소의 높이가 44px 이상(문장 속 링크는 제외)
   - 콘솔 오류 0건, 우리 서버가 아닌 주소로 나가는 요청 0건
   - 랜딩 → 로그인 → 가입 동의 → 업로드 → 무료 대시보드 → 프로 대시보드를 클릭만으로 끝까지 간다. 동의와 업로드는 키보드만으로도 된다.
5. 찍은 화면을 직접 보고 시안과 비교한다. 여백, 글자 크기, 정렬, 한글 줄바꿈을 본다. 시안과 `DESIGN.md`가 다르면 `DESIGN.md`를 따른다.
6. 화면의 글을 훑어 영어 문장, 느낌표, 이모지, "Free"·"Pro" 표기가 남아 있으면 고친다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
git diff --exit-code HEAD -- package.json package-lock.json   # 패키지 변경 없음
```

## 검증 절차

1. 위 커맨드를 모두 실행한다. 환경 변수와 키가 없어도 통과해야 한다.
2. `ARCHITECTURE.md`의 폴더와 의존 방향, `ADR.md`의 기술 선택, `AGENTS.md`의 CRITICAL 규칙을 지켰는지 확인한다.
- 띄운 서버와 Chrome이 남아 있지 않은지 확인한다.
- `summary`에 고친 내용과 남은 차이를 적는다.
3. `phases/1-mock/index.json`의 step 9을 업데이트한다.
   - 성공 → `"status": "completed"`, `"summary": "만든 파일과 핵심 결정 한 줄"`
   - 3회 고쳐도 실패 → `"status": "error"`, `"error_message": "구체적 에러"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 캡처 이미지를 커밋하지 마라. 이유: 시안은 공개하지 않는다. `.design/`은 `.gitignore`에 있다.
- 배포하지 마라. 이유: 배포는 step 10에서만 한다. `AGENTS.md`의 "각 단계"는 로드맵 단계이고 이 step이 아니다.
- `git push`를 하지 마라. 이유: 사용자가 확인한 뒤에만 한다.
- `.env`를 읽거나 실제 카드 명세서를 열지 마라. 이유: 키와 거래 내역이 외부로 나간다.
- 기존 테스트를 깨뜨리거나 지우지 마라. 이유: 이전 step의 계약이다.
