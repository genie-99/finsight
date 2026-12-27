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
          <p>만 19세 이상 개인이 본인의 카드·계좌 명세서를 올려 지출을 확인하는 서비스예요. 다른 사람의 명세서는 올릴 수 없어요. 샘플은 가입 없이 볼 수 있어요.</p>
          <h2 className="card-title">구독과 환불</h2>
          <p>
            프로는 월 6,900원(부가세 포함)으로 매달 자동 갱신돼요. 첫 결제 후 7일 안에는 서비스를 사용했더라도
            전액 환불받을 수 있어요. 이후 구독을 취소하면 남은 기간까지 이용할 수 있어요.
          </p>
          <h2 className="card-title">구독 취소와 회원 탈퇴</h2>
          <p>서비스가 일시 중단된 동안에도 로그인해 설정에서 구독을 관리하거나 취소할 수 있어요.
            회원 탈퇴를 선택하면 구독을 즉시 취소하고 계정과 저장된 데이터를 삭제해요.</p>
          <ButtonLink variant="secondary" href="/settings">
            계정 설정
          </ButtonLink>
        </article>
      </section>
    </>
  );
}
