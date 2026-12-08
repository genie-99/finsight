import type { ReactNode } from "react";
export function PageBar({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="subbar">
      <div className="wrap row-between">
        <strong>{title}</strong>
        {children && <div className="bar-actions">{children}</div>}
      </div>
    </div>
  );
}
