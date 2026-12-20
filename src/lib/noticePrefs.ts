// Player choice: save red and green feedback bars as notices.
const KEY = "cuniverse.noticeBars";

/** Bars become notices by default. */
export function barsToNoticesEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setBarsToNotices(enabled: boolean): void {
  try {
    localStorage.setItem(KEY, enabled ? "on" : "off");
  } catch {
    // The choice applies for this visit only if storage is blocked.
  }
}
