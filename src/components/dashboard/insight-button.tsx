"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export async function requestInsight(month: string) {
  const response = await fetch("/api/insights", {
    method: "POST", credentials: "same-origin",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ month }),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(typeof result?.message === "string" ? result.message : "요약을 만들지 못했어요. 다시 시도해 주세요.");
  }
}

export function InsightButton({ month, remaining, hasInsight }: {
  month: string; remaining: number; hasInsight: boolean;
}) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function generate() {
    if (inFlight.current || remaining <= 0) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      await requestInsight(month);
      window.location.reload();
    } catch (cause) {
      setError(cause instanceof TypeError ? "연결을 확인하고 다시 시도해 주세요." :
        cause instanceof Error ? cause.message : "요약을 만들지 못했어요.");
      setPending(false);
      inFlight.current = false;
    }
  }
  return (
    <div>
      <Button onClick={generate} disabled={pending || remaining <= 0} aria-busy={pending}>
        {pending ? "요약 만드는 중…" : hasInsight ? "요약 다시 만들기" : "요약 만들기"}
      </Button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
