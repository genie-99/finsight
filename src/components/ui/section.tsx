import type { ComponentProps } from "react";
type Props = ComponentProps<"section"> & { tone?: "white" | "gray" | "dark" };
export function Section({ tone = "white", className = "", ...props }: Props) {
  return <section className={`section ${tone === "gray" ? "soft" : tone} ${className}`.trim()} {...props} />;
}
