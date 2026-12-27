import Link from "next/link";
import type { ComponentProps } from "react";

type Style = { variant?: "primary" | "secondary" | "secondaryOnDark"; size?: "md" | "sm" };

function buttonClass({ variant = "primary", size = "md" }: Style, className = "") {
  const colors = { primary: "primary", secondary: "outline", secondaryOnDark: "outline-on-dark" };
  return ["button", colors[variant], size === "sm" && "small", className].filter(Boolean).join(" ");
}

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & Style) {
  return <button {...props} type={type} className={buttonClass({ variant, size }, className)} />;
}

export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & Style) {
  return <Link prefetch={false} {...props} className={buttonClass({ variant, size }, className)} />;
}
