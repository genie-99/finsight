import type { SVGProps } from "react";
type Props = SVGProps<SVGSVGElement>;
function Icon({ children, ...props }: Props) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}
export function LockIcon(props: Props) {
  return (
    <Icon {...props}>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </Icon>
  );
}
export function FileIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M5 2h9l5 5v15H5z M14 2v6h5 M8 13h8 M8 17h5" />
    </Icon>
  );
}
export function AlertIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 3 1.5 21h21z M12 9v5 M12 17v.5" />
    </Icon>
  );
}
