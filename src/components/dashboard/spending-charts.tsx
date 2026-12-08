import { formatKrw, formatManKrw, formatMonth, formatYearMonth } from "@/lib/format";
import type { DashboardView } from "@/types/dashboard";
import styles from "./dashboard.module.css";

export function CategoryBars({ items }: { items: DashboardView["categories"] }) {
  const largest = Math.max(1, ...items.map((row) => row.totalKrw));
  return (
    <ul className="category-bars" aria-label="카테고리별 지출">
      {items.map(({ category, totalKrw, share }) => (
        <li key={category}>
          <span>{category}</span>
          {share !== null && (
            <span className="category-track" aria-hidden="true">
              <span style={{ width: `${(Math.max(0, totalKrw) / largest) * 100}%` }} />
            </span>
          )}
          <span className={`chart-value ${styles.categoryValue}`}>
            {formatKrw(totalKrw)} {share !== null && <small>{Math.round(share * 100)}%</small>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function TrendBars({ points, selected }: { points: DashboardView["trend"]; selected: string }) {
  const high = Math.max(0, ...points.map((row) => row.totalKrw));
  const low = Math.min(0, ...points.map((row) => row.totalKrw));
  const range = high - low || 1;
  return (
    <ul className="trend-bars" aria-label="월별 순지출 추이">
      {points.map(({ month, totalKrw }) => {
        const isSelected = month === selected;
        const top = ((high - Math.max(totalKrw, 0)) / range) * 100;
        const height = (Math.abs(totalKrw) / range) * 100;
        return (
          <li key={month} className={isSelected ? "is-selected" : undefined}>
            <span className="sr-only">
              {formatYearMonth(month)}, {formatKrw(totalKrw)}
              {isSelected && ", 선택한 달"}
            </span>
            <span className={styles.trendPlot} aria-hidden="true">
              <span className={styles.trendAmount} style={{ top: `${top}%` }}>
                {formatManKrw(totalKrw)}
              </span>
              <span
                className={`trend-bar ${styles.trendBar}`}
                style={{ top: `${top}%`, height: `${height}%` }}
              />
            </span>
            <span aria-hidden="true">{formatMonth(month)}</span>
          </li>
        );
      })}
    </ul>
  );
}
