import { TopNav } from "@/components/ui/top-nav";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "이용약관" };

export default function Terms() {
  return (
    <>
      <TopNav />
      <section className="form-page">
        <article className="card workflow legal">
          <h1>이용약관</h1>
          <p className="muted">법률 검토 전 초안이에요.</p>
          <h2 className="card-title">이용 자격과 서비스</h2>
          <p>만 19세 이상 개인을 위한 카드 명세서 분석 서비스예요. 현재는 가상 명세서로 체험할 수 있어요.</p>
          <h2 className="card-title">구독과 환불</h2>
          <p>
            프로는 월 6,900원(부가세 포함)으로 매달 자동 갱신될 예정이에요. 첫 결제 후 7일 이내 전액 환불,
            이후 해지 시 남은 기간 이용을 기준으로 준비하고 있어요.
          </p>
          <h2 className="card-title">구독 취소와 회원 탈퇴</h2>
          <p>구독 취소, 데이터 삭제와 탈퇴는 설정에서 신청하는 방식으로 준비하고 있어요.</p>
          <ButtonLink variant="secondary" href="/sample">
            샘플 보기
          </ButtonLink>
        </article>
      </section>
    </>
  );
}
