import type { Transaction } from "@/types/transaction";

const MASK = "****";

/** 이보다 짧은 숫자는 상호(GS25, 11번가)나 연월(2026-01)일 수 있어 남긴다. */
const MIN_SENSITIVE_LENGTH = 7;

// 숫자(전각 포함) 또는 이미 가려진 자리. x는 영단어의 일부가 아니고 두 번 이상 이어질 때만 가린 자리로 본다.
const DIGIT = String.raw`(?:[\p{Nd}*＊●•○]|(?<![a-z])x{2,}(?![a-z]))`;
const SEPARATOR = String.raw`\s*[-‐‑‒–—−－_.)]\s*`;

// 기호로 이어진 숫자는 모두 한 번호로 본다. 공백으로만 이어진 한두 자리는 번호의 가운데에 있거나
// 지역번호(02)일 때만 포함한다. "GS25 010-…"의 25와 "010-… 2호점"의 2를 남기기 위해서다.
const NUMBER_RUN = new RegExp(
  `(?:${DIGIT}{3,}|0\\p{Nd}|${DIGIT}+(?=${SEPARATOR}${DIGIT}))` +
    `(?:${SEPARATOR}${DIGIT}+|\\s+(?:${DIGIT}{1,2}\\s+)?${DIGIT}{3,})*`,
  "giu",
);

function maskOnce(text: string): string {
  return text.replace(NUMBER_RUN, (run) => {
    const length = run.replace(/[^\p{Nd}*＊●•○x]/giu, "").length;
    return length >= MIN_SENSITIVE_LENGTH && /\p{Nd}/u.test(run) ? MASK : run;
  });
}

/** 카드·계좌·전화·주민등록번호처럼 긴 숫자를 `****`로 가린다. 일부만 가려진 번호도 마저 가린다. */
export function maskSensitiveNumbers(text: string): string {
  // 가린 자리가 옆의 숫자와 이어져 다시 걸릴 수 있다. 변하지 않을 때까지 반복해 재적용해도 결과가 같게 한다.
  // 가릴 때마다 글자 수가 줄어들므로 반드시 끝난다.
  let current = text;
  let next = maskOnce(current);
  while (next !== current) {
    current = next;
    next = maskOnce(current);
  }
  return current;
}

/** 원본 행을 넘겨받아도 허용한 거래 필드만 반환한다. */
export function sanitizeTransaction({ occurredOn, merchant, amountKrw }: Transaction): Transaction {
  return { occurredOn, merchant: maskSensitiveNumbers(merchant), amountKrw };
}
