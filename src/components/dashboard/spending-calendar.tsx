"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { calendarWeeks, dayFindings, sourceLabel, sourcesOf, type CalendarDay } from "@/lib/calendar";
import { findingLabels, findingText } from "@/lib/finding-text";
import { formatKrw, formatManKrw, formatMonthDay, formatYearMonth } from "@/lib/format";
import type { CalendarEntry, Finding } from "@/types/dashboard";
import styles from "./spending-calendar.module.css";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];

/** 달력에서는 나간 돈이 −, 돌려받은 돈이 +다. */
const signed = (amountKrw: number) => `${amountKrw > 0 ? "−" : "+"}${formatKrw(Math.abs(amountKrw))}`;

function Amount({ value, className }: { value: number; className?: string }) {
  const full = signed(value).slice(0, -1);
  const short = Math.abs(value) < 100_000 ? full : full[0] + formatManKrw(Math.abs(value));
  return (
    <span className={className}>
      <span className={styles.full}>{full}</span>
      <span className={styles.short}>{short}</span>
    </span>
  );
}

function dayLabel({ date, paidKrw, refundedKrw, count }: CalendarDay, findingCount: number) {
  return [
    formatMonthDay(date),
    paidKrw > 0 && `결제 ${formatKrw(paidKrw)}`,
    refundedKrw < 0 && `취소·환불 ${formatKrw(-refundedKrw)}`,
    `거래 ${count}건`,
    findingCount > 0 && `확인할 결제 ${findingCount}건`,
  ].filter(Boolean).join(", ");
}

export function DayDetails({ date, entries, findings, showSource = false }: {
  date: string; entries: CalendarEntry[]; findings: Finding[]; showSource?: boolean;
}) {
  return (
    <>
      <h3>{formatMonthDay(date)}</h3>
      {findings.map(finding => (
        <p key={finding.id} className={styles.finding}>
          <strong>{findingLabels[finding.reason]}</strong> {findingText(finding)}
        </p>
      ))}
      <ul className={styles.entries}>
        {entries.map(({ merchant, category, source, amountKrw }, index) => (
          <li key={index}>
            <span>
              <strong>{merchant}</strong>
              <small>{category}{showSource && ` · ${sourceLabel(source)}`}</small>
            </span>
            <span className={amountKrw < 0 ? styles.refund : styles.paid}>{signed(amountKrw)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function SpendingCalendar({ month, entries, findings }: {
  month: string; entries: CalendarEntry[]; findings: Finding[];
}) {
  const [source, setSource] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const sources = sourcesOf(entries);
  const shown = source === null ? entries : entries.filter(entry => entry.source === source);
  const marked = shown.some(entry => dayFindings(findings, entry.occurredOn, shown).length > 0);
  const dayEntries = shown.filter(entry => entry.occurredOn === selected);
  return (
    <div className={styles.calendar}>
      {sources.length > 1 && (
        <div className={styles.sources} role="group" aria-label="볼 명세서">
          {[null, ...sources].map(value => (
            <Button key={value ?? ""} size="sm" variant={source === value ? "primary" : "secondary"}
              aria-pressed={source === value} onClick={() => setSource(value)}>
              {value === null ? "전체" : sourceLabel(value)}
            </Button>
          ))}
        </div>
      )}
      <table>
        <caption className="sr-only">{formatYearMonth(month)} 날짜별 지출</caption>
        <thead><tr>{weekdays.map(name => <th scope="col" key={name}>{name}</th>)}</tr></thead>
        <tbody>
          {calendarWeeks(month, shown).map((week, index) => (
            <tr key={index}>
              {week.map((cell, weekday) => {
                if (!cell) return <td key={weekday} />;
                if (!cell.count) return <td key={weekday}><span className={styles.empty}>{cell.day}</span></td>;
                const found = dayFindings(findings, cell.date, shown).length;
                return (
                  <td key={weekday}>
                    <button type="button" aria-label={dayLabel(cell, found)} aria-pressed={selected === cell.date}
                      onClick={() => setSelected(selected === cell.date ? null : cell.date)}>
                      <span className={styles.day}>{cell.day}{found > 0 && <i className={styles.dot} />}</span>
                      {cell.paidKrw > 0 && <Amount value={cell.paidKrw} className={styles.paid} />}
                      {cell.refundedKrw < 0 && <Amount value={cell.refundedKrw} className={styles.refund} />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {marked && <p className={styles.legend}><i className={styles.dot} /> 확인할 결제가 있는 날</p>}
      <div aria-live="polite" className={styles.details}>
        {selected && dayEntries.length > 0 && (
          <DayDetails date={selected} entries={dayEntries} findings={dayFindings(findings, selected, shown)}
            showSource={source === null && sources.length > 1} />
        )}
      </div>
    </div>
  );
}
