"use client";

import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AlertIcon, FileIcon } from "@/components/ui/icons";
import { formatDate, formatKrw } from "@/lib/format";
import {
  columnOptions,
  hasDistinctColumns,
  initialUploadState,
  uploadReducer,
  type Column,
  type ExampleFile,
  type Mapping,
  type UploadAction,
  type UploadError,
  type UploadSample,
  type UploadState,
} from "@/lib/upload-flow";
import { maskSensitiveNumbers } from "@/lib/masking";
import {
  ACCOUNT_SOURCE_PREFIX, confirmStatement, readStatement, MAX_FILE_BYTES, type CancellationMode, type StatementFile,
  type StatementMapping, type StatementPeriod, type StatementPreview,
} from "@/lib/statement";
import { issuerIn } from "@/lib/statement/account";
import { LIMIT_MESSAGE, PdfPasswordError } from "@/lib/statement/read";
import { exampleRows, summarizeSamplePeriod } from "./sample-statement";
import styles from "./upload.module.css";

type Send = Dispatch<UploadAction>;
const choices: { file: ExampleFile; label: string; detail: string }[] = [
  { file: "automatic", label: "신한카드 파일", detail: "자동 인식" },
  { file: "manual", label: "다른 카드사 파일", detail: "열 직접 선택" },
  { file: "password", label: "비밀번호 걸린 파일", detail: "암호 오류" },
  { file: "partial", label: "일부 행을 못 읽은 파일", detail: "금액 누락" },
];
const fields: { key: keyof Mapping; label: string }[] = [
  { key: "date", label: "날짜" },
  { key: "merchant", label: "가맹점" },
  { key: "amount", label: "원화 이용금액" },
];
const announcements = {
  file: "예시 파일을 선택해 주세요.",
  columns: "명세서 열을 선택해 주세요.",
  confirm: "분석할 내역을 확인해 주세요.",
  analyzing: "예시 대시보드로 이동해요.",
};

function OtherFile({ dispatch }: { dispatch: Send }) {
  return (
    <Button variant="secondary" onClick={() => dispatch({ type: "reset" })}>
      다른 파일
    </Button>
  );
}

function ChooseFile({
  error,
  dispatch,
  remaining,
}: {
  error: UploadError | null;
  dispatch: Send;
  remaining: number;
}) {
  return (
    <>
      <h1 tabIndex={-1}>
        명세서 올리기. <span>카드사나 은행에서 받은 파일로 시작해요.</span>
      </h1>
      <div className="file-well">
        <FileIcon width="32" height="32" />
        <h2 className="card-title">카드·계좌 명세서 파일</h2>
        <p className="caption">CSV, XLS, XLSX, PDF</p>
        <Button disabled>파일 고르기</Button>
      </div>
      <p>미리보기에서는 파일을 읽지 않아요. 아래 예시로 눌러보세요.</p>
      <fieldset className={styles.examples}>
        <legend>예시 파일 · 지어낸 명세서</legend>
        <div className={styles.choices}>
          {choices.map(({ file, label, detail }) => (
            <button type="button" key={file} onClick={() => dispatch({ type: "choose", file })}>
              <strong>{label}</strong>
              <span>{detail}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {error && (
        <div role="alert" className={styles.error}>
          <AlertIcon />
          <div>
            {error === "password" ? (
              <strong>비밀번호를 풀고 다시 저장한 파일을 올려주세요.</strong>
            ) : (
              <>
                <strong>기존 내역을 보존했어요. 표시된 행을 고친 뒤 다시 올려주세요.</strong>
                <p>기존 내역과 기간이 겹쳐요. 12행 · 이용금액이 비어 있어요.</p>
              </>
            )}
          </div>
        </div>
      )}
      <p className="caption">이번 달 업로드 {remaining}회 남음</p>
    </>
  );
}

function ChooseColumns({ sample, dispatch }: { sample: UploadSample; dispatch: Send }) {
  return (
    <>
      <h1 tabIndex={-1}>
        열을 골라 주세요. <span>날짜, 가맹점, 금액.</span>
      </h1>
      <Card>
        <table className={styles.preview}>
          <caption>예시 명세서의 거래 4건</caption>
          <thead>
            <tr>
              {columnOptions.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {exampleRows.map((row) => (
              <tr key={row.merchant}>
                <td>{formatDate(row.date)}</td>
                <td>{row.merchant}</td>
                <td>{formatKrw(row.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.hint}>
          각 항목에 해당하는 열을 하나씩 골라 주세요. 같은 열은 두 번 쓸 수 없어요.
        </p>
        <div className={styles.selects}>
          {fields.map(({ key, label }) => (
            <label key={key}>
              {label}
              <select
                value={sample.mapping[key]}
                onChange={(event) =>
                  dispatch({ type: "map", field: key, column: event.currentTarget.value as Column })
                }
              >
                <option value="">열 고르기</option>
                {columnOptions.map((column) => (
                  <option key={column}>{column}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="actions">
          <Button
            disabled={!hasDistinctColumns(sample.mapping)}
            onClick={() => dispatch({ type: "confirmColumns" })}
          >
            다음
          </Button>
          <OtherFile dispatch={dispatch} />
        </div>
      </Card>
    </>
  );
}

function StatementInputs({ account = false, alias, aliases, onAliasChange, period, onPeriodChange }: {
  account?: boolean;
  alias: string;
  aliases?: string[];
  onAliasChange: (value: string) => void;
  period: StatementPeriod;
  onPeriodChange: (period: StatementPeriod) => void;
}) {
  return (
    <div className={styles.inputs}>
      <label>
        {account ? "계좌 별칭" : "카드 별칭"}
        <input type="text" maxLength={account ? 30 - ACCOUNT_SOURCE_PREFIX.length : 30} autoComplete="off" required value={alias}
          list={aliases?.length ? "previous-aliases" : undefined} placeholder={account ? "생활비 통장" : "생활비 카드"}
          onChange={event => onAliasChange(event.currentTarget.value)}
          onBlur={() => onAliasChange(maskSensitiveNumbers(alias.trim()))} />
      </label>
      {aliases && aliases.length > 0 && (
        <datalist id="previous-aliases">{aliases.map(name => <option key={name} value={name} />)}</datalist>
      )}
      <div className={styles.period}>
        <label>
          시작일
          <input type="date" required value={period.from} max={period.to || undefined}
            onChange={event => onPeriodChange({ ...period, from: event.currentTarget.value })} />
        </label>
        <label>
          종료일
          <input type="date" required value={period.to} min={period.from || undefined}
            onChange={event => onPeriodChange({ ...period, to: event.currentTarget.value })} />
        </label>
      </div>
    </div>
  );
}

function StatementTotals({ totals }: { totals: ReturnType<typeof periodTotals> }) {
  return (
    <dl className="detail-list">
      <div>
        <dt>거래 수</dt>
        <dd>{totals.count}건</dd>
      </div>
      <div>
        <dt>결제 합계</dt>
        <dd>{formatKrw(totals.paid)}</dd>
      </div>
      <div>
        <dt>취소·환불</dt>
        <dd>{formatKrw(totals.refunded)}</dd>
      </div>
      <div>
        <dt>기간 밖이라 뺀 거래</dt>
        <dd>
          {totals.excludedCount}건 · {formatKrw(totals.excludedAmount)}
        </dd>
      </div>
    </dl>
  );
}

function ConfirmStatement({
  sample,
  dispatch,
  remaining,
}: {
  sample: UploadSample;
  dispatch: Send;
  remaining: number;
}) {
  const [alias, setAlias] = useState("생활비 카드");
  const [period, setPeriod] = useState({ from: "2026-11-01", to: "2026-11-30" });
  const { from, to } = period;
  const validPeriod = Boolean(from && to && from <= to);
  const totals = summarizeSamplePeriod(from, to);
  const canAnalyze = Boolean(alias.trim() && validPeriod && totals.count);

  return (
    <>
      <h1 tabIndex={-1}>
        이대로 올릴까요? <span>열과 기간을 확인해 주세요.</span>
      </h1>
      <Card>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (canAnalyze) dispatch({ type: "analyze" });
          }}
        >
          <p>
            <strong>{sample.file === "automatic" ? "신한카드_11월.xlsx" : "카드이용내역_11월.csv"}</strong>
          </p>
          <p className="caption">
            {sample.file === "automatic" ? "자동 인식" : "직접 선택"} ·{" "}
            {fields.map(({ key }) => sample.mapping[key]).join(" · ")}
          </p>
          <StatementInputs alias={alias} onAliasChange={setAlias} period={period} onPeriodChange={setPeriod} />
          <div aria-live="polite" aria-atomic="true">
            {validPeriod ? (
              <StatementTotals totals={totals} />
            ) : (
              <p className={styles.hint}>시작일과 종료일을 날짜순으로 입력해 주세요.</p>
            )}
            {validPeriod && !totals.count && (
              <p className={styles.hint}>이 기간에 거래가 없어요. 날짜를 다시 골라 주세요.</p>
            )}
          </div>
          <p className={styles.notice}>카드번호와 이용자 이름은 보내지 않아요.</p>
          <div className="actions">
            <Button type="submit" disabled={!canAnalyze}>
              분석 시작
            </Button>
            <OtherFile dispatch={dispatch} />
          </div>
          <p className={styles.hint}>
            이번 달 업로드 {remaining}회 남음 · 미리보기에서는 횟수를 쓰지 않아요.
          </p>
        </form>
      </Card>
    </>
  );
}

export function UploadStep({
  state,
  dispatch,
  remaining,
}: {
  state: UploadState;
  dispatch: Send;
  remaining: number;
}) {
  switch (state.step) {
    case "file":
      return <ChooseFile error={state.error} dispatch={dispatch} remaining={remaining} />;
    case "columns":
      return <ChooseColumns sample={state.sample} dispatch={dispatch} />;
    case "confirm":
      return <ConfirmStatement sample={state.sample} dispatch={dispatch} remaining={remaining} />;
    case "analyzing":
      return (
        <>
          <h1 tabIndex={-1}>예시 결과를 열고 있어요.</h1>
          <p>잠시 뒤 예시 대시보드로 이동해요.</p>
        </>
      );
  }
}

export function UploadWorkflow({ dashboardHref, remaining }: { dashboardHref: string; remaining: number }) {
  const [state, dispatch] = useReducer(uploadReducer, initialUploadState);
  const container = useRef<HTMLDivElement>(null);
  const previousStep = useRef(state.step);
  useEffect(() => {
    if (state.step !== previousStep.current) {
      previousStep.current = state.step;
      container.current?.querySelector("h1")?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    if (state.step === "analyzing") {
      const timer = window.setTimeout(() => window.location.replace(dashboardHref), 1500);
      return () => window.clearTimeout(timer);
    }
  }, [state.step, dashboardHref]);

  return (
    <section
      className="form-page"
      aria-label="명세서 올리기"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => event.preventDefault()}
    >
      <div className="workflow" ref={container}>
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {announcements[state.step]}
        </div>
        <UploadStep state={state} dispatch={dispatch} remaining={remaining} />
      </div>
    </section>
  );
}

const unknownSave = "저장 여부를 확인하지 못했어요. 잠시 뒤 대시보드에서 확인해 주세요.";

export async function readMemberFile(file: File, password?: string) {
  if (file.size > MAX_FILE_BYTES) throw new Error(LIMIT_MESSAGE);
  return readStatement(new Uint8Array(await file.arrayBuffer()), file.name, password);
}

class AnalysisError extends Error {
  constructor(message: string, readonly reason = "") {
    super(message);
  }
}

export async function analyzeStatement(preview: StatementPreview, alias: string, period: StatementPeriod,
  excludedRows?: ReadonlySet<number>) {
  const { request } = confirmStatement(preview, alias, period, excludedRows);
  let response: Response;
  try {
    response = await fetch("/api/analyses", {
      method: "POST", credentials: "same-origin", redirect: "error",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(request),
    });
  } catch {
    throw new AnalysisError(unknownSave, "unknown");
  }
  const body = await response.json().catch(() => null);
  if (response.status === 401) throw new AnalysisError("로그인한 뒤 파일을 다시 선택해 주세요.", "anonymous");
  if (!response.ok) {
    throw new AnalysisError(typeof body?.message === "string" ? body.message : unknownSave, body?.error ?? "unknown");
  }
  if (body?.classificationMethod !== "local" && body?.classificationMethod !== "claude") {
    throw new AnalysisError(unknownSave, "unknown");
  }
  window.location.replace("/dashboard");
}

function readPreview(file: StatementFile, mapping: StatementMapping, mode?: CancellationMode) {
  try {
    return { preview: file.preview(mapping, mode), error: "" };
  } catch (cause) {
    return { preview: null, error: cause instanceof Error ? cause.message : "열을 확인해 주세요." };
  }
}

type Entry = NonNullable<StatementPreview["account"]>["entries"][number];

export function defaultExcluded(preview: StatementPreview): ReadonlySet<number> {
  return new Set(preview.account?.entries.filter(entry => entry.excluded).map(entry => entry.row));
}

export function toggleRow(excluded: ReadonlySet<number>, row: number): ReadonlySet<number> {
  const next = new Set(excluded);
  if (!next.delete(row)) next.add(row);
  return next;
}

export function selectedTransactions(preview: StatementPreview, excluded: ReadonlySet<number>) {
  return preview.account
    ? preview.account.entries.filter(entry => !excluded.has(entry.row)).map(entry => entry.transaction)
    : preview.transactions;
}

export function periodTotals(transactions: StatementPreview["transactions"], { from, to }: StatementPeriod) {
  const totals = { count: 0, paid: 0, refunded: 0, excludedCount: 0, excludedAmount: 0 };
  for (const { occurredOn, amountKrw } of transactions) {
    if (occurredOn < from || occurredOn > to) {
      totals.excludedCount++;
      totals.excludedAmount += amountKrw;
    } else {
      totals.count++;
      totals.paid += Math.max(0, amountKrw);
      totals.refunded += Math.min(0, amountKrw);
    }
  }
  return totals;
}

/** 통장에서 돈이 나갔지만 아직 명세서를 올리지 않은 카드사 */
export function missingCards(preview: StatementPreview, { from, to }: StatementPeriod, aliases: readonly string[]) {
  const uploaded = new Set(aliases.filter(name => !name.startsWith(ACCOUNT_SOURCE_PREFIX)).map(issuerIn));
  const totals = new Map<string, number>();
  for (const { issuer, transaction: { occurredOn, amountKrw } } of preview.account?.entries ?? []) {
    if (!issuer || uploaded.has(issuer) || occurredOn < from || occurredOn > to) continue;
    totals.set(issuer, (totals.get(issuer) ?? 0) + amountKrw);
  }
  return [...totals].map(([issuer, amountKrw]) => ({ issuer, amountKrw }));
}

function MissingCards({ cards }: { cards: ReturnType<typeof missingCards> }) {
  if (!cards.length) return null;
  return <section className={styles.notice} aria-label="아직 올리지 않은 카드">
    {cards.map(({ issuer, amountKrw }) => <strong key={issuer}>통장에서 {issuer}로 {formatKrw(amountKrw)}이 나갔어요.</strong>)}
    <p>카드 명세서도 올리면 어디에 썼는지 볼 수 있어요. 그때 카드값이 두 번 더해지지 않도록, 분석할 거래에 남은 카드 대금은 빼 주세요.</p>
  </section>;
}

const exclusionReason = { card_bill: "카드 대금", own_transfer: "본인 계좌 이체" };
const ENTRY_PAGE = 50;

function EntryList({ entries, action, onToggle }: {
  entries: Entry[]; action: "다시 넣기" | "빼기"; onToggle: (row: number) => void;
}) {
  const [limit, setLimit] = useState(ENTRY_PAGE);
  return <>
    <ul className={styles.entries}>{entries.slice(0, limit).map(({ row, transaction, excluded, issuer }) => {
      const { occurredOn, merchant, amountKrw } = transaction;
      const reason = action === "다시 넣기" ? (excluded ? exclusionReason[excluded] : "직접 뺐어요") : "";
      const note = [reason !== merchant && reason, issuer && `${issuer}로 나간 돈`].filter(Boolean).join(" · ");
      return <li key={row}>
        <span>
          <strong>{merchant}</strong>
          <small>{formatDate(occurredOn)}{note && ` · ${note}`}</small>
        </span>
        <span>{formatKrw(amountKrw)}</span>
        <button type="button" onClick={() => onToggle(row)}
          aria-label={`${formatDate(occurredOn)} ${merchant} ${formatKrw(amountKrw)} ${action}`}>{action}</button>
      </li>;
    })}</ul>
    {entries.length > limit && <Button size="sm" variant="secondary" onClick={() => setLimit(limit + ENTRY_PAGE)}>
      {entries.length - limit}건 더 보기
    </Button>}
  </>;
}

function AccountEntries({ account, excluded, period, onToggle }: {
  account: NonNullable<StatementPreview["account"]>; excluded: ReadonlySet<number>;
  period: StatementPeriod; onToggle: (row: number) => void;
}) {
  const inPeriod = account.entries.filter(({ transaction: { occurredOn } }) => occurredOn >= period.from && occurredOn <= period.to);
  const removed = inPeriod.filter(entry => excluded.has(entry.row));
  const kept = inPeriod.filter(entry => !excluded.has(entry.row));
  const removedKrw = removed.reduce((sum, entry) => sum + entry.transaction.amountKrw, 0);
  return <>
    <section className={styles.notice} aria-label="지출에서 뺀 거래">
      <strong>지출에서 뺀 거래 {removed.length}건 · {formatKrw(removedKrw)}</strong>
      <p>카드 대금과 본인 계좌로 보낸 돈은 지출에서 빼요. 잘못 빠졌다면 다시 넣어 주세요.</p>
      {removed.length > 0 && <EntryList entries={removed} action="다시 넣기" onToggle={onToggle} />}
    </section>
    {kept.length > 0 && <details className={styles.kept}>
      <summary>분석할 거래 {kept.length}건 보기</summary>
      <EntryList entries={kept} action="빼기" onToggle={onToggle} />
    </details>}
    {account.depositCount > 0 && <p className={styles.hint}>입금 {account.depositCount}건은 저장하지 않아요.</p>}
  </>;
}

type ReviewProps = { aliases: string[]; remaining: number };
export function StatementReview({ file, aliases, remaining, onReset }: ReviewProps & {
  file: StatementFile; onReset: () => void;
}) {
  const [mapping, setMapping] = useState(file.mapping);
  const [mode, setMode] = useState<CancellationMode>();
  const [alias, setAlias] = useState("");
  const [chosenPeriod, setChosenPeriod] = useState<StatementPeriod>();
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(() =>
    file.kind === "account" ? defaultExcluded(file.preview(file.mapping)) : new Set());
  const [failure, setFailure] = useState<AnalysisError | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const { preview, error } = useMemo(() => readPreview(file, mapping, mode), [file, mapping, mode]);
  const period = chosenPeriod ?? preview?.suggestedPeriod ?? { from: "", to: "" };
  const validPeriod = Boolean(period.from && period.to && period.from <= period.to);
  const isAccount = file.kind === "account";
  const knownAliases = isAccount
    ? aliases.filter(name => name.startsWith(ACCOUNT_SOURCE_PREFIX)).map(name => name.slice(ACCOUNT_SOURCE_PREFIX.length))
    : aliases.filter(name => !name.startsWith(ACCOUNT_SOURCE_PREFIX));
  const totals = preview && validPeriod ? periodTotals(selectedTransactions(preview, excluded), period) : null;
  const blocked = ["anonymous", "consent", "attempt_limit", "usage_limit", "busy", "overlap"].includes(failure?.reason ?? "");
  const canSubmit = !pending && !blocked && remaining > 0 && Boolean(
    alias.trim() && totals?.count && !preview?.needsCancellationMode,
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || !preview || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailure(null);
    try {
      await analyzeStatement(preview, alias, period, isAccount ? excluded : undefined);
    } catch (cause) {
      setFailure(cause instanceof AnalysisError ? cause : new AnalysisError(cause instanceof Error ? cause.message : unknownSave));
      setPending(false);
      inFlight.current = false;
    }
  }
  function clearEditableFailure() {
    // 같은 파일이 겹친 경우에는 별칭·기간을 바로잡거나 파일을 다시 골라야 한다.
    if (failure?.reason === "overlap" || !blocked) setFailure(null);
  }
  return (
    <Card>
      <form onSubmit={submit} onChange={clearEditableFailure}>
        <fieldset disabled={pending}>
          <legend className="card-title">{isAccount ? "계좌 명세서의 거래와 기간을 확인해 주세요." : "열과 기간을 확인해 주세요."}</legend>
          {isAccount ? <div className={styles.notice}>
            <p>송금 상대의 이름은 ‘계좌이체’로 바꿔 보내요. 드물게 남은 이름이 보이면 그 거래를 빼 주세요.</p>
            <p>같은 체크카드의 카드사 명세서를 이미 올렸다면 두 번 집계돼요. 둘 중 하나만 올려 주세요.</p>
          </div> : <div className={styles.selects}>
            {fields.map(({ key, label }) => (
              <label key={key}>{label}
                <select value={mapping[key] ?? ""} onChange={event => {
                  const value = event.currentTarget.value;
                  setMapping({ ...mapping, [key]: value === "" ? null : Number(value) });
                  setChosenPeriod(undefined);
                  setMode(undefined);
                }}>
                  <option value="">열 고르기</option>
                  {file.columns.map(col => <option key={col.index} value={col.index}>{col.label}</option>)}
                </select>
              </label>
            ))}
          </div>}
          {error && <p role="status" className={styles.hint}>{error}</p>}
          {preview && <>
            {preview.billingAmountOnly && <p className={styles.notice}>이번 달 청구금액만 있는 명세서예요. 할부의 전체 이용금액과 다를 수 있어요.</p>}
            {(preview.needsCancellationMode || mode) && (
              <fieldset className={styles.cancellation}>
                <legend>취소 거래가 어떻게 표시돼 있나요?</legend>
                {([["changed", "원래 승인 행에 취소 표시"], ["separate", "별도 전표로 환불 표시"]] as const).map(([value, label]) =>
                  <label key={value}>
                    <input type="radio" name="cancellation" value={value} checked={mode === value}
                      onChange={() => { setMode(value); setChosenPeriod(undefined); }} /> {label}
                  </label>)}
              </fieldset>
            )}
            {!isAccount && preview.transactions.length > 0 && <table className={styles.preview}>
              <caption>읽은 거래 미리보기 · 처음 {Math.min(preview.transactions.length, 3)}건</caption>
              <thead><tr><th scope="col">날짜</th><th scope="col">가맹점</th><th scope="col">금액</th></tr></thead>
              <tbody>{preview.transactions.slice(0, 3).map((row, index) => <tr key={index}>
                <td>{formatDate(row.occurredOn)}</td><td>{row.merchant}</td><td>{formatKrw(row.amountKrw)}</td>
              </tr>)}</tbody>
            </table>}
            {preview.errors.length > 0 && <div className={styles.notice} role="status">
              <strong>읽지 못한 행 {preview.errors.length}건</strong>
              <p>원본에서 아래 행을 고쳐 다시 고를 수 있어요. 기존 기간과 겹치면 내역을 보존해요.</p>
              <ul className={styles.rowErrors}>{preview.errors.map(item => <li key={item.row}>{item.row}행 · {item.reason}</li>)}</ul>
            </div>}
            <StatementInputs account={isAccount} alias={alias} aliases={knownAliases} onAliasChange={setAlias}
              period={period} onPeriodChange={setChosenPeriod} />
            <p className={styles.hint}>같은 {isAccount ? "계좌" : "카드"} 별칭의 이 기간 내역을 교체해요. 별칭에는 이름을 넣지 마세요.</p>
            {preview.account && validPeriod && <AccountEntries account={preview.account} excluded={excluded} period={period}
              onToggle={row => { setExcluded(current => toggleRow(current, row)); clearEditableFailure(); }} />}
            {preview.account && validPeriod && <MissingCards cards={missingCards(preview, period, aliases)} />}
            <div aria-live="polite">
              {totals && <StatementTotals totals={totals} />}
              {!preview.needsCancellationMode && ((!isAccount && !preview.transactions.length) || totals?.count === 0)
                ? <p className={styles.hint}>분석할 거래가 없어요. {isAccount ? "뺀 거래와 기간을" : "열과 기간을"} 확인해 주세요.</p>
                : !validPeriod && <p className={styles.hint}>시작일과 종료일을 날짜순으로 입력해 주세요.</p>}
            </div>
          </>}
          {failure && <div role="alert" className={styles.notice}>
            <strong>{failure.message}</strong>{" "}
            {failure.reason === "anonymous" && <Link href="/login">로그인</Link>}
            {failure.reason === "consent" && <Link href="/consent">가입 동의</Link>}
            {["unknown", "busy"].includes(failure.reason) && <Link href="/dashboard">대시보드 보기</Link>}
          </div>}
          <div className="actions">
            <Button type="submit" disabled={!canSubmit} aria-busy={pending}>{pending ? "분석 중…" : failure && !blocked ? "다시 시도" : "분석 시작"}</Button>
            <Button variant="secondary" onClick={onReset}>다른 파일</Button>
          </div>
          <p className={styles.hint}>이번 달 업로드 {remaining}회 남음</p>
        </fieldset>
      </form>
    </Card>
  );
}

export function MemberUpload({ aliases, remaining, notice }: ReviewProps & { notice: string }) {
  const [file, setFile] = useState<StatementFile | null>(null);
  const [reading, setReading] = useState(false);
  const [lockedPdf, setLockedPdf] = useState<File | null>(null);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  async function choose(selected: File, password?: string) {
    setError("");
    setReading(true);
    try {
      setFile(await readMemberFile(selected, password));
      setLockedPdf(null);
    } catch (cause) {
      setLockedPdf(cause instanceof PdfPasswordError ? selected : null);
      setError(cause instanceof Error ? cause.message : "파일을 읽지 못했어요. 다시 선택해 주세요.");
    } finally {
      setReading(false);
    }
  }
  return (
    <section className="form-page"><div className="workflow">
      <h1>명세서 올리기.</h1>
      <p>내 파일의 거래로 지출을 계산해요. {notice}</p>
      {file ? (
        <StatementReview file={file} aliases={aliases} remaining={remaining} onReset={() => setFile(null)} />
      ) : (
        <div className="file-well">
          <FileIcon width="32" height="32" />
          <h2 className="card-title">카드·계좌 명세서 파일</h2>
          <p className="caption">CSV, XLS, XLSX, PDF · 최대 10MB, 5,000건</p>
          <p>신용카드를 주로 쓰면 카드 파일, 체크카드를 주로 쓰면 통장 파일을 올려 주세요. 둘 다 쓰면 하나씩 올릴 수 있어요.</p>
          <p className="caption">
            어떤 카드와 계좌가 있는지 모르겠다면{" "}
            <a href="https://www.payinfo.or.kr" target="_blank" rel="noreferrer">어카운트인포</a>에서 확인해 보세요.
          </p>
          <p>파일은 브라우저에서 읽어요. 열과 기간을 확인하고 분석을 시작하면 가린 거래만 보내요.</p>
          <p className="caption">PDF는 글자를 선택할 수 있는 카드사·은행 명세서를 지원해요.</p>
          <input type="file" hidden ref={picker} accept=".csv,.xls,.xlsx,.pdf" aria-label="카드·계좌 명세서 파일"
            disabled={reading || remaining <= 0} onChange={event => {
              const selected = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (selected) void choose(selected);
            }} />
          {lockedPdf && <form className={styles.inputs} onSubmit={event => {
            event.preventDefault();
            const form = event.currentTarget;
            const password = new FormData(form).get("pdfPassword");
            form.reset();
            if (typeof password === "string" && password) void choose(lockedPdf, password);
          }}>
            <label>PDF 비밀번호
              <input required type="password" name="pdfPassword" autoComplete="off" disabled={reading} />
            </label>
            <p className="caption">비밀번호는 이 기기에서 파일을 열 때만 사용해요.</p>
            <Button type="submit" disabled={reading}>PDF 열기</Button>
          </form>}
          <Button disabled={reading || remaining <= 0} onClick={() => picker.current?.click()}>
            {reading ? "읽는 중…" : lockedPdf ? "다른 파일" : "파일 고르기"}
          </Button>
          <p className="caption">이번 달 업로드 {remaining}회 남음</p>
          {error && <p role="alert"><strong>{error}</strong></p>}
        </div>
      )}
      <Link className="text-link" href="/sample">지어낸 데이터로 만든 샘플 보기</Link>
    </div></section>
  );
}
