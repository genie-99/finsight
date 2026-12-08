const won = new Intl.NumberFormat("ko-KR");

export function formatKrw(amount: number): string {
  return `${amount < 0 ? "−" : ""}${won.format(Math.abs(amount))}원`;
}

export function formatManKrw(amount: number): string {
  return `${amount < 0 ? "−" : ""}${Math.floor(Math.abs(amount) / 10_000)}만`;
}

export function formatMonth(month: string): string {
  return `${Number(month.slice(5, 7))}월`;
}

export function formatYearMonth(month: string): string {
  return `${month.slice(0, 4)}년 ${formatMonth(month)}`;
}

export function formatMonthDay(date: string): string {
  return `${formatMonth(date)} ${Number(date.slice(8, 10))}일`;
}

export function formatDate(date: string): string {
  return `${date.slice(0, 4)}년 ${formatMonthDay(date)}`;
}
