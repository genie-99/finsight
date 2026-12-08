import { afterEach, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const folders: string[] = [];
afterEach(() => { for (const path of folders.splice(0)) rmSync(path, { recursive: true, force: true }); });
function run(csv: string, ...args: string[]) {
  const folder = mkdtempSync(join(tmpdir(), "finsight-cli-"));
  folders.push(folder);
  const filename = join(folder, "원본이름.csv");
  writeFileSync(filename, csv);
  return spawnSync(process.execPath, ["--import", "tsx", "scripts/check-statement.ts", filename, ...args], { encoding: "utf8" });
}
it("로컬 검사 명령은 기간 안의 순지출만 출력하고 원본 경로나 거래를 출력하지 않는다", () => {
  const result = run("이용일자,가맹점명,이용금액\n2026-11-01,검증가게,1500\n2026-11-02,가상환불,-500\n2026-12-05,다른가게,90", "--from", "2026-11-01", "--to", "2026-11-30");
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("순지출 1,000원");
  expect(result.stdout).toContain("기간 밖 1건");
  expect(result.stdout + result.stderr).not.toMatch(/검증가게|원본이름|가상환불/);
});
it("로컬 검사에 실패해도 실제 경로를 출력하지 않는다", () => {
  const result = run("이용일자,가맹점명,이용금액\n", "--잘못된옵션", "1");
  expect(result.status).toBe(1);
  expect(result.stderr).not.toContain("원본이름");
});
