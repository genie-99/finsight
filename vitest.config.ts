import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": fromRoot("./src"),
      // server-only의 기본 진입점은 import하는 순간 예외를 던진다. 패키지에 들어 있는 빈 모듈로 바꾼다.
      "server-only": fromRoot("./node_modules/server-only/empty.js"),
    },
  },
  test: {
    environment: "node",
    // 전체 실행에서 PGlite 초기화가 다른 테스트 파일과 CPU를 과도하게 경합하지 않게 한다.
    maxWorkers: Math.min(4, availableParallelism()),
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
