import { expect, it } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import { LockIcon, FileIcon, AlertIcon } from "./icons";
it("아이콘과 함께 표시하는 안내를 중복해서 읽지 않는다", () => {
  for (const Icon of [LockIcon, FileIcon, AlertIcon])
    expect(render(<Icon />)).toContain('aria-hidden="true"');
});
