import "server-only";

export function isServiceOpen(): boolean {
  return process.env.SERVICE_OPEN === "true";
}
