"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { allRequiredAgreed, requiredAgreements, TERMS_VERSION } from "@/lib/consent";

export function ConsentForm({ action }: { action?: (form: FormData) => Promise<void> }) {
  const [checked, setChecked] = useState(() => requiredAgreements.map(() => false));
  const agreed = allRequiredAgreed(checked);

  return (
    <form action={action ?? "/upload"} method={action ? undefined : "get"} className="account-consent">
      {action && <input type="hidden" name="termsVersion" value={TERMS_VERSION} />}
      <label className="account-check account-check-all">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => {
            const selected = event.currentTarget.checked;
            setChecked(requiredAgreements.map(() => selected));
          }}
        />
        모두 동의해요
      </label>
      {requiredAgreements.map((item, index) => (
        <div key={item.id} className="account-consent-row">
          <label className="account-check">
            <input
              type="checkbox"
              name={action ? item.id : undefined}
              required
              checked={checked[index]}
              onChange={(event) => {
                const selected = event.currentTarget.checked;
                setChecked((previous) => previous.map((value, i) => (i === index ? selected : value)));
              }}
            />
            <span>
              {item.label} <small>(필수)</small>
            </span>
          </label>
          {"href" in item && (
            <Link href={item.href} target="_blank" aria-label={`${item.label} 보기 (새 창)`}>
              보기
            </Link>
          )}
          {item.id === "transfer" && (
            <details>
              <summary aria-label="개인정보 해외 이전 자세히 보기">자세히</summary>
              <dl className="account-transfer">
                <div>
                  <dt>받는 곳</dt>
                  <dd>Anthropic (미국)</dd>
                </div>
                <div>
                  <dt>항목</dt>
                  <dd>가맹점 이름, 지출 집계와 절약 후보</dd>
                </div>
                <div>
                  <dt>목적</dt>
                  <dd>가맹점 분류, 지출 요약과 절약 인사이트 작성</dd>
                </div>
                <div>
                  <dt>보관 기간</dt>
                  <dd>공개 전 입력</dd>
                </div>
              </dl>
            </details>
          )}
        </div>
      ))}
      <Button type="submit" disabled={!agreed}>
        동의하고 시작하기
      </Button>
      <p className="account-exit">
        동의하지 않으면 가입할 수 없어요. {!action && <Link href="/sample">취소하고 나가기</Link>}
      </p>
    </form>
  );
}
