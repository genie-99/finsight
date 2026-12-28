import Link from "next/link";
import { CategoryBars } from "@/components/dashboard/spending-charts";
import { Button, ButtonLink } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { SplitTitle } from "@/components/ui/split-title";
import { TopNav } from "@/components/ui/top-nav";
import { formatKrw, formatMonth, formatYearMonth } from "@/lib/format";
import { sampleDashboard } from "@/lib/sample-dashboard";

function Start({ open, label = "시작하기" }: { open: boolean; label?: string }) {
  return open ? <ButtonLink href="/dashboard">{label}</ButtonLink> : <Button disabled>출시 준비 중</Button>;
}

const steps = [
  ["올려요.", "카드사나 은행에서 받은 CSV, 엑셀, PDF 명세서를 골라요."],
  ["확인해요.", "읽은 거래와 분석할 기간을 확인해요."],
  ["봐요.", "카테고리별 지출과 확인할 결제를 한눈에 살펴봐요."],
];
export function Landing({ open }: { open: boolean }) {
  const sample = sampleDashboard("pro");
  const comparison = sample.comparison;
  return (
    <>
      <TopNav signedIn={false} />
      <Section className="hero center">
        <div className="wrap">
          <h1>카드값, 한눈에.</h1>
          <p className="subtitle">명세서 한 장으로 어디에 썼는지 보여드려요.</p>
          <div className="actions">
            <Start open={open} />
            <ButtonLink variant="secondary" href="/sample">
              샘플 보기
            </ButtonLink>
          </div>
          {!open && (
            <Link className="existing-login text-link" href="/login">
              기존 회원 로그인 ›
            </Link>
          )}
          <div className="hero-card card">
            <div className="hero-statement">
              <p className="muted">{formatYearMonth(sample.month)} 순지출 · 샘플</p>
              <strong className="statement-total">{formatKrw(sample.net.totalKrw)}</strong>
              {comparison && (
                <p>
                  {formatMonth(comparison.previousMonth)}보다 {formatKrw(Math.abs(comparison.diffKrw))}{" "}
                  {comparison.diffKrw > 0 ? "많아요" : "적어요"}.
                </p>
              )}
              <p className="caption">
                결제 {formatKrw(sample.net.paidKrw)} · 취소·환불 {formatKrw(sample.net.refundedKrw)} · 거래{" "}
                {sample.net.count}건
              </p>
            </div>
            <CategoryBars items={sample.categories.slice(0, 5)} />
          </div>
        </div>
      </Section>
      <Section tone="dark" className="center">
        <div className="wrap">
          <h2>새는 돈, 먼저.</h2>
          <p className="section-intro">겹치는 구독과 요금이 오른 결제를 확인해 보세요.</p>
          <ButtonLink href="/sample#findings" variant="secondaryOnDark">
            샘플에서 보기
          </ButtonLink>
          <div className="dark-example">
            {sample.detection.findings.map((finding) => {
              if (finding.reason !== "price_increase" && finding.reason !== "duplicate_kind") return null;
              const price = finding.reason === "price_increase";
              return (
                <article key={finding.id}>
                  <p className="caption">{price ? "구독 요금 인상" : "겹치는 영상 구독"}</p>
                  <div className="row-between">
                    <h3>{price ? finding.merchant : finding.merchants.join(" · ")}</h3>
                    <strong>{formatKrw(finding.amountKrw)}</strong>
                  </div>
                  <p>
                    {price
                      ? `직전 요금은 ${formatKrw(finding.previousKrw)}이었어요. 변경된 요금을 확인해 보세요.`
                      : "비슷한 영상 구독 두 개가 함께 나가고 있어요."}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </Section>
      <Section tone="gray" className="center">
        <div className="wrap">
          <SplitTitle lead="세 단계." rest="올리고, 확인하고, 봐요." />
          <ol className="steps-grid">
            {steps.map(([title, body]) => (
              <li key={title} className="card">
                <h3>{title}</h3>
                <p>{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </Section>
      <Section className="center" id="pricing">
        <div className="wrap">
          <SplitTitle lead="요금." rest="필요할 때만 프로." />
          <div className="pricing-grid">
            <article className="card">
              <h3>무료</h3>
              <p className="price">0원</p>
              <ul className="feature-list">
                <li>카드·계좌 명세서 업로드 월 2회</li>
                <li>Sonnet 5.5 가맹점 분류와 카테고리별 지출</li>
                <li>최근 2개월 추이와 날짜별 달력</li>
                <li>확인할 결제 건수와 상세 1건</li>
              </ul>
              <Start open={open} label="무료로 시작하기" />
            </article>
            <article className="card">
              <h3>프로</h3>
              <p className="price">월 6,900원</p>
              <ul className="feature-list">
                <li>카드·계좌 명세서 업로드 월 5회</li>
                <li>Opus 5.5 가맹점 분류와 카테고리별 지출</li>
                <li>전체 기간 추이와 모든 탐지 상세</li>
                <li>월별 AI 요약과 절약 인사이트 월 5회</li>
              </ul>
              <p className="caption">
                부가세 포함 · 매달 자동 갱신. 첫 결제 후 7일 이내 전액 환불해요. 이후 해지하면 남은 기간까지
                이용할 수 있어요.
              </p>
              <Start open={open} label="프로 시작하기" />
            </article>
          </div>
        </div>
      </Section>
      <Section tone="dark" className="center">
        <div className="wrap">
          <h2>카드번호는 보내지 않아요.</h2>
          <p className="section-intro">
            명세서 원본은 내 기기에 둬요. 긴 번호는 기기에서 가리고 송금 상대의 이름은 ‘계좌이체’로 바꿔요.
          </p>
          <Link className="text-link" href="/privacy">
            개인정보 처리방침 보기 ›
          </Link>
        </div>
      </Section>
    </>
  );
}
