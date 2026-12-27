# Step 10: preview-deploy — 첫 미리보기 배포

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/ROADMAP.md`의 배포
- `/vercel.json`, `/.vercelignore`, `/.gitignore`

이전 step에서 만든 코드를 읽고 설계 의도를 이해한 뒤 작업하라.

## 작업

mock을 Vercel 미리보기로 올린다. 이 phase에서 배포하는 step은 여기뿐이다. 명령은 `npx --yes vercel@latest`로 실행하고 입력을 기다리지 않게 `</dev/null`을 붙인다.

1. **로그인 확인:** `whoami`가 실패하거나 로그인 링크가 나오면 진행하지 말고 `blocked`로 끝낸다. 사유는 "터미널에서 `npx vercel login`을 실행해 주세요."
2. **프로젝트 연결:** `.vercel/project.json`이 없으면 `finsight` 프로젝트를 만들고 연결한다. 같은 이름의 프로젝트가 이미 있으면 덮어쓰지 말고 `blocked`로 끝낸다. GitHub 저장소는 연결하지 않는다.
3. **빈 화면으로 첫 배포:** 프로젝트에 배포가 하나도 없을 때만 한다.
   - 이유: Vercel은 새 프로젝트의 첫 배포를 `--target=preview`를 붙여도 항상 운영으로 올리고, 운영 주소는 누구나 볼 수 있다.
   - 저장소 밖 임시 폴더에 `index.html`("준비 중이에요." 한 줄, `noindex`, 서비스 설명 없음), `{"framework": null}`만 든 `vercel.json`, `.vercel/project.json` 사본을 두고 그 폴더를 배포한다.
4. **올라갈 파일 검사:** `.env*`, `.design/`, CSV, 엑셀이 `.vercelignore`에 있는지 확인한다.
5. **mock 배포:** 저장소에서 `deploy --yes --target=preview --env SERVICE_OPEN=true`. 이 값은 이 미리보기에만 적용된다.
6. **확인**
   - `inspect`로 대상이 preview인지 본다.
   - 로그인하지 않은 `curl`로 미리보기 주소를 열어 200이 아닌지 확인한다. 200이면 누구나 볼 수 있다는 뜻이니 `blocked`로 끝내고 알린다.
   - 운영 주소에는 "준비 중이에요."만 보여야 한다.
7. 미리보기 주소는 `.vercel/preview-url.txt`에만 적는다. 커밋되는 파일과 `summary`에는 적지 않는다.
8. `docs/ROADMAP.md`의 0단계와 1단계 상태를 "완료"로 바꾼다.

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
test -s .vercel/preview-url.txt && git check-ignore .vercel/preview-url.txt
```

## 검증 절차

1. 위 커맨드를 모두 실행한다. 환경 변수와 키가 없어도 통과해야 한다.
2. `ARCHITECTURE.md`의 폴더와 의존 방향, `ADR.md`의 기술 선택, `AGENTS.md`의 CRITICAL 규칙을 지켰는지 확인한다.
3. `phases/1-mock/index.json`의 step 10을 업데이트한다.
   - 성공 → `"status": "completed"`, `"summary": "만든 파일과 핵심 결정 한 줄"`
   - 3회 고쳐도 실패 → `"status": "error"`, `"error_message": "구체적 에러"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- `--prod`를 쓰지 마라. 이유: 서비스 이름과 Vercel Pro가 아직 정해지지 않았다.
- `vercel env add`로 `SERVICE_OPEN`을 저장하지 마라. 이유: 운영 환경에서 켜질 수 있다.
- 배포 보호를 끄거나 도메인을 연결하지 마라. 이유: mock이 공개된다.
- `git push`를 하지 마라. 이유: 사용자가 확인한 뒤에만 한다.
- `.env`를 읽거나 실제 카드 명세서를 열지 마라. 이유: 키와 거래 내역이 외부로 나간다.
- 기존 테스트를 깨뜨리거나 지우지 마라. 이유: 이전 step의 계약이다.
