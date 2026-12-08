import { cpSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const source = dirname(fileURLToPath(import.meta.resolve("pdfjs-dist/package.json")));
const { version } = JSON.parse(readFileSync(join(source, "package.json"), "utf8"));
const destination = fileURLToPath(new URL(`../public/pdfjs/${version}/`, import.meta.url));
mkdirSync(destination, { recursive: true });
cpSync(join(source, "legacy/build/pdf.worker.min.mjs"), join(destination, "pdf.worker.min.mjs"));
for (const directory of ["cmaps", "standard_fonts"]) {
  cpSync(join(source, directory), join(destination, directory), { recursive: true });
}
