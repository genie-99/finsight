import Papa from "papaparse";
import type { WorkSheet } from "xlsx";
import { findHeader, headerScore, HEADER_SEARCH_ROWS, type Header, type SheetRow } from "./columns";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const LIMIT_MESSAGE = "파일은 10MB, 거래는 5,000건까지 읽을 수 있어요. 기간을 나누어 올려주세요.";
const EMPTY = "거래 열을 찾지 못했어요. 날짜, 가맹점, 원화 금액 열이 있는 명세서를 확인해 주세요.";

export interface Table {
  rows: SheetRow[];
  header: Header;
  excel1904?: boolean;
}

function decode(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}

function parseCsv(text: string): Table {
  // 안내문에 쉼표가 있어도 실제 거래 제목이 들어 있는 구분자를 우선한다.
  let delimiter = ",";
  let best = -1;
  for (const candidate of [",", "\t", ";", "|"]) {
    const sample = Papa.parse<string[]>(text, { delimiter: candidate, preview: HEADER_SEARCH_ROWS });
    const header = findHeader(sample.data.map((cells, i) => ({ number: i + 1, cells })));
    if (!header) continue;
    const score = headerScore(header) * 100 + Math.min(header.row.cells.length, 99);
    if (score > best) {
      delimiter = candidate;
      best = score;
    }
  }
  if (best < 0) throw new Error(EMPTY);

  const rows: SheetRow[] = [];
  let number = 0;
  Papa.parse<string[]>(text, {
    delimiter,
    step: ({ data, errors }) => {
      number++;
      if (errors.length) throw new Error(`${number}행의 CSV 따옴표를 확인해 주세요.`);
      const cells = data.map((value) => value.trim());
      if (cells.some(Boolean)) rows.push({ number, cells });
    },
  });
  const header = findHeader(rows);
  if (!header) throw new Error(EMPTY);
  if (header.account?.problem) throw new Error(header.account.problem);
  return { rows, header };
}

async function parseWorkbook(data: Uint8Array | string): Promise<Table> {
  const XLSX = await import("xlsx");
  let workbook;
  try {
    workbook = XLSX.read(data, {
      type: typeof data === "string" ? "string" : "array",
      raw: true, cellFormula: false, cellHTML: false, cellText: false,
    });
  } catch {
    throw new Error("엑셀을 읽지 못했어요. 비밀번호를 풀고 다시 저장한 파일을 올려주세요.");
  }
  function readRows(sheet: WorkSheet) {
    // !ref는 서식만 있는 먼 셀까지 포함한다. 값이 실제로 있는 셀만 방문한다.
    const cellsByRow = new Map<number, SheetRow>();
    for (const address of Object.keys(sheet)) {
      if (address.startsWith("!")) continue;
      const cell = sheet[address];
      if (cell.v == null) continue;
      const value = String(cell.v).trim();
      if (!value) continue;
      const { r, c } = XLSX.utils.decode_cell(address);
      let row = cellsByRow.get(r);
      if (!row) {
        row = { number: r + 1, cells: [] };
        cellsByRow.set(r, row);
      }
      row.cells[c] = value;
      if (cell.t === "n") (row.numeric ??= new Set()).add(c);
      if (cell.t === "e") (row.invalid ??= new Set()).add(c);
    }
    return [...cellsByRow.values()].sort((a, b) => a.number - b.number);
  }
  let fallback: Table | undefined;
  for (const name of workbook.SheetNames) {
    const rows = readRows(workbook.Sheets[name]);
    const header = findHeader(rows);
    if (!header) continue;
    const table = { rows, header, excel1904: Boolean(workbook.Workbook?.WBProps?.date1904) };
    if (headerScore(header) >= 3) return table;
    if (!fallback || headerScore(fallback.header) < headerScore(header)) fallback = table;
  }
  if (!fallback) throw new Error(EMPTY);
  if (fallback.header.account?.problem) throw new Error(fallback.header.account.problem);
  return fallback;
}

export class PdfPasswordError extends Error {
  override name = "PdfPasswordError";
}

export async function readTable(bytes: Uint8Array, filename: string, password?: string): Promise<Table> {
  if (bytes.byteLength > MAX_FILE_BYTES) throw new Error(LIMIT_MESSAGE);
  if (!/\.(csv|xlsx?|pdf)$/i.test(filename)) throw new Error("CSV, XLS, XLSX 또는 PDF 명세서를 올려주세요.");
  if (!bytes.length) throw new Error("빈 파일이에요. 거래가 있는 명세서를 올려주세요.");
  if (/\.pdf$/i.test(filename)) {
    if (!new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-")) {
      throw new Error("PDF 파일 형식을 확인해 주세요.");
    }
    const { readPdf } = await import("./pdf");
    return readPdf(bytes, password);
  }
  // ZIP(XLSX), OLE(XLS/암호화 XLSX), 구형 BIFF 스트림을 확장자와 별개로 확인한다.
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf) ||
      (bytes[0] === 0x09 && [0x00, 0x02, 0x04, 0x08].includes(bytes[1]))) {
    return parseWorkbook(bytes);
  }
  const text = decode(bytes);
  if (/^\s*</.test(text) && /<(table\b|(?:\w+:)?Workbook\b)/i.test(text)) return parseWorkbook(text);
  if (text.includes("\0")) throw new Error("파일 형식을 읽을 수 없어요. CSV 또는 엑셀로 다시 저장해 주세요.");
  return parseCsv(text);
}
