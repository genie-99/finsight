import { describe, expect, it } from "vitest";
import { initialUploadState, uploadReducer, type UploadState } from "./upload-flow";

describe("예시 명세서 선택", () => {
  it("인식한 카드는 바로 확인하고 분석을 시작한다", () => {
    const ready = uploadReducer(initialUploadState, { type: "choose", file: "automatic" });
    expect(ready.step).toBe("confirm");
    expect(uploadReducer(ready, { type: "analyze" })).toEqual({ step: "analyzing" });
    expect(uploadReducer(initialUploadState, { type: "analyze" })).toEqual(initialUploadState);
  });

  it("직접 선택은 세 열이 모두 다를 때에만 확인으로 넘어간다", () => {
    let state: UploadState = uploadReducer(initialUploadState, { type: "choose", file: "manual" });
    expect(state.step).toBe("columns");
    expect(uploadReducer(state, { type: "confirmColumns" })).toEqual(state);
    state = uploadReducer(state, { type: "map", field: "date", column: "이용일자" });
    state = uploadReducer(state, { type: "map", field: "merchant", column: "이용가맹점" });
    state = uploadReducer(state, { type: "map", field: "amount", column: "이용일자" });
    expect(uploadReducer(state, { type: "confirmColumns" })).toEqual(state);
    state = uploadReducer(state, { type: "map", field: "amount", column: "이용금액" });
    expect(uploadReducer(state, { type: "confirmColumns" })).toMatchObject({
      step: "confirm",
      sample: { mapping: { date: "이용일자", merchant: "이용가맹점", amount: "이용금액" } },
    });
  });

  it.each(["password", "partial"] as const)("문제가 있는 %s 예시는 파일 단계에서 교체할 수 있다", (file) => {
    const state = uploadReducer(initialUploadState, { type: "choose", file });
    expect(state).toEqual({ step: "file", error: file });
    expect(uploadReducer(state, { type: "analyze" })).toEqual(state);
    expect(uploadReducer(state, { type: "choose", file: "automatic" }).step).toBe("confirm");
  });

  it.each(["manual", "automatic", "partial"] as const)("다른 파일은 %s 예시 상태를 초기화한다", (file) => {
    const state = uploadReducer(initialUploadState, { type: "choose", file });
    expect(uploadReducer(state, { type: "reset" })).toEqual({ step: "file", error: null });
  });
});
