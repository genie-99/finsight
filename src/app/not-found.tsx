import { ButtonLink } from "@/components/ui/button";
import { TopNav } from "@/components/ui/top-nav";
export default function NotFound() {
  return (
    <>
      <TopNav />
      <section className="section center">
        <div className="wrap">
          <h1>페이지를 찾을 수 없어요.</h1>
          <div className="actions">
            <ButtonLink href="/">처음으로</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
