import { UPLOAD_LIMITS } from "./plans";
import type {
  CalendarEntry,
  DashboardView,
  Finding,
  FreeDashboardView,
  Insight,
  Plan,
  ProDashboardView,
} from "@/types/dashboard";
import type { Category } from "@/types/transaction";

// 샘플 전용 집계. 실제 명세서나 외부 서비스를 읽지 않는다.
interface SampleStatement {
  month: string;
  totalKrw: number;
  refundedKrw: number;
  count: number;
  categories: [Category, number][];
}

const statements: SampleStatement[] = [
  {
    month: "2026-07",
    totalKrw: 1_182_400,
    refundedKrw: -24_000,
    count: 121,
    categories: [
      ["식비", 418_000],
      ["생활·마트", 252_000],
      ["쇼핑", 197_000],
      ["교통", 151_000],
      ["카페·간식", 112_000],
      ["문화·여가", 52_400],
    ],
  },
  {
    month: "2026-08",
    totalKrw: 1_441_700,
    refundedKrw: -30_000,
    count: 153,
    categories: [
      ["여행", 468_000],
      ["식비", 319_000],
      ["생활·마트", 201_700],
      ["쇼핑", 180_000],
      ["교통", 163_000],
      ["문화·여가", 110_000],
    ],
  },
  {
    month: "2026-09",
    totalKrw: 1_153_900,
    refundedKrw: -20_000,
    count: 108,
    categories: [
      ["식비", 403_900],
      ["생활·마트", 256_000],
      ["쇼핑", 172_000],
      ["교통", 143_000],
      ["카페·간식", 109_000],
      ["문화·여가", 70_000],
    ],
  },
  {
    month: "2026-10",
    totalKrw: 1_671_200,
    refundedKrw: -32_000,
    count: 156,
    categories: [
      ["여행", 690_000],
      ["식비", 391_200],
      ["생활·마트", 235_000],
      ["쇼핑", 168_000],
      ["교통", 116_000],
      ["문화·여가", 71_000],
    ],
  },
  {
    month: "2026-11",
    totalKrw: 1_234_300,
    refundedKrw: -50_000,
    count: 142,
    categories: [
      ["식비", 447_200],
      ["쇼핑", 264_000],
      ["교통", 133_500],
      ["카페·간식", 121_800],
      ["생활·마트", 119_000],
      ["문화·여가", 101_300],
      ["의료·건강", 47_500],
    ],
  },
];

export const SAMPLE_MONTHS = statements.map(({ month }) => month);

// 확인할 금액이 큰 순서. 같은 금액이면 더 최근 결제를 먼저 둔다.
const findings: Finding[] = [
  {
    id: "travel",
    occurredOn: "2026-10-14",
    reason: "unusually_large",
    merchant: "호텔스닷컴",
    amountKrw: 412_000,
    category: "여행",
    medianKrw: 45_000,
  },
  {
    id: "software",
    occurredOn: "2026-11-21",
    reason: "price_increase",
    merchant: "Adobe",
    amountKrw: 37_400,
    previousKrw: 18_700,
  },
  {
    id: "video",
    occurredOn: "2026-11-09",
    reason: "duplicate_kind",
    kind: "영상",
    merchants: ["넷플릭스", "티빙"],
    amountKrw: 30_900,
  },
  {
    id: "book",
    occurredOn: "2026-08-16",
    reason: "duplicate_charge",
    merchant: "하루서점",
    amountKrw: 24_000,
    count: 2,
  },
  {
    id: "pharmacy",
    occurredOn: "2026-11-27",
    reason: "duplicate_charge",
    merchant: "하늘약국",
    amountKrw: 18_500,
    count: 2,
  },
];

const CARD = "생활카드";
const ACCOUNT = "계좌 · 생활비 통장";
// 카테고리별 가맹점과 한 건의 어림 금액. 날짜와 금액은 월별 합계에 맞춰 나눈다.
const shops: Partial<Record<Category, { source: string; ticketKrw: number; merchants: string[] }>> = {
  "식비": { source: CARD, ticketKrw: 12_000, merchants: ["하루식당", "골목분식", "든든도시락"] },
  "카페·간식": { source: CARD, ticketKrw: 5_500, merchants: ["모퉁이카페", "아침빵집"] },
  "쇼핑": { source: CARD, ticketKrw: 38_000, merchants: ["온유상점", "나무옷장"] },
  "여행": { source: CARD, ticketKrw: 45_000, merchants: ["바다여행사", "숲속민박"] },
  "문화·여가": { source: CARD, ticketKrw: 14_000, merchants: ["동네영화관", "하루전시관"] },
  "생활·마트": { source: ACCOUNT, ticketKrw: 16_000, merchants: ["우리동네마트", "초록생협"] },
  "교통": { source: ACCOUNT, ticketKrw: 4_000, merchants: ["예시교통", "예시택시"] },
  "의료·건강": { source: ACCOUNT, ticketKrw: 9_000, merchants: ["맑은의원"] },
};

function fixedEntries(month: string, refundedKrw: number): CalendarEntry[] {
  const entry = (day: string, merchant: string, category: Category, amountKrw: number, source = CARD): CalendarEntry =>
    ({ occurredOn: `${month}-${day}`, merchant, category, source, amountKrw });
  const rows = [
    entry("05", "넷플릭스", "문화·여가", 17_000),
    entry("09", "티빙", "문화·여가", 13_900),
    entry("21", "Adobe", "문화·여가", month === "2026-11" ? 37_400 : 18_700),
    entry("18", "온유상점", "쇼핑", refundedKrw),
  ];
  if (month === "2026-08") rows.push(...Array.from({ length: 2 }, () => entry("16", "하루서점", "문화·여가", 24_000)));
  if (month === "2026-10") rows.push(entry("14", "호텔스닷컴", "여행", 412_000));
  if (month === "2026-11") {
    rows.push(...Array.from({ length: 2 }, () => entry("27", "하늘약국", "의료·건강", 18_500, ACCOUNT)));
  }
  return rows;
}

function sampleCalendar({ month, refundedKrw, count, categories }: SampleStatement): CalendarEntry[] {
  const rows = fixedEntries(month, refundedKrw);
  const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const groups = categories.map(([category, totalKrw]) => {
    const shop = shops[category]!;
    const restKrw = totalKrw - rows.reduce((sum, row) => sum + (row.category === category ? row.amountKrw : 0), 0);
    return { category, shop, restKrw, weight: restKrw / shop.ticketKrw, size: 1 };
  });
  // 건수를 어림 금액에 맞춰 하나씩 나눠 준다.
  for (let left = count - rows.length - groups.length; left > 0; left--) {
    groups.reduce((most, group) => (group.weight / group.size > most.weight / most.size ? group : most)).size++;
  }
  let placed = 0;
  for (const { category, shop, restKrw, size } of groups) {
    let left = restKrw;
    for (let index = 0; index < size; index++, placed++) {
      const average = left / (size - index);
      const share = index === size - 1 ? left : Math.round((average * (0.7 + ((placed * 3) % 7) / 10)) / 100) * 100;
      left -= share;
      rows.push({
        occurredOn: `${month}-${String(1 + (placed * 11) % lastDay).padStart(2, "0")}`,
        merchant: shop.merchants[index % shop.merchants.length], category, source: shop.source, amountKrw: share,
      });
    }
  }
  return rows.sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
}

const insight: Insight = {
  month: "2026-11",
  createdOn: "2026-12-01",
  summary: "여행 지출이 줄면서 지난달보다 순지출이 줄었어요. 이번 달에 가장 많이 쓴 항목은 식비예요.",
  tips: [
    {
      targetId: "software",
      title: "구독 요금 확인",
      body: "Adobe 요금이 달라졌어요. 청구서에서 요금제가 바뀌었는지 확인해 보세요.",
      amountKrw: 37_400,
    },
    {
      targetId: "video",
      title: "영상 구독 살펴보기",
      body: "넷플릭스와 티빙을 함께 구독 중이에요. 다음 결제 전에 둘 다 이용할지 살펴보세요.",
      amountKrw: 30_900,
    },
  ],
};

export function sampleDashboard(plan: "free", month?: string): FreeDashboardView;
export function sampleDashboard(plan: "pro", month?: string): ProDashboardView;
export function sampleDashboard(plan: Plan, month?: string): DashboardView;
export function sampleDashboard(plan: Plan, month?: string): DashboardView {
  const visible = plan === "pro" ? statements : statements.slice(-2);
  const selected = visible.find((row) => row.month === month) ?? visible[visible.length - 1];
  const previous = visible[visible.indexOf(selected) - 1];
  const months = visible.map((row) => row.month);
  const base = {
    month: selected.month,
    months,
    net: {
      totalKrw: selected.totalKrw,
      paidKrw: selected.totalKrw - selected.refundedKrw,
      refundedKrw: selected.refundedKrw,
      count: selected.count,
    },
    comparison: previous
      ? {
          previousMonth: previous.month,
          diffKrw: selected.totalKrw - previous.totalKrw,
          untilDay: null,
        }
      : null,
    categories: selected.categories.map(([category, totalKrw]) => ({
      category,
      totalKrw,
      share: totalKrw / selected.totalKrw,
    })),
    trend: visible.map(({ month, totalKrw }) => ({ month, totalKrw })),
    calendar: sampleCalendar(selected),
    resetsOn: "2027-01-01",
  };
  if (plan === "free") {
    const recent = findings.filter((finding) => months.includes(finding.occurredOn.slice(0, 7)));
    return {
      ...base,
      plan,
      lockedMonths: SAMPLE_MONTHS.slice(0, -2),
      detection: { count: recent.length, revealed: recent[0] ?? null, findings: null },
      uploadQuota: { used: 0, limit: UPLOAD_LIMITS.free },
      insightQuota: null,
      insight: null,
    };
  }
  return {
    ...base,
    plan,
    detection: { count: findings.length, findings },
    uploadQuota: { used: 1, limit: UPLOAD_LIMITS.pro },
    insightQuota: { used: 1, limit: 5 },
    insight: selected.month === insight.month ? insight : null,
  };
}
