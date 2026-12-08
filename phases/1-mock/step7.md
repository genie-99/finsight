# Step 7: account-pages — 로그인, 가입 동의, 설정

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 "서버가 하는 일", 오류 처리 표, 안내 문구
- `/docs/DESIGN.md`의 컴포넌트(동의, 구독 취소와 탈퇴)
- `/src/components/ui/`, `/src/services/config.ts`, `/src/lib/sample-dashboard.ts`
- 시안 캡처: `/.design/login.jpg`, `/.design/consent.jpg`, `/.design/settings-1.jpg`, `/.design/settings-2.jpg`, `/.design/settings-free.jpg`

이전 step에서 만든 코드를 읽고 설계 의도를 이해한 뒤 작업하라.

## 작업

조각은 `src/components/account/`에 둔다. 실제 동작은 없고 화면 이동만 된다. 테스트를 먼저 쓴다.

1. **`/login`:** 480px 카드. Google과 카카오 버튼은 mock에서 링크다. 공개가 켜져 있으면 `/consent`, 꺼져 있으면 `/settings`로 간다. "전에 쓰던 방법으로 로그인해 주세요."와 카카오톡 안내 문구를 넣는다.
2. **`/consent`:** 공개가 꺼져 있으면 `/sample`로 보낸다.
   - 필수 항목 4개: 만 19세 이상, 이용약관, 개인정보 수집·이용, 개인정보 해외 이전. 각각 따로 체크하고 미리 체크하지 않는다. "모두 동의해요"를 함께 둔다.
   - 해외 이전은 받는 곳, 항목, 목적, 보관 기간을 화면에서 펼쳐 볼 수 있게 한다. 항목은 "가맹점 이름, 지출 집계와 절약 후보"다.
   - 4개를 모두 체크해야 버튼이 켜지고 `/upload`로 간다. 판단은 `src/lib/consent.ts`의 `allRequiredAgreed(checked)`가 한다.
   - 진짜 `<input type="checkbox">`를 쓴다. 동의하지 않으면 이용할 수 없다는 안내와 나가기 링크를 둔다.
3. **`/settings`:** 공개 여부와 상관없이 열린다. 꺼져 있으면 "지금은 구독 취소, 데이터 삭제, 탈퇴만 할 수 있어요."를 보여준다. `?plan=pro`로 프로 화면을 본다.
   - 계정, 요금제, 이번 달 사용, 데이터, 탈퇴 카드
   - 이메일은 `sample@example.com`을 쓴다.
   - 구독 취소, 데이터 삭제, 탈퇴 버튼은 mock에서 `disabled`로 두고 "미리보기에서는 동작하지 않아요."를 적는다. 데이터 삭제 안내 문구는 `ARCHITECTURE.md`를 따른다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 커맨드를 모두 실행한다. 환경 변수와 키가 없어도 통과해야 한다.
2. `ARCHITECTURE.md`의 폴더와 의존 방향, `ADR.md`의 기술 선택, `AGENTS.md`의 CRITICAL 규칙을 지켰는지 확인한다.
3. `phases/1-mock/index.json`의 step 7을 업데이트한다.
   - 성공 → `"status": "completed"`, `"summary": "만든 파일과 핵심 결정 한 줄"`
   - 3회 고쳐도 실패 → `"status": "error"`, `"error_message": "구체적 에러"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 이메일·비밀번호 입력 칸을 만들지 마라. 이유: Google과 카카오 로그인만 쓴다.
- 동의 여부를 쿠키나 브라우저 저장소에 저장하지 마라. 이유: 동의 기록은 `3-backend`에서 DB에 남긴다.
- 배포하지 마라. 이유: 배포는 step 10에서만 한다. `AGENTS.md`의 "각 단계"는 로드맵 단계이고 이 step이 아니다.
- `git push`를 하지 마라. 이유: 사용자가 확인한 뒤에만 한다.
- `.env`를 읽거나 실제 카드 명세서를 열지 마라. 이유: 키와 거래 내역이 외부로 나간다.
- 기존 테스트를 깨뜨리거나 지우지 마라. 이유: 이전 step의 계약이다.
