import { describe, expect, it } from "vitest";
import { classifyLocally } from "./local-classification";

describe("키 없는 로컬 가맹점 분류", () => {
  const example = { occurredOn: "2026-12-03", amountKrw: -4500 };

  it("명확한 업종을 분류하고, 근거가 없는 가맹점과 구독 여부는 추측하지 않는다", () => {
    const names = ["해솔식당", "샛별카페", "나무약국", "별빛마트", "가상버스", "구름상회", "월간상점", "바다카페트"];
    const rows = names.map(merchant => ({ ...example, merchant }));
    const classified = classifyLocally(rows, "지어낸 별칭");
    expect(classified.map(row => row.category)).toEqual(["식비", "카페·간식", "의료·건강", "생활·마트", "교통", "기타", "기타", "기타"]);
    for (const [i, row] of classified.entries()) {
      expect(row).toMatchObject({ ...rows[i], source: "지어낸 별칭", subscriptionKind: null });
    }
  });

  it("명시적으로 종류를 밝힌 구독만 태그한다", () => {
    const rows = ["예시 영상 구독", "예시 음악 정기구독", "예시 영상제작", "예시 음악학원"].map(merchant => ({ ...example, merchant }));
    expect(classifyLocally(rows, "지어낸 별칭").map(row => row.subscriptionKind)).toEqual(["영상", "음악", null, null]);
  });
});
