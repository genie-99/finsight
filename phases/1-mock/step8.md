# Step 8: upload-ui — 업로드 화면

## 읽어야 할 파일

- `/AGENTS.md`
- `/docs/ARCHITECTURE.md`의 오류 처리 표, 엣지 케이스(파일, 금액)
- `/docs/DESIGN.md`의 화면
- `/src/components/ui/`, `/src/services/config.ts`, `/src/lib/format.ts`
- 시안 캡처: `/.design/upload-1-file.jpg`, `/.design/upload-2-columns.jpg`, `/.design/upload-3-confirm.jpg`

이전 step에서 만든 코드를 읽고 설계 의도를 이해한 뒤 작업하라.

## 작업

`/upload`에 파일 고르기 → 열 고르기 → 확인 → 분석 중 → 대시보드 흐름을 만든다. 조각은 `src/components/upload/`에 둔다. 공개가 꺼져 있으면 `/sample`로 보낸다.

1. **`src/lib/upload-flow.ts`:** 화면 상태와 전환만 다루는 순수 함수. 테스트를 먼저 쓴다.

```ts
export type UploadState =
  | { step: "file"; error: UploadError | null }
  | { step: "columns"; sample: UploadSample }
  | { step: "confirm"; sample: UploadSample }
  | { step: "analyzing" };
export function uploadReducer(state: UploadState, action: UploadAction): UploadState;
```

   카드사를 아는 파일은 열 고르기를 건너뛴다. 날짜, 가맹점, 금액 열을 모두 다르게 골라야 다음으로 간다. "다른 파일"은 처음으로 돌아간다.
2. **예시 파일 4개(mock 전용):** 자동 인식, 열 직접 선택, 비밀번호 걸린 파일, 일부 행을 못 읽은 파일. 오류 문구는 `ARCHITECTURE.md`의 표를 그대로 쓴다.
3. **파일 고르기 영역:** 모양만 두고 `disabled`로 한다. "미리보기에서는 파일을 읽지 않아요. 아래 예시로 눌러보세요."를 적는다.
4. **확인 화면:** 카드 별칭 입력, 기간(시작일과 종료일), 거래 수, 결제 합계, 환불, 기간 밖이라 뺀 건수와 금액, "카드번호와 이용자 이름은 보내지 않아요."
5. **분석 중:** 1.5초 뒤 `/dashboard`로 간다. 화면 변화를 스크린 리더에도 알린다(`aria-live`).

## Acceptance Criteria

```bash
npm run lint
npm run build
npm run test
```

## 검증 절차

1. 위 커맨드를 모두 실행한다. 환경 변수와 키가 없어도 통과해야 한다.
2. `ARCHITECTURE.md`의 폴더와 의존 방향, `ADR.md`의 기술 선택, `AGENTS.md`의 CRITICAL 규칙을 지켰는지 확인한다.
3. `phases/1-mock/index.json`의 step 8을 업데이트한다.
   - 성공 → `"status": "completed"`, `"summary": "만든 파일과 핵심 결정 한 줄"`
   - 3회 고쳐도 실패 → `"status": "error"`, `"error_message": "구체적 에러"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 파일 입력에서 파일을 읽거나 서버로 보내지 마라. 이유: 개인정보 가리기가 아직 없어 실제 명세서가 새어 나갈 수 있다.
- `/api/analyses`를 만들지 마라. 이유: `3-backend`의 범위다.
- 배포하지 마라. 이유: 배포는 step 10에서만 한다. `AGENTS.md`의 "각 단계"는 로드맵 단계이고 이 step이 아니다.
- `git push`를 하지 마라. 이유: 사용자가 확인한 뒤에만 한다.
- `.env`를 읽거나 실제 카드 명세서를 열지 마라. 이유: 키와 거래 내역이 외부로 나간다.
- 기존 테스트를 깨뜨리거나 지우지 마라. 이유: 이전 step의 계약이다.
