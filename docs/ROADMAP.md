# 개발 순서와 배포

공개 조건과 완료 기준은 `PRD.md`에 있다.

## 개발 순서

| # | 단계 | 상태 |
|---|---|---|
| 0 | 프로젝트 골격과 mock 화면, **첫 배포** | 완료 |
| 1 | 타입 | 완료 |
| 2 | 개인정보 가리기 | 완료 |
| 3 | 카드 명세서 읽기 (CSV, 엑셀, 텍스트 PDF) | 합성 파일 검증 완료. 카드사별 원본 합계 대조 대기 |
| 4 | 통계와 탐지 | 완료 |
| 5 | DB, Google·카카오 로그인, 가입 동의 | 개발 DB·가입 동의와 미리보기의 Google 로그인 확인. 카카오 실제 로그인 대기 |
| 6 | Polar 결제 (샌드박스) | 완료 · Vercel 미리보기에서 월 6,900원 모의 결제, 주문·구독 발행, Pro 전환과 기간 말 해지 예약을 확인했다. 별도 0원 시험 구독에서 즉시 해지와 Free 복귀를 확인했다. |
| 7 | 사용 횟수, AI 분류·요약과 저장, 비용 측정 | 완료 · 보호된 미리보기에서 Pro 요약 저장 확인. 별도 Preview에서 Free·Pro 분류와 Pro 요약을 실호출해 [사용량과 비용](#ai-cost)을 기록했다. |
| 8 | 대시보드와 샘플 | 완료 · 회원 월 전환과 합성 거래 순지출 검증, 보호된 미리보기 배포 |
| 9 | 업로드 화면과 랜딩 | 완료 · 모바일 CSV와 데스크톱 XLSX 업로드 검증, 보호된 미리보기 배포 |
| 10 | 설정, 데이터 삭제, 탈퇴, 약관·처리방침, 보안 헤더 | 완료 · 가상 카드 해제와 공개 중단 시 계정 관리 검증, 보호된 미리보기 배포. 약관·처리방침 법률 검토 대기 |
| `8-account` | 계좌 명세서 지출 분석 (CSV·XLS·XLSX·텍스트 PDF) | 완료 · 합성 파일 검증과 보호된 미리보기 배포. 은행별 원본 출금 합계 대조와 법률 검토 대기 |
| `9-calendar` | 날짜별 달력, 빠진 카드 안내, 무료 업로드 월 2회 | 완료 · 합성 파일 검증과 보호된 미리보기 배포 |
| 11 | 공개 조건 확인 후 실제 업로드와 결제 열기 | 보류 · 공개 조건 충족 근거와 사용자 확인 대기 |

개발을 시작하면 해당 단계의 상태를 ‘진행 중’으로, 검증과 배포를 마치면 ‘완료’로 표시한다.

하네스(`scripts/execute.py`)는 개발 phase를 순서대로 실행하고 외부 실증 결과를 별도로 기록한다. 11단계는 사용자가 직접 한다.

| phase | 로드맵 단계 | 먼저 필요한 것 |
|---|---|---|
| `1-mock` | 0, 1 | `vercel login` |
| `2-core` | 2, 3, 4 | 합성 명세서로 구현 후 실제 카드사 4곳은 5-verification에서 대조 |
| `3-backend` | 5, 6, 7 | 개발용 Supabase, Google·카카오 앱, Polar 샌드박스, Anthropic 키 |
| `4-connect` | 8, 9, 10 및 카드 자동 연결·정기 수집 | 2-core, 3-backend |
| `5-verification` | 실제 카드사·로그인·결제·AI 실증과 11단계 공개 조건 점검 | 사용 권한이 있는 개발 프로젝트와 카드 데이터 제휴사의 테스트 환경 |
| `6-pdf` | 카드사 텍스트 PDF 읽기와 브라우저 내 비밀번호 처리 | 기존 명세서 읽기와 회원 업로드 |
| `8-account` | 계좌 명세서의 지출 분석 | `6-pdf`, 2026-12-27 사용자 승인 |

- `1-mock`은 타입을 화면보다 먼저 만든다. mock 화면을 버리지 않고 `4-connect`에서 실제 데이터에 연결한다.
- 구현은 Codex가 추론 강도 `xhigh`로 한다. step 하나가 60분을 넘기면 중단하고 다시 시도한다.
- **실제 카드·계좌 명세서는 Codex나 Claude 같은 AI 도구로 열지 않는다.** 거래 내역이 외부로 가기 때문이다. 열 이름과 지어낸 행으로 개발하고, 카드 이용 합계와 계좌 출금 합계는 소유자가 로컬에서 원본과 대조한다.
- 2026-12-08에는 `feat-0-mvp` 브랜치의 골격, 타입, 개인정보 가리기, CSV 읽기 코드를 검토해 다시 쓰면서 계좌 처리와 이체 관련 코드를 제외하기로 했다. 한 행의 상태만 취소로 바뀌는 파일의 금액 문제는 3단계에서 고치기로 했다. 2026-12-27에 승인한 계좌 지출 분석은 `8-account`에서 진행한다.
- 각 단계에서 `npm run lint`, `npm run build`, `npm test`를 통과해야 다음으로 넘어간다.

### 3-backend 검증 기록 (2026-12-08)

- 선행 통합 검증에서는 실제 사업자 계정이나 카드번호 없이 격리된 로컬 Supabase CLI 3.5.0의 Auth·PostgREST·Postgres 17에 마이그레이션 0001과 0002를 적용했다. 동시 요청 10건 중 1건만 시작됐고, Next.js 분석 API가 저장한 합성 결제 15,000원과 환불 3,000원의 순지출은 12,000원이었다.
- 같은 환경에서 미로그인(401), 가입 동의 누락(403), 허용하지 않는 입력 필드(400), 무료 한도 소진 후 재요청(429)을 확인했다. 다른 계정에서는 저장한 행을 읽을 수 없었고, 본인 데이터를 삭제한 뒤에도 이미 쓴 횟수는 유지됐다.
- 이번 회귀 검증에서는 서버 세션·동의 확인, 계정별 RLS, Polar와 Claude의 모의 응답을 확인했다. PostgreSQL 18.6에서 독립 연결 10개의 동시 요청 테스트를 포함해 380개 테스트가 모두 통과했고, ESLint와 프로덕션 빌드도 통과했다.
- Vercel CLI로 배포한 `dpl_5yYcVvJNmhwvtnVZg8px1dab7DrP`의 대상이 `preview`이고 상태가 `READY`임을 확인했다. 인증 없이 접속하면 Vercel 로그인으로 이동했다(HTTP 302).

### 4-connect 통합 검증 기록 (2026-12-08)

- 현재 마이그레이션 0001~0003을 적용한 로컬 Supabase와 Next.js 빌드에서 합성 회원 두 명이 각각 가입 동의 화면을 거쳤다. Chrome의 390px 화면에서는 CSV를, 1280px 화면에서는 XLSX를 선택했다. 두 화면 모두 결제 25,000원과 환불 5,000원의 순지출이 20,000원이었고, 새로고침 후에도 금액이 같았다. 업로드와 대시보드에서 가로 넘침은 없었다.
- 파일 선택 시 분석 요청은 0건이었다. 제출 시 요청 1건에는 가린 카드 별칭, 기간, 읽기 오류 수와 거래별 날짜·가맹점·금액만 있었다. 원본 파일명, 가상 회원 이름, 가리기 전 번호가 요청에 포함되지 않은 것을 확인했다. 첫 성공 후 무료 계정의 재업로드는 HTTP 429였고, 대시보드에서는 조회 가능한 최근 두 달을 전환할 수 있었다.
- 두 화면 크기에서 각각 가상 카드의 정기 전송에 한 번 동의하고 Chrome을 종료했다. 쿠키 없이 예약 작업을 다섯 번 호출한 결과 순지출은 차례로 20,000원, 20,000원, 32,000원, 27,000원, 27,000원이었다. 최종 3건은 쇼핑 15,000원과 생활·마트 12,000원이었다. 설정에서 연결을 해제하고 다시 호출해도 마지막 수집 시각, 건수, 금액이 같았다.
- 별도의 로컬 서버에서 `SERVICE_OPEN=false`로 실행하자 로그인한 회원이 대시보드에서 설정으로 이동했다. 데이터 전체 삭제 후 거래 0건과 성공 횟수 1회를 확인했다. 탈퇴할 때 모의 Polar가 구독 0건을 반환했고, 로컬 Supabase의 `auth.users`에서도 해당 계정이 삭제됐다.
- `npm run lint && npm run build && npm test`가 통과했다. PostgreSQL 18.6의 독립 연결 10개를 사용하는 동시 요청 검사를 포함해 65개 테스트 파일의 456개 테스트가 모두 통과했다.
- Vercel CLI에서 배포 `dpl_AaNEdWgf23LwH1yEKP2e5jWzNS4c`의 대상 `preview`와 상태 `READY`를 확인했다. 비로그인 요청은 홈, 샘플, 설정, 분석 API 모두 Vercel 로그인으로 이동했다(HTTP 302). 운영 도메인에서는 “준비 중이에요.”만 표시됐고 로그인·업로드·대시보드·분석·요약 경로는 모두 404였다. 운영 환경 변수 목록에 `SERVICE_OPEN`은 없었다.

실제 Google·카카오 로그인에는 개발용 Supabase와 등록된 OAuth 앱이, 구독 결제·취소에는 Polar 샌드박스 자격이 필요하다. Sonnet·Opus 호출과 업로드당 비용 측정에는 Anthropic 키와 크레딧이 필요하다. 실카드 정기 수집은 국내 제휴사의 시험 권한을 받은 뒤 검증한다. 카드사 4곳의 원본 합계는 소유자가 로컬에서 대조한다. 이 항목은 `5-verification`에서 기록한다.

### 5-verification 외부 실증 (2026-12-08, step 0 보류)

| 항목 | 이번 확인 결과 |
|---|---|
| 카드 승인·취소 재전송 | 서울 개발 DB에서 가상 승인 20,000원과 부분 취소 5,000원을 각각 두 번 전송해 두 행, 순지출 15,000원을 확인했다. 연결 해제 후 작업 목록에서 빠졌고 늦게 도착한 승인도 거절됐다. 실카드 제휴사 시험 권한은 대기 중이다. 12월 8일 금융보안원 테스트베드에서도 11월 24일부터 별도 공지까지 서비스 중단을 안내하고 있었다. [테스트베드 공지](https://developers.mydatakorea.org/mdtb/tbd/ats/bas/FSTB0101) |
| 개발용 Supabase | 월 $0 견적을 확인하고 서울 리전에 `finsight-dev`를 생성했다. 마이그레이션 0001~0003을 적용했다. 공개 스키마의 다섯 테이블 모두 RLS를 사용하고 익명 읽기를 차단한다. 호스팅된 Auth와 PostgREST에서 합성 계정 두 개로 검증한 뒤 계정과 시험 행을 삭제했다. 동시 업로드 10건 중 1건이 시작됐고, 상대 계정에는 거래가 0건이었다. 거래를 삭제해도 무료 업로드 한도는 유지됐다. |
| Google·카카오 로그인 | **Google(2026-12-10 확인)**: Google Cloud에 `finsight-dev` 프로젝트를 새로 만들고, 동의 화면을 외부·테스트 모드로 구성해 테스트 사용자 한 명을 등록했다. 웹 클라이언트의 리디렉션 URI에는 개발 Supabase의 `/auth/v1/callback`만 등록했다. 개발 Supabase에서 Google 공급자를 켜고 Redirect URLs에 `http://localhost:3000/auth/callback`을 추가했다. 로컬 서버를 그 실행에만 `SERVICE_OPEN=true`로 띄워 테스트 사용자로 로그인했다. `/auth/callback`이 303으로 끝났고 가입 동의(`POST /consent`)를 거쳐 업로드 화면에 도착했다. 다시 로그인하면 동의 화면 없이 바로 들어왔다. **카카오**: 개발 앱이 미등록이라 공급자 비활성(HTTP 400) 상태다. 카카오 개발 앱에 같은 `/auth/v1/callback`을 등록하고 실제 계정으로 검증해야 한다. [Google 설정](https://supabase.com/docs/guides/auth/social-login/auth-google) · [카카오 설정](https://supabase.com/docs/guides/auth/social-login/auth-kakao) |
| Polar 샌드박스 | 소유권이 확인된 테스트 조직에 월 6,900원 상품을 만들었다. 한국 결제 화면과 판매자 API에서 총액 6,900원, 포함 세금 627원을 확인했다. 앱의 결제 서비스로 신규 회원의 Free 판정과 결제 세션 생성을 검증했다. 별도 0원 시험 상품에서 활성 구독의 Pro 판정, 고객 포털 세션 발급, 즉시 해지와 Free 복귀를 확인했다. 판매자 API에서 `canceled`와 종료 시각을 확인하고 0원 상품을 보관 처리했다. 월 6,900원 건은 결제사 구매자 인증 단계이며 주문·유료 구독 발행을 기다린다. |
| Anthropic | 12월 8일에는 개발 키가 없어 보류했다. 12월 26일 [요금제별 실호출과 비용 측정](#ai-cost)을 마쳤다. |
| 카드 명세서 4개사 | 신한·삼성·현대·KB국민 모두 소유자의 원본 합계 대조 결과를 기다리고 있다. |

Supabase 보안 점검기는 로그인 역할로 호출할 수 있는 `SECURITY DEFINER` 함수 9개를 경고했다. 이 중 분석 시작은 저장 증명이 없는 회원 요청을, 카드 작업 조회는 작업용 자격이나 저장 증명이 빠진 요청을 거절하는지 개발 DB에서 확인했다. 운영 권한 검토 시 함수별 호출 대상을 다시 대조한다. [Supabase 경고 설명](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)

`npm run lint && npm run build && npm test`를 통과했다. PostgreSQL 18.6의 동시 요청 검사를 포함해 65개 파일의 테스트 456개가 통과했다.

#### Vercel 회원 미리보기 (2026-12-25)

- [보호된 로그인 화면](https://finsight-9zy8qyrbh-genie99.vercel.app/login)을 개발용 Supabase에 연결했다. Vercel Preview에만 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `FINSIGHT_STORAGE_KEY`를 비밀 변수로 등록했다. `SERVICE_OPEN=true`는 이번 배포에만 적용했다. 운영 환경 변수는 0개다.
- 개발 Supabase의 Redirect URLs에 이번 배포의 `/auth/callback`을 추가했다. 새로 배포할 때는 보호된 미리보기에서 회원 기능을 켜고 새 배포 주소의 `/auth/callback`도 등록한다. 로컬 주소는 유지했다.
- 로그인 전에는 가입 동의·업로드·대시보드가 로그인으로 이동했고 분석 요청은 401이었다. Chrome에서 Google로 로그인한 뒤 같은 Vercel 주소의 회원 업로드 화면으로 돌아왔다. 이미 동의한 계정이어서 신규 가입 동의는 이번 미리보기에서 다시 확인하지 않았다.
- 가상 CSV 4건으로 무료 업로드 1회를 사용했다. 결제 30,500원에서 환불 5,000원을 뺀 순지출 25,500원이 새로고침 후에도 유지됐다. 내장 규칙으로 분류한 식비 15,000원, 생활·마트 7,000원, 카페·간식 3,500원을 확인했다. Polar를 연결하지 않아 무료 대시보드에 구독 상태를 확인할 수 없다는 안내가 표시됐다.

#### Vercel 테스트 결제 (2026-12-26)

- [설정 화면](https://finsight-qv5xq69r6-genie99.vercel.app/settings)을 배포했다. Preview에만 Polar 샌드박스의 앱 토큰·상품 ID·서버 구분을 설정하고 개발 Supabase에 새 로그인 복귀 주소를 추가했다. 운영 환경 변수는 0개다.
- Google 로그인 후 무료 요금제와 ‘프로 테스트 결제’ 버튼을 확인했다. Polar 샌드박스에 회원과 연결된 결제 세션이 만들어졌고 창에는 월 6,900원과 포함 세금 627원이 표시됐다.
- 처음에는 결제창이 그대로 남고 결제가 0건이었다. Polar에서 예시용 도메인의 구매자 이메일을 거절했다(HTTP 422). 같은 세션에서 가상 구매자 주소를 수정해 HTTP 200을 확인하고 새로고침 후 [공식 테스트 카드](https://polar.sh/docs/integrate/sandbox)로 제출했다. 재시도 전에는 해당 세션의 결제와 주문이 없는지 확인한다.
- 판매자 API에서 같은 세션과 회원의 결제 1건(`succeeded`), 주문 1건(`paid`, 6,900원, 포함 세금 627원), 구독 1건(`active`)을 대조했다. 운영 결제와 정산은 발생하지 않았다.
- 결제 직후 같은 미리보기의 설정으로 돌아왔다. 중복 결제 버튼이 사라지고 구독 관리가 열렸다. 대시보드에는 Pro, 기존 가상 순지출 25,500원, 남은 업로드 4회와 AI 요약 5회가 표시됐다. 요약 생성은 아직 실행하지 않았다.
- 구독 관리 포털에서 해지를 신청했다. 포털과 판매자 API에서 2027-01-26 기간 말 종료 예정(`cancel_at_period_end=true`)을 확인했다. 설정을 새로고침해도 남은 기간에는 Pro를 유지하고 중복 결제를 막았다. 이 구독의 만료 후 Free 복귀는 아직 관찰하지 않았다.
- [결제 안내를 수정한 미리보기](https://finsight-9hfdocmkq-genie99.vercel.app/settings)는 `preview`·`READY`이고 Vercel 인증 보호가 켜져 있다. 개발 Supabase에는 새 배포의 정확한 `/auth/callback` 주소를 추가했다. 같은 회원으로 Google 로그인 후 기존 대시보드, 테스트 요금제의 청구 없음 안내, 한국 시간 기준 Pro 종료 시각과 중복 결제 버튼이 없는 것을 확인했다.
- 인증 없는 외부 요청은 Vercel 로그인으로 이동했다(302). Vercel 인증을 거친 비회원에게 로그인은 200, 설정은 307, 분석 요청은 401이었다. 린트, 프로덕션 빌드 및 PostgreSQL 동시성 검사를 포함한 509개 테스트가 통과했다.

#### Claude 분류와 월별 요약 (2026-12-26)

- [Claude가 연결된 최신 미리보기](https://finsight-poy2t3rc7-genie99.vercel.app/dashboard)에 개발용 Claude 키를 Preview 전용 Secret으로 등록한 뒤 배포했다. 이 키는 2027-01-25에 만료된다. 만료 전에 키를 교체하고 미리보기를 다시 배포해야 한다. 운영 환경 변수는 0개다.
- 린트와 프로덕션 빌드, PostgreSQL 동시성 검사를 포함한 509개 테스트가 통과했다. 새 배포는 인증 보호가 켜진 Preview이며 개발 Supabase에 정확한 로그인 복귀 주소를 추가했다. 외부 요청은 Vercel 인증으로 이동했다. Vercel 인증 후에도 회원 로그인이 없으면 분석과 요약 요청은 모두 401이었다.
- Google 로그인 후 동일한 Pro 시험 회원으로 Claude 분류 안내를 확인했다. 기존 가상 카드의 같은 기간에 가상 CSV 4건을 다시 분석했다. 결제 30,500원, 환불 5,000원, 순지출 25,500원이 중복 없이 유지됐다. 식비 15,000원, 생활·마트 7,000원, 카페·간식 3,500원으로 분류됐다.
- Pro 모델인 Claude Opus 5.5로 12월 요약을 생성했다. 새로고침 후에도 본문과 순지출이 같았다. 남은 업로드는 4회에서 3회, 요약은 5회에서 4회로 줄었다.
- 전용 키의 비용 화면은 집계가 지연돼 별도 시험에서 응답별 토큰 수를 측정했다.

<a id="ai-cost"></a>

#### 요금제별 Claude 사용량과 원가 (2026-12-26)

별도 Vercel Preview 빌드에서 가상 회원 세션과 요금제, 임시 PostgreSQL 호환 DB(PGlite)를 사용했다. 앱의 동의 검사, 사용 횟수 함수, Claude 호출과 결과 저장을 실행했다. 기존 회원의 구독과 잔여 횟수는 변경하지 않았다. Free의 두 번째 업로드와 요약은 추가 API 호출 없이 차단됐다. 양쪽 모두 같은 가상 거래 4건을 저장한 뒤 순지출 25,500원을 확인했다. Pro는 월별 요약을 다시 읽어 생성 결과와 대조했다.

| 작업 1회 | 모델 | 입력 토큰 | 출력 토큰 | 표준 요금 환산액 |
|---|---|---:|---:|---:|
| Free 분류 · 가맹점 3곳 | Sonnet 5.5 | 931 | 85 | $0.002712 |
| Pro 분류 · 가맹점 3곳 | Opus 5.5 | 931 | 85 | $0.005424 |
| Pro 월별 요약 · 거래 4건 | Opus 5.5 | 757 | 97 | $0.004968 |
| Free 분류 · 가맹점 500곳 | Sonnet 5.5 | 6,741 | 13,035 | $0.143832 |
| Pro 분류 · 가맹점 500곳 | Opus 5.5 | 6,741 | 12,694 | $0.280844 |

[Anthropic 표준 단가](https://platform.claude.com/docs/en/about-claude/pricing)에 따라 입력·출력 100만 토큰당 Sonnet은 각각 $2·$10, Opus는 $4·$20을 적용했다. 캐시 읽기·쓰기는 0이었다. 작은 표본에서 Pro 분류와 요약을 한 번씩 호출하면 합계 $0.010392다. 표는 API 응답의 실제 사용량으로 계산한 금액이다. 크레딧 차감과 청구서 금액은 별도로 확인해야 한다.

500곳 시험은 업종이 드러나는 가상 상호 20종에 각각 지점 25곳을 붙여 같은 순서로 두 모델에 보냈다. 두 모델 모두 `effort: "low"`로 한 번씩 호출했다. 사전에 지정한 카테고리와 각각 500건 모두 일치했고 구독으로 잘못 표시한 건은 없었다. 저장을 포함해 Free 약 61초, Pro 약 81초가 걸렸다. 이 표본에서는 설정을 유지한다. 상호가 모호한 실거래의 정확도와 비용 상한은 이 시험으로 판단할 수 없다.

<a id="release-readiness"></a>

### 5-verification 운영 공개 점검 (2026-12-26 재확인, step 1 보류)

12월 26일 Vercel CLI에서 회원·결제용 미리보기와 기존 운영 배포가 모두 Ready임을 확인했다. Vercel 팀은 Hobby다. 연결된 Polar CLI에서 Finsight로 확인된 조직은 샌드박스뿐이다. 운영 환경 변수는 0개다. 운영 홈은 준비 안내(200), 로그인·대시보드·설정·업로드·샘플은 404였다. 아래 전체 경로와 별칭 점검은 12월 8일 결과다.

Vercel CLI에서 운영 배포 `dpl_By8Bv8jUHKzgfpzz9497RSRo6Rkz`가 `production`·`Ready`임을 확인했다. 비로그인 상태에서 운영 주소 두 곳을 조회했다.

| 운영 주소 | 직접 확인한 응답 |
|---|---|
| `finsight-five-teal.vercel.app` | `GET /`은 HTTP 200으로 “준비 중이에요.” 한 줄을 표시했다. 링크는 0개였고 `noindex`가 있었다. `GET`으로 조회한 샘플·로그인·가입 동의·업로드·대시보드·설정·이용약관·처리방침은 모두 HTTP 404였다. 빈 JSON으로 `POST /api/analyses`와 `POST /api/insights`를 호출한 결과도 HTTP 404였다. |
| 같은 배포의 팀 별칭 | 위 화면 요청은 모두 HTTP 302였고 홈은 Vercel 인증으로 이동했다. 두 API의 비로그인 POST는 모두 HTTP 401이었다. |

| 보류 항목 | 확인한 근거와 남은 조건 |
|---|---|
| 랜딩·샘플 공개 | Vercel 팀은 Hobby다. KIPRIS 국내 상표 자유검색에서 `FINSIGHT` 3건, `핀사이트` 7건을 조회했다. 두 검색 모두 `Finsight`(1375534, 제09류, 표시 상태 ‘거절’)를 포함했고, 다른 표장의 출원인 일치도 포함했다. 유사 표장·지정상품 검토, 공개 이름 결정과 Vercel Pro 전환이 남았다. [KIPRIS 국내 상표 검색](https://www.kipris.or.kr/khome/search/searchResult.do?tab=trademark) |
| 마이데이터·환불 | 2026-12-27 사용자 결정으로 마이데이터 확인은 공개 후로 옮겼다. 환불 검토는 공개 전 조건으로 남는다. 허가 필요 여부에 대한 금융위 회신이나 법률 자문, 중도 해지 시 잔여 기간 환급에 대한 검토 결과를 확인할 수 없었다. |
| 카드 제휴·결제사 | 실카드 제휴는 사용자 확인 기준 미승인이다. 국내 제공 자격, 전송 동의·철회 및 제휴사 환경에서의 정기 수집 실증이 남았다. Polar 샌드박스에서 관리·해지를 검증한 뒤에도 운영 업종 심사 결과는 별도로 받아야 한다. |
| 약관·개인정보 | 이용약관과 처리방침은 코드에서 법률 검토 전 초안으로 표시한다. 처리방침과 해외 이전 동의 화면의 보관 기간은 “공개 전 입력”이다. 약관·처리방침·환불 규정·해외 이전 동의의 검토 완료본이 필요하다. |
| 사업자·문의 | 2026-12-27 사용자 결정으로 사업자 등록은 공개 후로 옮겼다. 문의 이메일은 공개 전 조건으로 남는다. 랜딩 푸터의 사업자 정보와 문의 이메일 모두 “공개 전 입력”이다. 사업자 등록과 실제 문의 주소의 운영 여부를 확인할 근거가 없다. |
| 계정·AI 비용 | 서울의 무료 개발 프로젝트를 검증했다. 12월 26일 Claude 콘솔에서 API 크레딧이 있고 자동 충전이 꺼져 있음을 확인했다. [Free·Pro 비용](#ai-cost)을 측정했다. 별도 운영 Supabase Pro와 운영 인증·Claude 키 설정이 남았다. |
| 사용자 확인·운영 설정 | Vercel 운영 환경 변수 목록은 비어 있었다. 서버는 `SERVICE_OPEN`이 `true`일 때만 연다. 최종 공개 승인은 대기 중이며 조건 충족 후 두 운영 설정은 사용자가 직접 변경한다. |

카카오 로그인과 카드사 4곳의 원본 합계 대조도 step 0에서 보류 중이다. 12월 26일 점검에서 `npm run lint`, `npm run build`, `npm test`가 통과했다. PostgreSQL 18.6 동시 요청 검사를 포함해 68개 파일의 테스트 509개가 통과했다.

#### Polar 운영 심사 준비 (2026-12-26)

1. [Polar 이용 정책](https://polar.sh/legal/acceptable-use-policy)은 규제 대상 서비스와 일부 금융 서비스를 금지한다. 운영 심사에 지출 분류와 요약, 향후 제휴사 연동 범위를 명시한다. 샌드박스에서 성공한 결제로 판매 승인을 판단할 수 없다.
2. 서비스 이름과 Vercel Pro 조건을 충족하면 가격과 구매 혜택을 보여 주는 공개 랜딩과 합성 샘플을 준비한다. 현재 보호된 회원 미리보기와 준비 안내만 있는 운영 홈은 [사이트 심사 요건](https://polar.sh/docs/merchant-of-record/review-checklist)을 충족하지 못한다.
3. [운영 전환 절차](https://polar.sh/docs/quickstart/go-live)에 따라 운영 조직에 월 6,900원 상품과 결제 연동을 별도로 구성한다. 운영 조직 소유자가 Finance → Account에서 본인 인증, 정산 계좌, 문의 이메일 인증을 완료한다. 상품 설명과 공개 주소를 확인하고 심사를 신청한다.
4. 운영 승인과 나머지 공개 조건이 갖춰진 뒤 운영 전용 상품 ID와 비밀값을 Vercel에 설정한다. [Polar의 결제 테스트 지침](https://polar.sh/docs/merchant-of-record/account-reviews)에 따라 실카드로 시험 구매하지 않는다.

**심사용 제품 설명 초안**

Finsight is a subscription web app for adults in South Korea. Users upload their own card statements to review past spending. The browser extracts transactions locally. The service categorizes merchants, calculates totals and highlights possible recurring charges. Pro costs KRW 6,900 per month including VAT and adds longer spending history, detailed findings and optional AI summaries. The app does not hold funds, initiate transfers, execute trades or recommend investments. Automatic card data imports through a domestic partner are planned and are currently disabled for real cards.

#### 공개 전 질의 현황

- **금융위 또는 법률 자문 초안 · 미발송, 공개 후 진행** — 이용자가 직접 올린 명세서를 브라우저에서 읽고 원본·카드번호를 제외한 거래를 서버에 저장해 지출을 분류합니다. 별도로, 이용자의 정기 전송 동의를 받아 국내 제휴사를 통한 카드 승인·취소 수집을 준비하고 있습니다. 각 방식에서 당사가 받아야 할 허가와 제휴사가 대신 수행할 수 있는 업무 범위는 어디까지인가요? 동의 철회 시 전송 중단과 기존 내역 처리에는 어떤 의무가 있나요? [금융규제·법령해석 절차](https://better.fsc.go.kr/fsc_new/page/selectPage.do?muGpNo=75&muNo=76&stNo=11)
- **Polar 업종 문의 · 2026-12-26 발송 및 자동 회신 확인** — [공식 지원 창구](https://polar.sh/docs/support)에 현행 업로드 방식과 향후 읽기 전용 카드 연동의 허용 여부를 문의했다. 이메일로는 일반적으로 사전 승인하지 않으며 운영 계정 심사에서 판단한다는 안내를 받았다. Finsight에 대한 개별 판단은 없었다. 운영 심사는 아직 신청하지 않았다.

> **Subject — Finsight product eligibility under Polar’s Acceptable Use Policy**
>
> Hello Polar team,
>
> Could you clarify whether Polar supports a subscription app that helps adults in South Korea review their own past card spending? Finsight categorizes merchants, highlights possible recurring charges and offers AI-generated summaries. Users upload their own card statements. Pro costs KRW 6,900 per month including VAT.
>
> The app does not hold funds, transfer money, execute trades or offer investment, tax or wealth management advice.
>
> Would this service be eligible under your rules on financial and regulated services? Would your assessment change if users could later opt in to read-only card transaction imports through a domestic partner? That integration is currently disabled for real cards.
>
> Thank you for your guidance.

### 6-pdf 검증 기록

PDF는 한글로 만든 합성 명세서를 회원 업로드에서 검증했다. 데스크톱(1280px)과 모바일(390px)에서 두 페이지의 결제 25,000원과 취소 5,000원을 읽어 대시보드 순지출 20,000원을 확인했다. 모바일에서는 틀린 비밀번호를 입력한 뒤 같은 파일로 재시도했다. 선택·복호화 동안 분석 요청은 0건이었고, 제출한 요청에는 원본·파일명·비밀번호·회원명이 없었다.

린트·프로덕션 빌드·전체 테스트 465개가 통과했다. 보호된 미리보기에서 PDF 워커와 한글 문자표, 기본 글꼴이 HTTP 200으로 응답했고 배포 파일은 로컬 빌드와 바이트 단위로 일치했다. 카드사별 실제 명세서 합계 대조는 5단계 공개 조건에 남아 있다. [PDF 기능 미리보기](https://finsight-naff0nwiv-genie99.vercel.app)

### 7-webhook 검증 기록 (2026-12-10)

`POST /api/webhooks/polar`는 Polar 서명과 본문 형식만 확인한다. 구독 판정은 계속 Polar에 직접 묻고, 웹훅 내용은 저장하지 않는다.

- Polar CLI로 `Finsight Dev Sandbox` 조직에 로그인하고 `polar webhook listen`으로 로컬 서버에 연결했다. CLI가 서명한 `subscription.active`, `subscription.canceled`, `subscription.revoked`, `order.created`가 모두 HTTP 200이었다. 서버 비밀값을 틀리게 바꾸자 같은 이벤트가 403으로 거절됐다.
- 지어낸 Standard Webhooks 비밀값으로 직접 서명한 요청에서 본문 변조·6분 지난 시각은 403, JSON이 아닌 본문은 400, 1MB 초과는 413이었다. 모든 응답은 빈 본문에 `Cache-Control: private, no-store`였고, 서버 로그에 비밀값과 본문이 남지 않았다.
- 미리보기 `dpl_7KXbuJscJDQ6TRLdHRkP6wEwhtCY`는 `preview`·Ready다. 비인증 요청은 Vercel 보호로 302, 보호 우회 요청은 비밀값 미설정으로 503이었다. 보호된 미리보기에는 Polar가 직접 보낼 수 없어 실제 전송은 로컬에서만 검증했다.
- 운영 환경에는 공개 전까지 `POLAR_WEBHOOK_SECRET`과 Polar 웹훅 엔드포인트를 등록하지 않는다.

린트·프로덕션 빌드·전체 테스트 504개(68개 파일, 1개 건너뜀)가 통과했다.

### 8-account 검증 기록 (2026-12-27)

step 0·1은 Codex가, step 2~6은 사용자 요청으로 Claude가 구현했다.

- 메모리에서만 도는 격리된 PGlite에 마이그레이션 0001~0003을 적용하고 합성 회원 한 명으로 확인했다. 인증과 Polar는 로컬 대역을 썼고 가맹점은 내장 규칙으로 분류했다. 개발용 Supabase와 실제 Claude API는 쓰지 않았다.
- 같은 지어낸 계좌 거래 8건을 Chrome 1280px에서 CSV로, 390px에서 XLSX와 두 페이지 PDF로 올렸다. 카드 대금 120,000원과 본인 이체 90,000원이 기본으로 빠졌다. 급여 1건은 저장하지 않았고 체크카드 취소 1,500원은 지출에서 뺐다. 계좌 순지출은 536,200원이었다. 카드 대금을 다시 넣으면 656,200원이었다.
- 같은 별칭으로 저장돼 있던 카드 거래 7,000원은 세 번의 업로드 뒤에도 남았다. 계좌 거래는 매번 교체돼 중복되지 않았다.
- 파일을 고르는 동안 분석 요청은 0건이었다. 화면, 요청 본문, 저장 행, 서버 로그에서 송금 상대·예금주·계좌번호·잔액이 발견되지 않았다. 두 화면 폭에서 가로 넘침과 브라우저 오류는 없었다.
- 이전 약관에 동의한 회원은 가입 동의로 이동했고, 다시 동의한 뒤 업로드할 수 있었다. 가상 카드 정기 수집도 다시 동의하기 전까지 멈춘다.
- 린트와 프로덕션 빌드가 통과했다. 테스트는 69개 파일에서 624개가 통과하고 독립 연결 PostgreSQL 검사 1개는 건너뛰었다.
- [계좌 기능 미리보기](https://finsight-hvj3q7myn-genie99.vercel.app) `dpl_7hTmvnLraHmQML63iUnur3tXhAWj`는 `preview`·`Ready`다. 비인증 요청은 Vercel 로그인으로 이동했다(302). 운영 홈은 준비 안내만 보이고 로그인·업로드·대시보드는 404다. 운영 환경 변수는 0개다.
- 이 미리보기에서 로그인하려면 개발 Supabase의 Redirect URLs에 새 배포 주소의 `/auth/callback`을 등록해야 한다. 아직 등록하지 않아 미리보기에서의 회원 업로드는 확인하지 않았다.
- 은행별 표기는 지어낸 열 조합으로만 확인했다. 실제 은행 파일의 출금 합계와 이름 가리기는 소유자가 로컬에서 대조해야 한다.

### 9-calendar 검증 기록 (2026-12-28)

- 사용자 요청으로 Claude가 하네스 없이 구현했다. 린트와 빌드가 통과했고 테스트는 72개 파일에서 649개 통과, 1개 건너뛰었다.
- 격리된 PGlite에 마이그레이션 0001~0004를 적용하고 지어낸 CSV·XLSX·PDF를 Chrome 1280px와 390px에서 올렸다. 달력의 날짜별 상세, 카드만 보기, 빠진 카드 안내가 동작했다. 카드사 이름은 분석 요청에 들어가지 않았다.
- 개발용 Supabase에 `0004_free_uploads.sql`을 적용했다. 원격 기록의 이름은 `free_uploads`이고 버전은 적용 시각이라 파일 번호와 다르다. 함수의 권한과 `search_path`는 그대로다.
- [달력 미리보기](https://finsight-yr4dtce4u-genie99.vercel.app) `dpl_686dbN9xEfxbMpgty7CZrbm4UXjx`는 `preview`·`Ready`다. 비인증 요청은 Vercel 로그인으로 이동한다(302). 운영 주소는 준비 안내만 보이고 `/sample`은 404다.
- 미리보기에서의 회원 로그인과 업로드는 확인하지 않았다. 새 주소를 Supabase Redirect URLs에 등록해야 한다.

## 배포 (Vercel CLI)

1. **mock을 먼저 배포한다.** 지어낸 데이터로 랜딩 → 로그인 → 업로드 → 대시보드 → Pro 화면을 눌러볼 수 있게 한다.
2. **단계가 끝날 때마다 자동으로 배포한다.** 배포는 하네스 step마다가 아니라, 함께 만드는 로드맵 단계의 마지막 step에서만 한다. 서비스 이름을 정하고 Vercel Pro를 켜기 전에는 미리보기(`vercel deploy`)로, 그 뒤에는 `vercel deploy --prod`로 올린다. lint, build, test가 실패하면 배포하지 않는다.
3. **공개 조건을 채우기 전까지 운영 환경의 `SERVICE_OPEN`은 켜지 않는다.** 운영 Supabase의 신규 가입도 함께 꺼 둔다. 실제 기능은 로컬과 미리보기에서 개발용 Supabase 프로젝트와 Polar 샌드박스로 시험한다.

- Vercel은 새 프로젝트의 첫 배포를 항상 운영 배포로 올리고, 운영 주소는 기본으로 공개된다. 그래서 첫 배포는 "준비 중" 빈 화면으로 하고 mock은 그다음 미리보기로 올린다.
- 사용자가 할 일: 처음 한 번 `vercel login`, 키는 Vercel에 직접 입력
- GitHub 푸시는 배포와 별개이고, 하기 전에 확인받는다.
- PR을 열면 GitHub Actions가 리뷰하고 심각도에 따라 병합하거나 승인한다. 규칙은 `.claude/skills/review-code/criteria.md`의 "판정"에 있다. 고친 뒤 다시 리뷰하려면 Actions 탭에서 PR 번호를 넣어 실행한다.
