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
          <h2 className="card-title">체험 중 처리하는 정보</h2>
          <p>샘플은 지어낸 예시예요. 체험에서는 계정에 연결하거나 실제 명세서를 읽지 않아요.</p>
          <h2 className="card-title">출시 후 국외 이전 예정 항목</h2>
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
            이용자는 설정에서 데이터 삭제를 신청할 수 있도록 준비하고 있어요. 문의 이메일은 공개 전에
            안내해요.
          </p>
          <ButtonLink variant="secondary" href="/sample">
            샘플 보기
          </ButtonLink>
        </article>
      </section>
    </>
  );
}
