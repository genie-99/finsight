import { getDocument, GlobalWorkerOptions, version, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import { findHeader, headerScore, type Header, type SheetRow } from "./columns";
import { PdfPasswordError, type Table } from "./read";
import { declaredPeriod, parseDate, type StatementPeriod } from "./rows";

const LAYOUT = "PDF에서 날짜·가맹점이나 내용·원화 금액이 있는 거래 표를 구분하지 못했어요. 카드사나 은행의 CSV나 엑셀 명세서를 이용해 주세요.";
const NO_TEXT = "텍스트를 읽을 수 없는 페이지가 있어요. 스캔본은 카드사나 은행에서 글자를 선택할 수 있는 PDF로 다시 내려받아 주세요.";
const COMPLEX = "PDF가 너무 커서 읽을 수 없어요. 조회 기간을 나누어 내려받아 주세요.";
class PdfTableError extends Error {}

interface Word {
  text: string;
  x: number;
  end: number;
  y: number;
  height: number;
}

// PDF의 그리기 순서는 화면의 행·열 순서와 다를 수 있다.
async function pageLines(page: PDFPageProxy, budget: { items: number }) {
  const viewport = page.getViewport({ scale: 1 });
  const reader = page.streamTextContent().getReader();
  const words: Word[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      budget.items += value.items.length;
      if (budget.items > 250_000) throw new PdfTableError(COMPLEX);
      for (const item of value.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
        words.push({ text: item.str.trim(), x, end: x + item.width, y, height: item.height });
      }
    }
  } finally {
    reader.releaseLock();
  }
  if (!words.length) throw new PdfTableError(NO_TEXT);
  words.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: Word[][] = [];
  for (const word of words) {
    const line = lines.at(-1);
    if (line && word.y - line[0].y <= Math.min(line[0].height, word.height) * 0.32) line.push(word);
    else lines.push([word]);
  }
  return lines.map(line => line.sort((a, b) => a.x - b.x));
}

function joined(words: Word[]) {
  return words.map((word, index) => {
    const spaced = index > 0 && word.x - words[index - 1].end > word.height * 0.13;
    return (spaced ? " " : "") + word.text;
  }).join("");
}

function wordGroups(line: Word[]) {
  const groups: Word[][] = [];
  for (const word of line) {
    const group = groups.at(-1);
    const last = group?.at(-1);
    if (group && last && word.x - last.end < word.height * 0.58) group.push(word);
    else groups.push([word]);
  }
  return groups;
}

const HEADING = /^[가-힣a-zA-Z ()/]*$/;

function headings(line: Word[], number: number, next?: Word[]) {
  const groups = wordGroups(line);
  const cells = groups.map(joined);
  const header = findHeader([{ cells, number }]);
  // 제목 사이 여백의 중간을 경계로 잡아 오른쪽 정렬 금액과 비어 있는 열도 유지한다.
  const boundaries = groups.slice(1).map((group, i) => (groups[i].at(-1)!.end + group[0].x) / 2);
  if (header && headerScore(header) >= 3) return { header, boundaries, lines: 1 };
  if (next && groups.length >= 3 && next[0].y - line[0].y < line[0].height * 1.8 &&
      cells.every(cell => HEADING.test(cell))) {
    const lower = tableCells(next, boundaries);
    if (lower.every(cell => HEADING.test(cell))) {
      const wrapped = findHeader([{ number, cells: cells.map((label, i) => label + lower[i]) }]);
      if (wrapped && headerScore(wrapped) >= 3) return { header: wrapped, boundaries, lines: 2 };
    }
  }
  if (header?.account) return { header, boundaries, lines: 0 };
  return header && header.matches >= 2 ? { header, boundaries, lines: 1 } : null;
}

function tableCells(line: Word[], boundaries: number[]) {
  const groups = Array.from({ length: boundaries.length + 1 }, () => [] as Word[]);
  for (const word of line) {
    const center = (word.x + word.end) / 2;
    const index = boundaries.findIndex(edge => center < edge);
    groups[index < 0 ? boundaries.length : index].push(word);
  }
  return groups.map(joined);
}

function dateInPeriod(value: string, period: StatementPeriod) {
  const short = /^(?:(\d{2})[./-])?(\d{1,2})[./-](\d{1,2})\.?$/.exec(value);
  if (!short) return value;
  const first = Number(period.from.slice(0, 4));
  const last = Number(period.to.slice(0, 4));
  if (last - first > 2) return value;
  const hits = [];
  for (let year = first; year <= last; year++) {
    if (short[1] && year % 100 !== Number(short[1])) continue;
    const date = parseDate(`${year}-${short[2]}-${short[3]}`);
    if (date && date >= period.from && date <= period.to) hits.push(date);
  }
  return hits.length === 1 ? hits[0] : value;
}

export async function readPdf(bytes: Uint8Array, password?: string): Promise<Table> {
  const browser = typeof window !== "undefined";
  const base = browser ? `/pdfjs/${version}/` : process.cwd() + "/node_modules/pdfjs-dist/";
  if (browser) GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
  const task = getDocument({
    data: Uint8Array.from(bytes), password, verbosity: 0, stopAtErrors: true,
    cMapUrl: base + "cmaps/", cMapPacked: true, standardFontDataUrl: base + "standard_fonts/",
    useWorkerFetch: browser, useSystemFonts: false, useWasm: false,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 200) throw new PdfTableError(COMPLEX);
    const rows: SheetRow[] = [];
    const metadata: SheetRow[] = [];
    const budget = { items: 0 };
    let first: Header | undefined;
    let boundaries: number[] = [];
    let number = 0;
    let accountProblem: string | null = null;
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      try {
        const lines = await pageLines(page, budget);
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          number++;
          const layout = headings(line, number, lines[i + 1]);
          // 거래 표 위의 잔액 요약에는 필요한 열이 없다. 표를 끝까지 못 찾으면 부족한 열을 알린다.
          if (layout?.lines === 0) accountProblem ??= layout.header.account?.problem ?? null;
          else if (layout) {
            if (!first) {
              first = layout.header;
              rows.push(first.row);
            } else if (first.row.cells.join("\t") !== layout.header.row.cells.join("\t")) {
              throw new PdfTableError(LAYOUT);
            }
            boundaries = layout.boundaries;
            number += layout.lines - 1;
            i += layout.lines - 1;
            continue;
          }
          const text = joined(line);
          if (/^(?:(?:명세서|이용|조회|대상|사용|승인|거래)\s*기간|회원명|성명|이용자명|고객명|카드명의자|예금주|계좌주)/.test(text) || (!first && /예금주|계좌주/.test(text))) {
            metadata.push({ number: 0, cells: [text] });
            continue;
          }
          if (!first) continue;
          if (/^(?:page\s*)?\d+\s*\/\s*\d+(?:\s*페이지)?$/i.test(text)) continue;
          const crossesColumn = line.some(word => boundaries.some(edge =>
            word.x + word.height * 0.3 < edge && word.end - word.height * 0.3 > edge));
          // 가맹점과 회원명 등이 겹친 행은 어느 쪽 텍스트도 확인 화면에 보관하지 않는다.
          rows.push(crossesColumn
            ? { number, cells: [], ambiguousLayout: true }
            : { number, cells: tableCells(line, boundaries) });
        }
      } finally {
        page.cleanup();
      }
    }
    if (!first) throw new PdfTableError(accountProblem ?? LAYOUT);
    const period = declaredPeriod(metadata, first.row.number);
    if (period) {
      for (const row of rows.slice(1)) {
        for (const col of [first.mapping.date, first.refundDate]) {
          if (col !== null && row.cells[col]) row.cells[col] = dateInPeriod(row.cells[col], period);
        }
      }
    }
    return { rows: [...metadata, ...rows], header: first };
  } catch (error) {
    if (error instanceof PdfTableError) throw error;
    if (error instanceof Error && error.name === "PasswordException") {
      throw new PdfPasswordError(password ? "PDF 비밀번호를 다시 확인해 주세요." : "PDF를 열려면 비밀번호가 필요해요.");
    }
    throw new Error("PDF를 읽지 못했어요. 카드사나 은행에서 다시 내려받아 주세요.");
  } finally {
    await task.destroy();
  }
}
