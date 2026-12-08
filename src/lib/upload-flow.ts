export const columnOptions = ["이용일자", "이용가맹점", "이용금액"] as const;
export type Column = (typeof columnOptions)[number] | "";
export type Mapping = Record<"date" | "merchant" | "amount", Column>;
export type UploadError = "password" | "partial";
export type ExampleFile = "automatic" | "manual" | UploadError;
export type UploadSample = { file: "automatic" | "manual"; mapping: Mapping };

export type UploadState =
  | { step: "file"; error: UploadError | null }
  | { step: "columns"; sample: UploadSample }
  | { step: "confirm"; sample: UploadSample }
  | { step: "analyzing" };

export type UploadAction =
  | { type: "choose"; file: ExampleFile }
  | { type: "map"; field: keyof Mapping; column: Column }
  | { type: "confirmColumns" }
  | { type: "analyze" }
  | { type: "reset" };

export const initialUploadState: UploadState = { step: "file", error: null };

export function hasDistinctColumns(mapping: Mapping) {
  const selected = Object.values(mapping);
  return !selected.includes("") && new Set(selected).size === 3;
}

export function uploadReducer(state: UploadState, action: UploadAction): UploadState {
  switch (action.type) {
    case "choose": {
      if (state.step !== "file") return state;
      const file = action.file;
      if (file === "password" || file === "partial") return { step: "file", error: file };
      if (file === "manual") {
        return { step: "columns", sample: { file, mapping: { date: "", merchant: "", amount: "" } } };
      }
      return {
        step: "confirm",
        sample: { file, mapping: { date: "이용일자", merchant: "이용가맹점", amount: "이용금액" } },
      };
    }
    case "map":
      if (state.step !== "columns") return state;
      return {
        ...state,
        sample: { ...state.sample, mapping: { ...state.sample.mapping, [action.field]: action.column } },
      };
    case "confirmColumns":
      if (state.step !== "columns" || !hasDistinctColumns(state.sample.mapping)) return state;
      return { step: "confirm", sample: state.sample };
    case "analyze":
      return state.step === "confirm" ? { step: "analyzing" } : state;
    case "reset":
      return initialUploadState;
  }
}
