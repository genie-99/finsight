import { TopNav } from "@/components/ui/top-nav";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "개인정보 처리방침" };

export default function Privacy() {
  return (
    <>
      <TopNav />
      <section className="form-page">
        <article className="card workflow legal">
          <h1>개인정보 처리방침</h1>
          <p className="muted">법률 검토 전 초안이에요.</p>
          <h2 className="card-title">명세서와 계정 정보</h2>
          <p>명세서 원본은 브라우저에서만 읽어요. 카드 명세서의 이용자 이름과 카드번호 열은 서버나 AI로 보내지 않아요.
            카드 명세서를 업로드하면 확인한 기간의 거래 날짜, 가맹점, 금액, 카드 별칭과 분류 결과를 계정에 저장해요.</p>
          <p>계좌 명세서를 업로드하면 출금 날짜, 가맹점 이름 또는 ‘계좌이체’ 같은 표시 이름, 금액, 계좌 별칭과 분류 결과를 저장해요.
            잔액, 계좌번호, 예금주 이름과 체크카드 취소를 뺀 입금 내역은 저장하지 않아요.</p>
          <p>송금 상대의 이름은 브라우저에서 정해진 규칙으로 ‘계좌이체’로 바꿔요. 은행의 표기에 따라 드물게 이름이 남을 수 있어요.
            분석을 시작하기 전에 확인 화면에서 해당 거래를 뺄 수 있어요.</p>
          <p>로그인과 가입 동의를 확인하기 위해 계정 식별자와 동의 버전·시각을 사용해요.
            구독 관리를 위해 Polar에 계정 식별자를 보내고, 사용 한도를 확인하기 위해 분석 시도와 성공 여부를 기록해요.</p>
          <h2 className="card-title">AI 분석을 위한 국외 이전</h2>
          <dl className="detail-list">
            <div>
              <dt>받는 곳</dt>
              <dd>Anthropic (미국)</dd>
            </div>
            <div>
              <dt>항목</dt>
              <dd>가맹점 이름, 지출 집계와 절약 후보</dd>
            </div>
            <div>
              <dt>목적</dt>
              <dd>가맹점 분류와 월별 요약 작성</dd>
            </div>
            <div>
              <dt>보관 기간</dt>
              <dd>공개 전 입력</dd>
            </div>
          </dl>
          <h2 className="card-title">삭제와 문의</h2>
          <p>
            설정에서 데이터 전체 삭제를 선택하면 거래 내역과 저장된 월별 요약을 지워요. 구독과 이번 달 사용 횟수는 유지돼요.
            회원 탈퇴 시 구독을 먼저 취소한 뒤 계정, 동의 기록, 사용 기록과 분석 데이터를 모두 지워요.
            문의 이메일은 공개 전에 안내해요.
          </p>
          <ButtonLink variant="secondary" href="/settings">
            계정 설정
          </ButtonLink>
        </article>
      </section>
    </>
  );
}
