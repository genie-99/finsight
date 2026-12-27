import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllEnvs());

it("정기 수집은 제공자 일시 실패 뒤 동의를 다시 확인한 후 같은 위치에서 재시도한다", async () => {
  const { collectCard } = await import("./card-sync");
  const job = { id: crypto.randomUUID(), cursor: 0, card_ref: "example-card" };
  const read = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue({ status: "active", next: 1, events: [] });
  const current = vi.fn().mockResolvedValue(job);
  const apply = vi.fn().mockResolvedValue(true);
  expect(await collectCard(job.id, { current, read, apply })).toBe(true);
  expect(current).toHaveBeenCalledTimes(2);
  expect(read).toHaveBeenCalledTimes(2);
  expect(apply).toHaveBeenCalledTimes(1);
});

it("정기 수집 재시도 전에 철회한 동의는 제공자에 다시 요청하지 않는다", async () => {
  const { collectCard } = await import("./card-sync");
  const job = { id: crypto.randomUUID(), cursor: 0, card_ref: "example-card" };
  const read = vi.fn().mockRejectedValue(new Error());
  const current = vi.fn().mockResolvedValueOnce(job).mockResolvedValue(null);
  const apply = vi.fn();
  expect(await collectCard(job.id, { current, read, apply })).toBe(false);
  expect(read).toHaveBeenCalledTimes(1);
  expect(apply).not.toHaveBeenCalled();
});
