import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Settings from "./page";

afterEach(() => vi.unstubAllEnvs());

async function settings(plan?: string | string[]) {
  return renderToStaticMarkup(await Settings({ searchParams: Promise.resolve({ plan }) }));
}

it("공개를 멈춰도 설정에 들어가며 관리 동작은 미리보기에서 비활성화된다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  const html = await settings("pro");
  expect(html).toContain("지금은 구독 취소, 데이터 삭제, 탈퇴만 할 수 있어요.");
  for (const heading of ["계정", "요금제", "이번 달 사용", "데이터", "탈퇴"]) {
    expect(html).toMatch(new RegExp(`<h2[^>]*>${heading}</h2>`));
  }
  expect(html).toContain("sample@example.com");
  for (const button of ["구독 취소", "데이터 삭제", "탈퇴하기"]) {
    expect(html).toMatch(new RegExp(`<button[^>]*disabled[^>]*>${button}</button>`));
  }
  expect(html).toContain("미리보기에서는 동작하지 않아요.");
  expect(html).toContain("구독은 따로 취소해야 하고, 이번 달 사용 횟수는 돌아오지 않아요.");
});

it("공개된 무료 설정에서는 프로 미리보기를 열 수 있고 프로 설정에서 요약 한도를 본다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const free = await settings("unknown");
  expect(free).toContain("무료");
  expect(free).toContain('href="/settings?plan=pro"');
  expect(free).not.toContain("지금은 구독 취소");
  expect(free).not.toContain("요약 시도");
  const pro = await settings("pro");
  expect(pro).toContain("6,900원");
  expect(pro).toContain("요약 시도");
  expect(pro).toContain('href="/dashboard?plan=pro"');
  expect(pro).toContain('href="/upload?plan=pro"');
  const repeated = await settings(["pro", "pro"]);
  expect(repeated).toContain('href="/dashboard"');
  expect(repeated).not.toContain("요약 시도");
});

it("공개를 멈춘 무료 설정에서는 프로 시작 링크를 숨긴다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  expect(await settings()).not.toContain('href="/settings?plan=pro"');
});

const memberSession = vi.hoisted(() => vi.fn());
vi.mock("@/services/auth", async original => ({
  ...await original<typeof import("@/services/auth")>(), getMemberSession: memberSession,
}));

function realMember() {
  vi.stubEnv("SUPABASE_URL", "https://fixture.supabase.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "fixture-key");
  vi.stubEnv("POLAR_ACCESS_TOKEN", "fixture-token");
  vi.stubEnv("POLAR_PRO_PRODUCT_ID", "fixture-product");
  vi.stubEnv("POLAR_SERVER", "sandbox");
  memberSession.mockResolvedValue({ userId: "fixture-member" });
}

afterEach(() => { vi.unstubAllGlobals(); });

it("키가 없는 미리보기에서 실제 결제가 불가능함을 알린다", async () => {
  expect(await settings()).toContain("유료 결제를 할 수 없어요");
});

it("실제 무료 회원에게 가격과 테스트 결제를 표시하고 결제 복귀만으로 프로를 열지 않는다", async () => {
  realMember();
  vi.stubEnv("SERVICE_OPEN", "true");
  vi.stubGlobal("fetch", async () => Response.json({ items: [], pagination: { max_page: 0, total_count: 0 } }));
  const html = renderToStaticMarkup(await Settings({ searchParams: Promise.resolve({ plan: "pro", billing: "returned" }) }));
  expect(html).toContain("무료");
  expect(html).toContain("월 6,900원");
  expect(html).toContain("테스트 결제");
  expect(html).toContain("실제 요금은 청구되지 않아요");
  expect(html).not.toContain("전액 환불");
  expect(html).toContain("결제를 확인하고 있어요");
  expect(html).not.toContain("프로 미리보기");
});

it("운영 결제에서는 테스트 안내를 숨기고 자동 갱신과 환불 안내를 제공한다", async () => {
  realMember();
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("POLAR_SERVER", "production");
  vi.stubEnv("SERVICE_OPEN", "true");
  vi.stubGlobal("fetch", async () => Response.json({ items: [], pagination: { max_page: 0, total_count: 0 } }));
  const html = await settings();
  expect(html).toContain("프로 결제하기");
  expect(html).toContain("자동 갱신");
  expect(html).toContain("전액 환불");
  expect(html).not.toContain("테스트 결제");
  expect(html).not.toContain("청구되지 않아요");
});

it("해지 예약 후에도 프로 권한, 한국 시간 기준 종료일과 테스트 결제 안내를 함께 보여준다", async () => {
  realMember();
  vi.stubEnv("SERVICE_OPEN", "true");
  vi.stubGlobal("fetch", async () => Response.json({
    items: [{ id: "00000000-0000-4000-8000-000000000003", customer: { external_id: "fixture-member" },
      product_id: "fixture-product", status: "active", cancel_at_period_end: true, ended_at: null,
      current_period_end: "2099-01-01T16:30:00Z", ends_at: "2099-01-01T16:30:00Z" }],
    pagination: { max_page: 1, total_count: 1 },
  }));
  const html = await settings();
  expect(html).toContain("현재 요금제는 프로");
  expect(html).toContain("자동 갱신이 중단");
  expect(html).toContain("2099년 1월 2일");
  expect(html).toContain("실제 요금은 청구되지 않아요");
  expect(html).toContain("구독 관리·취소");
  expect(html).not.toMatch(/<button[^>]*>프로 테스트 결제/);
});

it("구독 조회에 실패하면 설정에 무료와 오류를 표시하고 결제 버튼 대신 관리 포털을 제공한다", async () => {
  realMember();
  vi.stubEnv("SERVICE_OPEN", "true");
  vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
  const html = await settings("pro");
  expect(html).toContain("무료");
  expect(html).toContain("구독 상태를 확인하지 못했어요");
  expect(html).toMatch(/<button[^>]*>구독 관리·취소<\/button>/);
  expect(html).not.toMatch(/<button[^>]*>[^<]*결제[^<]*<\/button>/);
});

it("운영을 멈춰도 실제 프로 회원이 설정에서 구독 관리·취소를 찾을 수 있다", async () => {
  realMember();
  vi.stubEnv("SERVICE_OPEN", "false");
  vi.stubGlobal("fetch", async () => Response.json({
    items: [{ id: "00000000-0000-4000-8000-000000000003", customer: { external_id: "fixture-member" }, product_id: "fixture-product",
      status: "active", current_period_end: "2099-01-01T00:00:00Z", ends_at: null, ended_at: null }],
    pagination: { max_page: 1, total_count: 1 },
  }));
  const html = await settings();
  expect(html).toContain("프로");
  expect(html).toContain("지금은 구독 취소");
  expect(html).toMatch(/<button[^>]*>구독 관리·취소<\/button>/);
});

it("구독이 종료된 회원도 공개 중단 중에 구독 관리 포털을 다시 열 수 있다", async () => {
  realMember();
  vi.stubEnv("SERVICE_OPEN", "false");
  vi.stubGlobal("fetch", async () => Response.json({
    items: [{ id: "00000000-0000-4000-8000-000000000003", customer: { external_id: "fixture-member" },
      product_id: "fixture-product", status: "canceled", current_period_end: "2020-01-01T00:00:00Z",
      ends_at: "2020-01-01T00:00:00Z", ended_at: "2020-01-01T00:00:00Z" }],
    pagination: { max_page: 1, total_count: 1 },
  }));
  const html = await settings();
  expect(html).toContain("무료");
  expect(html).toMatch(/<button[^>]*>구독 관리·취소<\/button>/);
});

it("공개를 멈추고 구독을 조회할 수 없어도 삭제·탈퇴·로그아웃을 직접 선택할 수 있다", async () => {
  realMember();
  vi.stubEnv("SERVICE_OPEN", "false");
  vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
  const html = await settings();
  for (const label of ["로그아웃", "데이터 전체 삭제", "탈퇴하기"]) {
    expect(html).toMatch(new RegExp(`<button(?![^>]*disabled)[^>]*type="submit"[^>]*>${label}</button>`));
  }
  expect(html).toContain("구독은 따로 취소해야 하고, 이번 달 사용 횟수는 돌아오지 않아요.");
  expect(html).toContain("복구할 수 없어요");
  expect(html).not.toContain("sample@example.com");
});

it.each([
  ["data-deleted", "status", "저장된 카드 내역과 요약을 삭제했어요"],
  ["data-error", "alert", "데이터를 삭제하지 못했어요"],
  ["withdraw-error", "alert", "계정을 삭제하지 못했어요"],
  ["cancel-error", "alert", "구독 확인이나 취소를 마치지 못해 계정을 삭제하지 못했어요"],
])("설정에서 %s 결과와 후속 안내를 보여준다", async (account, role, message) => {
  realMember();
  vi.stubEnv("POLAR_ACCESS_TOKEN", "");
  const html = renderToStaticMarkup(await Settings({ searchParams: Promise.resolve({ account }) }));
  expect(html).toContain(`role="${role}">${message}`);
});

it("카드 연결은 키 없는 미리보기에서 가상 카드로 체험하고 실카드 제휴 상태를 알린다", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  const html = await settings();
  expect(html).toMatch(/<button[^>]*disabled[^>]*>실카드 연결<\/button>/);
  expect(html).toContain("제휴");
  expect(html).toContain("가상 카드 연결");
  expect(html).toContain("예시");
});

it("카드 연결은 운영에서 가상 제공자를 선택해도 체험과 회원 연결을 차단한다", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("CARD_SYNC_PROVIDER", "virtual");
  const html = await settings();
  expect(html).toContain("실카드 연결");
  expect(html).not.toContain("가상 카드 연결");
});
