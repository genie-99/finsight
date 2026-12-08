"use client";

import { useReducer } from "react";
import { Button } from "@/components/ui/button";
import { formatDate, formatKrw } from "@/lib/format";

type Delivery = { events: { key: string; amount: number }[] };
type DemoState = { step: number; collectionsRun: number; ledger: Map<string, number> };

export function advanceDemo(state: DemoState, delivery: Delivery | null): DemoState {
  if (!delivery) return { ...state, step: -1 };
  const ledger = new Map(state.ledger);
  for (const { key, amount } of delivery.events) {
    if (!ledger.has(key)) ledger.set(key, amount);
  }
  return { step: state.step + 1, collectionsRun: state.collectionsRun + 1, ledger };
}

export function VirtualCardDemo({ collections }: { collections: Delivery[] }) {
  const [{ step, ledger, collectionsRun }, receive] = useReducer(advanceDemo, {
    step: -1, collectionsRun: 0, ledger: new Map<string, number>(),
  });
  const current = collections[step];
  const exampleDay = new Date(Date.UTC(2026, 11, collectionsRun)).toISOString().slice(0, 10);
  const total = [...ledger.values()].reduce((sum, amount) => sum + amount, 0);
  return <div className="mt-4">
    <p>예시 데이터와 예시 시각으로 가상 카드의 정기 수집을 체험해 보세요.</p>
    {current ? <>
      <p role="status">마지막 수집 (예시 시각) · {formatDate(exampleDay)} 오전 9시<br />
        반영된 거래 {ledger.size}건 · 순지출 {formatKrw(total)}</p>
      <div className="flex flex-wrap gap-x-2">
        {step + 1 < collections.length &&
          <Button size="sm" onClick={() => receive(collections[step + 1])}>다음 예시 수집</Button>}
        <Button size="sm" variant="secondary" onClick={() => receive(null)}>가상 카드 연결 해제</Button>
      </div>
    </> : <form onSubmit={event => { event.preventDefault(); receive(collections[0]); }}>
      <label className="account-check"><input required type="checkbox" />가상 카드의 승인·취소 정기 전송에 동의해요.</label>
      <Button size="sm" type="submit">가상 카드 연결</Button>
    </form>}
  </div>;
}
