import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { initialUploadState, uploadReducer, type ExampleFile } from "@/lib/upload-flow";
import { UploadStep, UploadWorkflow } from "./upload-workflow";

function renderChoice(file: ExampleFile, remaining = 1) {
  return renderToStaticMarkup(
    <UploadStep
      state={uploadReducer(initialUploadState, { type: "choose", file })}
      dispatch={() => {}}
      remaining={remaining}
    />,
  );
}

it("실제 파일 선택은 잠그고 키보드로 누를 예시 버튼 네 개를 제공한다", () => {
  const html = renderToStaticMarkup(<UploadWorkflow remaining={1} dashboardHref="/dashboard" />);
  expect(html).not.toContain('type="file"');
  expect(html).toMatch(/<button[^>]*disabled[^>]*>파일 고르기<\/button>/);
  for (const label of ["자동 인식", "열 직접 선택", "비밀번호 걸린 파일", "일부 행을 못 읽은 파일"]) {
    expect(html).toContain(label);
  }
  expect(html).toContain("미리보기에서는 파일을 읽지 않아요. 아래 예시로 눌러보세요.");
  expect(html).toContain('aria-live="polite"');
});

it("인식되지 않은 파일은 세 열을 선택해야 다음 버튼을 누를 수 있다", () => {
  const html = renderChoice("manual");
  expect(html.match(/<select\b/g)).toHaveLength(3);
  expect(html).toMatch(/<button[^>]*disabled[^>]*>다음<\/button>/);
  expect(html).toContain("물결문구");
  expect(html).toContain("다른 파일");
});

it("인식한 파일의 별칭과 시작·종료일, 금액, 거래 수, 제외 내역을 보여준다", () => {
  const html = renderChoice("automatic");
  for (const label of [
    "카드 별칭",
    "시작일",
    "종료일",
    "2026-11-01",
    "2026-11-30",
    "142건",
    "1,284,300원",
    "−50,000원",
    "기간 밖",
    "2건",
    "18,000원",
    "카드번호와 이용자 이름은 보내지 않아요.",
  ]) {
    expect(html).toContain(label);
  }
  expect(html).toContain("분석 시작");
});

it("프로 사용자는 확인 단계에서도 남은 업로드 횟수를 본다", () => {
  expect(renderChoice("automatic", 4)).toContain("이번 달 업로드 4회 남음");
});

it.each([
  ["password", "비밀번호를 풀고 다시 저장한 파일을 올려주세요."],
  ["partial", "기존 내역을 보존했어요. 표시된 행을 고친 뒤 다시 올려주세요."],
] as const)("오류가 있는 %s 파일의 해결 방법을 알린다", (file, message) => {
  const html = renderChoice(file);
  expect(html).toContain('role="alert"');
  expect(html).toContain(message);
  if (file === "partial") expect(html).toContain("12행 · 이용금액이 비어 있어요.");
  expect(html).not.toContain("분석 시작");
});
