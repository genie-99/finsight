import { beforeEach, expect, it, vi } from "vitest";
import { openCheckout, openPortal } from "./actions";
import { BillingError, createCheckoutSession, createPortalSession } from "@/services/billing";
import { headers } from "next/headers";

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/services/billing", async original => ({
  ...await original<typeof import("@/services/billing")>(), createCheckoutSession: vi.fn(), createPortalSession: vi.fn(),
}));

const origin = "https://finsight.example";
const goesTo = (path: string) => ({ digest: expect.stringContaining(";" + path + ";") });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(headers).mockResolvedValue(new Headers({ origin, host: "finsight.example" }));
});

it.each([[openCheckout, createCheckoutSession], [openPortal, createPortalSession]] as const)(
  "회원과 상품은 폼에서 받지 않고 검증한 사이트 주소로 세션을 만들고 이동한다", async (action, create) => {
    const hosted = "https://sandbox.polar.sh/fixture";
    vi.mocked(create).mockResolvedValue(hosted);
    await expect(action()).rejects.toMatchObject(goesTo(hosted));
    expect(create).toHaveBeenCalledWith(origin);
  },
);

it("외부 Origin을 결제 복귀 주소로 등록할 수 없다", async () => {
  vi.mocked(headers).mockResolvedValue(new Headers({ origin: "https://elsewhere.example", host: "finsight.example" }));
  await expect(openCheckout()).rejects.toMatchObject(goesTo("/settings?billing=error"));
  expect(createCheckoutSession).not.toHaveBeenCalled();
});

it.each([
  ["anonymous", "/login"], ["consent", "/consent"], ["unavailable", "/settings?billing=error"],
  ["closed", "/settings"], ["unconfigured", "/settings?billing=unconfigured"],
] as const)("결제 오류 %s에 해당하는 화면으로 안내한다", async (reason, path) => {
  vi.mocked(createCheckoutSession).mockRejectedValue(new BillingError(reason));
  await expect(openCheckout()).rejects.toMatchObject(goesTo(path));
});
