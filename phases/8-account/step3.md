# Step 3: transfer-detection

## 읽어야 할 파일

먼저 아래 파일들을 읽고 프로젝트의 아키텍처와 설계 의도를 파악하라:

- `/AGENTS.md`
- `/docs/PRD.md`, `/docs/ARCHITECTURE.md`, `/docs/ADR.md`
- `/src/lib/statement/account.ts`
- `/src/lib/detection.ts`, `/src/lib/detection.test.ts`
- `/src/services/ai.ts`, `/src/services/ai.test.ts`
- `/src/lib/local-classification.ts`

이전 step에서 만들어진 코드를 꼼꼼히 읽고, 설계 의도를 이해한 뒤 작업하라.

## 이 phase에서 정해진 것

사용자가 2026-12-27에 승인한 결정이다. 바꾸지 마라.

- 계좌 명세서(CSV·XLS·XLSX·텍스트 PDF)에서 **지출만** 분석한다. 급여 같은 입금은 저장하지 않고 건수만 화면에 보여준다. 예외로, 체크카드 취소·환불임이 분명한 입금은 음수 지출로 센다.
- 송금 상대의 이름은 브라우저에서 가린다. 체크카드 결제, 공과금, 업체 자동이체처럼 결제로 확인되는 거래만 이름을 남기고 나머지는 `계좌이체`로 바꾼다. 자동이체라도 사람 이름 같거나 애매하면 가린다.
- 카드 대금 출금과 본인 계좌 간 이체는 지출에서 자동으로 빼고 확인 화면에 보여준다. 사용자는 뺀 거래를 다시 넣거나 다른 거래를 직접 뺄 수 있다.
- DB 스키마, 분석 API의 요청 형식, 요금제와 사용 횟수는 바꾸지 않는다.

## 작업

가린 이체와 현금 인출은 서로 다른 거래인데 이름이 같다. 이름이 같다는 이유로 중복 결제나 이상 거래로 표시하면 안 된다. 테스트를 먼저 쓴다.

1. `src/lib/detection.ts`: `isOpaqueAccountLabel(merchant)`인 거래를 모든 탐지(중복 결제, 큰 금액, 구독)와 큰 금액 비교의 중앙값 계산에서 뺀다. 순지출과 카테고리 합계에는 그대로 들어간다.
2. `src/services/ai.ts`의 `classifyMerchants`: 이 이름들은 Claude에 보내는 가맹점 목록과 500개 한도에서 빼고 `{ category: "기타", subscriptionKind: null }`로 둔다. 보낼 가맹점이 0개면 API를 부르지 않고 정상 처리한다. `method` 값은 지금 규칙을 유지한다.
3. 로컬 분류에서도 같은 결과가 나와야 한다.

테스트: 같은 날 같은 금액의 `계좌이체` 두 건과 큰 `계좌이체` 한 건에서 탐지 0건, 같은 조건의 일반 가맹점은 기존대로 탐지, Claude 요청 본문에 `계좌이체`·`현금 인출`이 없음, 이체만 있는 파일은 API 호출 0회, 가맹점과 이체가 섞였을 때 결과 순서와 금액이 그대로임.

## Acceptance Criteria

```bash
npx vitest run src/lib/detection.test.ts src/services/ai.test.ts
npm run lint && npm run build && npm test
```

## 검증 절차

1. 위 AC 커맨드를 실행한다.
2. 아키텍처 체크리스트를 확인한다:
   - 의존 방향이 `app → services → lib → types` 한쪽인가?
   - ADR 기술 스택을 벗어나지 않았는가? (새 의존성 없음)
   - AGENTS.md CRITICAL 규칙을 위반하지 않았는가?
3. 결과에 따라 `phases/8-account/index.json`의 3번 step을 업데이트한다:
   - 성공 → `"status": "completed"`, `"summary": "산출물 한 줄 요약"` (만든 파일, 함수·타입 이름, 다음 step이 알아야 할 결정 포함)
   - 수정 3회 시도 후에도 실패 → `"status": "error"`, `"error_message": "구체적 에러 내용"`
   - 사용자 개입 필요 → `"status": "blocked"`, `"blocked_reason": "구체적 사유"` 후 즉시 중단

## 금지사항

- 가린 이체를 지출 합계에서 빼지 마라. 이유: 월세 같은 실제 지출이 사라진다.
- 모델 이름, 프롬프트, effort를 바꾸지 마라. 이유: 측정한 비용과 정확도가 달라진다.
- 실제 명세서, 실존 인물의 이름, 실제 계좌번호를 코드·테스트·문서·커밋에 넣지 마라. 이유: 공개 저장소다. 지어낸 값만 쓴다.
- `git push`를 하지 마라. 이유: 사용자 확인이 필요하다.
- 기존 테스트를 깨뜨리지 마라.
