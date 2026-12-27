import type { EntityKind } from "./types";

/**
 * Consistently defang links, shortlinks, and IPs across every view so nothing
 * looks clickable or accidentally gets copy-pasted as an active URL.
 */
export function defangText(kind: EntityKind, display: string): string {
  if (kind === "domain" || kind === "shortlink" || kind === "ip") {
    return display.replace(/^http/i, "hxxp").replace(/\./g, "[.]");
  }
  return display;
}

export function formatPct(x: number): string {
  return `${Math.round(x * 100)}%`;
}
