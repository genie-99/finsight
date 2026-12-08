import { expect, it } from "vitest";
import { SERVICE_NAME } from "./site";
it("화면이 공유하는 서비스 이름을 제공한다", () => expect(SERVICE_NAME).toBe("Finsight"));
