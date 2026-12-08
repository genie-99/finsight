# Step 2: ui-kit — 공통 화면 조각

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/DESIGN.md` 전체
- `/src/app/globals.css`, `/src/app/layout.tsx`, `/src/lib/site.ts`
- 시안 캡처: `/.design/landing-1.jpg`, `/.design/dashboard-pro-1.jpg`, `/.design/settings-1.jpg`, `/.design/dashboard-free-mobile-1.jpg`

이전 step에서 만든 코드를 읽고 설계 의도를 이해한 뒤 작업하라.

## 작업

모든 화면이 함께 쓰는 조각을 `src/components/ui/`에 만든다. 값만 받아 그리고, 서버나 환경 변수를 모른다.

| 파일 | 내용 |
|---|---|
| `button.tsx` | `Button`, `ButtonLink`. `variant`는 `primary`·`secondary`·`secondaryOnDark`, `size`는 `md`·`sm`. 알약 모양, 누를 때 `scale(0.95)` 120ms |
| `card.tsx` | 흰 배경, 테두리 1px, 모서리 18px, 안쪽 24px, 그림자 없음 |
| `section.tsx` | `tone`은 `white`·`gray`·`dark`. 화면 너비를 채우고 위아래 80px |
| `split-title.tsx` | `lead`는 진하게, `rest`는 보조 색. `level`로 h1·h2를 고른다 |
| `top-nav.tsx` | 검은 메뉴 44px. 로그인 전은 샘플·요금·로그인, 로그인 후는 대시보드·올리기·설정. `signedIn`을 값으로 받는다 |
| `page-bar.tsx` | 화면 제목과 버튼 줄 52px, 스크롤해도 고정, 불투명 배경 |
| `site-footer.tsx` | 사업자 정보 자리, 이용약관, 개인정보 처리방침, 샘플, 문의 이메일. 정해지지 않은 값은 "공개 전 입력" |
| `icons.tsx` | 자물쇠, 파일, 경고만. SVG 인라인, `currentColor`, 장식이면 `aria-hidden` |

- 테스트는 `react-dom/server`의 `renderToStaticMarkup`으로 쓴다. 태그, 글자, 링크 주소, 접근성 속성을 확인하고 클래스 이름은 확인하지 않는다.
- 휴대폰에서 누르는 영역은 44px 이상이어야 한다. `size="sm"` 버튼도 보이는 크기와 별개로 누르는 영역을 확보한다.
- 요금제 이름은 화면에서 "무료"와 "프로"로 쓴다. 시안의 "Free"와 "Pro"를 따라 쓰지 마라.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 커맨드를 모두 실행한다. 환경 변수와 키가 없어도 통과해야 한다.
2. `ARCHITECTURE.md`의 폴더와 의존 방향, `ADR.md`의 기술 선택, `AGENTS.md`의 CRITICAL 규칙을 지켰는지 확인한다.
3. `phases/1-mock/index.json`의 step 2을 업데이트한다.
   - 성공 → `"status": "completed"`, `"summary": "만든 파일과 핵심 결정 한 줄"`
   - 3회 고쳐도 실패 → `"status": "error"`, `"error_message": "구체적 에러"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- jsdom, Testing Library, UI 라이브러리를 설치하지 마라. 이유: `ADR.md`가 의존성을 최소로 정했다.
- `backdrop-filter`를 쓰지 마라. 이유: 시안에는 있지만 `DESIGN.md`가 금지했다.
- 배포하지 마라. 이유: 배포는 step 10에서만 한다. `AGENTS.md`의 "각 단계"는 로드맵 단계이고 이 step이 아니다.
- `git push`를 하지 마라. 이유: 사용자가 확인한 뒤에만 한다.
- `.env`를 읽거나 실제 카드 명세서를 열지 마라. 이유: 키와 거래 내역이 외부로 나간다.
- 기존 테스트를 깨뜨리거나 지우지 마라. 이유: 이전 step의 계약이다.
