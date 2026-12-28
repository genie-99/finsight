import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { UPLOAD_LIMITS } from "./plans";

it("화면의 업로드 한도가 데이터베이스의 한도와 같다", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/0004_free_uploads.sql", import.meta.url), "utf8");
  expect(UPLOAD_LIMITS).toEqual({ free: 2, pro: 5 });
  expect(sql).toContain(`when 'free' then ${UPLOAD_LIMITS.free} else ${UPLOAD_LIMITS.pro} end`);
});
