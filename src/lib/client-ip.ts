import { isIP } from "node:net";

export function clientIpFromTrustedHeader(headers: Headers, configuredHeader: string | undefined): string | null {
  const header = configuredHeader?.trim();
  if (!header || !/^[a-zA-Z0-9-]+$/.test(header)) return null;
  const value = headers.get(header)?.trim();
  return value && isIP(value) ? value : null;
}
