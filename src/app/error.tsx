"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="section center">
      <div className="wrap">
        <h1>화면을 불러오지 못했어요.</h1>
        <div className="actions">
          <Button onClick={reset}>다시 시도</Button>
        </div>
      </div>
    </section>
  );
}
