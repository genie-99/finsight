import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LockIcon } from "@/components/ui/icons";
import { Section } from "@/components/ui/section";
import { SplitTitle } from "@/components/ui/split-title";
import { isAccountSource } from "@/lib/calendar";
import { findingLabels, findingText } from "@/lib/finding-text";
import { formatDate, formatKrw, formatMonth, formatMonthDay, formatYearMonth } from "@/lib/format";
import type { DashboardView, Plan, Quota } from "@/types/dashboard";
import { InsightButton } from "./insight-button";
import { SpendingCalendar } from "./spending-calendar";
import { CategoryBars, TrendBars } from "./spending-charts";
import styles from "./dashboard.module.css";

type DashboardProps = {
  view: DashboardView;
  upgradeHref: string;
} & ({ basePath: "/dashboard"; query?: never } | { basePath: "/sample"; query?: { plan: Plan } });

type SectionProps = { view: DashboardView; upgradeLink: ReactNode };

function comparisonText({ previousMonth, untilDay, diffKrw }: NonNullable<DashboardView["comparison"]>) {
  const period = untilDay === null ? formatMonth(previousMonth) : `지난달 ${untilDay}일까지`;
  if (diffKrw === 0) return `${period}${untilDay === null ? "과" : "와"} 같아요.`;
  return `${period}보다 ${formatKrw(Math.abs(diffKrw))} ${diffKrw > 0 ? "많아요" : "적어요"}.`;
}

function MonthPicker({ view, basePath, query, upgradeHref }: DashboardProps) {
  const locked = view.plan === "free" ? view.lockedMonths : [];
  return (
    <nav className="month-picker" aria-label="조회할 달">
      {locked.length > 0 && (
        <ButtonLink size="sm" variant="secondary" href={upgradeHref}>
          <LockIcon width={16} height={16} className={styles.lockIcon} />
          {formatMonth(locked[0])}
          {locked.length > 1 && `–${formatMonth(locked[locked.length - 1])}`} · 프로
        </ButtonLink>
      )}
      {view.months.map((month) => {
        const selected = month === view.month;
        const params = new URLSearchParams({ ...query, month });
        return (
          <ButtonLink
            key={month}
            href={`${basePath}?${params}`}
            variant={selected ? "primary" : "secondary"}
            size="sm"
            aria-label={formatYearMonth(month)}
            aria-current={selected ? "page" : undefined}
          >
            {formatMonth(month)}
          </ButtonLink>
        );
      })}
    </nav>
  );
}

function visibleFindings({ plan, detection }: DashboardView) {
  if (plan === "pro") return detection.findings;
  return detection.revealed ? [detection.revealed] : [];
}

function Calendar({ view, member }: { view: DashboardView; member: boolean }) {
  const accounts = view.calendar.filter(({ source }) => isAccountSource(source)).length;
  const hint = !member || !view.calendar.length ? "" : !accounts
    ? "월세와 이체까지 보려면 통장 파일도 올려 보세요."
    : accounts === view.calendar.length ? "신용카드로 어디에 썼는지 보려면 카드 파일도 올려 보세요." : "";
  return (
    <Section id="calendar">
      <div className={`reading ${styles.calendarSection}`}>
        <SplitTitle lead="날짜별 지출." rest="날짜를 누르면 그날의 거래가 보여요." />
        <SpendingCalendar key={view.month} month={view.month} entries={view.calendar} findings={visibleFindings(view)} />
        {hint && <p className="caption">{hint}</p>}
      </div>
    </Section>
  );
}

function Findings({ view, upgradeLink }: SectionProps) {
  const { count } = view.detection;
  const visible = visibleFindings(view);
  const hiddenCount = count - visible.length;
  return (
    <Section tone="dark" id="findings">
      <div className={`reading ${styles.findings}`}>
        <SplitTitle
          lead={`확인할 결제 ${count}건.`}
          rest={view.plan === "free" ? "최근 2개월에서 찾았어요." : "전체 기간에서 찾았어요."}
        />
        {visible.length > 0 && (
          <ul className="finding-list">
            {visible.map((finding) => (
              <li key={finding.id}>
                <p className="caption">
                  {findingLabels[finding.reason]} · {formatMonthDay(finding.occurredOn)}
                </p>
                <div className="row-between">
                  <h3>
                    {finding.reason === "duplicate_kind" ? finding.merchants.join(" · ") : finding.merchant}
                  </h3>
                  <strong>{formatKrw(finding.amountKrw)}</strong>
                </div>
                <p>{findingText(finding)}</p>
              </li>
            ))}
          </ul>
        )}
        {view.plan === "free" && hiddenCount > 0 && (
          <div className="lock-note center">
            <p>나머지 {hiddenCount}건은 프로에서 볼 수 있어요.</p>
            {upgradeLink}
          </div>
        )}
      </div>
    </Section>
  );
}

function remaining(quota: Quota) {
  return `이번 달 ${Math.max(0, quota.limit - quota.used)}회 남음`;
}

function Summary({ view, upgradeLink, member }: SectionProps & { member: boolean }) {
  return (
    <Section>
      <div className={`reading ${styles.summary}`}>
        <SplitTitle lead="요약." rest="AI가 정리한 이달의 인사이트." />
        {view.plan === "free" ? (
          upgradeLink
        ) : view.insight ? (
          <>
            <p className={styles.summaryText}>{view.insight.summary}</p>
            <ul className={styles.tips}>
              {view.insight.tips.map((tip) => (
                <li key={tip.targetId}>
                  <div className="row-between">
                    <h3>{tip.title}</h3>
                    <strong>{formatKrw(tip.amountKrw)}</strong>
                  </div>
                  <p>{tip.body}</p>
                </li>
              ))}
            </ul>
            <p className="caption">
              AI가 작성했어요 ·{" "}
              <time dateTime={view.insight.createdOn}>{formatDate(view.insight.createdOn)}</time>
            </p>
          </>
        ) : null}
        {view.plan === "pro" && (member || !view.insight) && (
          <div className="actions">
            {member ? (
              <InsightButton month={view.month} hasInsight={Boolean(view.insight)}
                remaining={view.insightQuota.limit - view.insightQuota.used} />
            ) : <Button disabled>요약 만들기</Button>}
            <span className="caption">{remaining(view.insightQuota)}</span>
          </div>
        )}
        <div className={styles.quota} aria-label="이번 달 남은 횟수">
          <span>명세서 올리기 · {remaining(view.uploadQuota)}</span>
          {view.insightQuota && <span>AI 요약 · {remaining(view.insightQuota)}</span>}
          <p>
            <time dateTime={view.resetsOn}>{formatDate(view.resetsOn)}</time>에 횟수가 초기화돼요.
          </p>
        </div>
      </div>
    </Section>
  );
}

export function Dashboard(props: DashboardProps) {
  const { view, upgradeHref } = props;
  const upgradeLink = (
    <ButtonLink href={upgradeHref} className={styles.lockAction}>
      {props.basePath === "/sample" ? "프로 샘플 보기" : "프로 시작하기"}
    </ButtonLink>
  );
  return (
    <>
      <Section className="center">
        <div className="wrap">
          <h1 className="total-heading">
            <span>{formatYearMonth(view.month)} 순지출</span>
            {formatKrw(view.net.totalKrw)}
          </h1>
          {view.comparison && <p className="comparison">{comparisonText(view.comparison)}</p>}
          <p className="statement-meta">
            <span>결제 {formatKrw(view.net.paidKrw)}</span>
            <span>취소·환불 {formatKrw(view.net.refundedKrw)}</span>
            <span>거래 {view.net.count}건</span>
          </p>
          <MonthPicker {...props} />
        </div>
      </Section>
      <Findings view={view} upgradeLink={upgradeLink} />
      <Calendar view={view} member={props.basePath === "/dashboard"} />
      <Section tone="gray">
        <div className="tiles">
          <Card>
            <h2 className="card-title">카테고리별 지출</h2>
            <p className="caption">{formatMonth(view.month)} 순지출 기준</p>
            <CategoryBars items={view.categories} />
          </Card>
          <Card>
            <h2 className="card-title">월별 추이</h2>
            <p className="caption">{view.plan === "pro" ? "전체 기간" : "최근 2개월"} 순지출</p>
            <TrendBars points={view.trend} selected={view.month} />
          </Card>
        </div>
      </Section>
      <Summary view={view} upgradeLink={upgradeLink} member={props.basePath === "/dashboard"} />
    </>
  );
}
