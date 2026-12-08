"use client";

import { useEffect, useReducer, useRef, useState, type Dispatch } from "react";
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
  { key: "amount", label: "금액" },
];
const announcements = {
  file: "예시 파일을 선택해 주세요.",
  columns: "명세서 열을 선택해 주세요.",
  confirm: "분석할 내역을 확인해 주세요.",
  analyzing: "분석 중이에요. 곧 대시보드로 이동해요.",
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
        명세서 올리기. <span>카드사에서 받은 파일로 시작해요.</span>
      </h1>
      <div className="file-well">
        <FileIcon width="32" height="32" />
        <h2 className="card-title">카드 명세서 파일</h2>
        <p className="caption">CSV, XLS, XLSX</p>
        <Button disabled>파일 고르기</Button>
      </div>
      <p>미리보기에서는 파일을 읽지 않아요. 아래 예시로 눌러보세요.</p>
      <fieldset className={styles.examples}>
        <legend>예시 파일</legend>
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
  const [from, setFrom] = useState("2026-11-01");
  const [to, setTo] = useState("2026-11-30");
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
          <div className={styles.inputs}>
            <label>
              카드 별칭
              <input
                type="text"
                maxLength={30}
                autoComplete="off"
                required
                value={alias}
                onChange={(event) => setAlias(event.currentTarget.value)}
              />
            </label>
            <div className={styles.period}>
              <label>
                시작일
                <input
                  type="date"
                  required
                  value={from}
                  max={to || undefined}
                  onChange={(event) => setFrom(event.currentTarget.value)}
                />
              </label>
              <label>
                종료일
                <input
                  type="date"
                  required
                  value={to}
                  min={from || undefined}
                  onChange={(event) => setTo(event.currentTarget.value)}
                />
              </label>
            </div>
          </div>
          <div aria-live="polite" aria-atomic="true">
            {validPeriod ? (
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
          <h1 tabIndex={-1}>분석 중이에요.</h1>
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
