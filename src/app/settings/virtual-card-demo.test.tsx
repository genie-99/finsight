import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

it("카드 연결 체험은 처음에 예시 수집 시각과 거래를 연결 결과로 표시하지 않는다", async () => {
  const { VirtualCardDemo } = await import("./virtual-card-demo");
  const html = renderToStaticMarkup(<VirtualCardDemo collections={[]} />);
  expect(html).toContain("가상 카드 연결");
  expect(html).not.toContain("20,000원");
  expect(html).not.toContain("연결 해제");
});


it("카드 연결 체험은 해제·재동의 뒤 같은 승인과 취소를 받아도 저장한 순지출을 유지한다", async () => {
  const { advanceDemo } = await import("./virtual-card-demo");
  const { previewCollections } = await import("@/services/card-provider");
  const batches = previewCollections();
  let state = { step: -1, collectionsRun: 0, ledger: new Map<string, number>() };
  const totals: number[] = [];
  for (let round = 0; round < 2; round++) {
    for (const batch of batches) {
      state = advanceDemo(state, batch);
      totals.push([...state.ledger.values()].reduce((sum, amount) => sum + amount, 0));
    }
    state = advanceDemo(state, null);
    expect(state.step).toBe(-1);
    expect(state.collectionsRun).toBe(5 * (round + 1));
  }
  expect(totals).toEqual([20000, 20000, 32000, 27000, 27000, 27000, 27000, 27000, 27000, 27000]);
  expect(state.ledger.size).toBe(3);
});
