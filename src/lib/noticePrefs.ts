// Player choice: save red and green feedback bars as notices.
const KEY = "cuniverse.noticeBars";
// Player choice: bar notices also pop up on screen.
const POPUP_KEY = "cuniverse.noticePopups";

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

/** Bar notices pop up by default. */
export function noticePopupsEnabled(): boolean {
  try {
    return localStorage.getItem(POPUP_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setNoticePopups(enabled: boolean): void {
  try {
    localStorage.setItem(POPUP_KEY, enabled ? "on" : "off");
  } catch {
    // The choice applies for this visit only if storage is blocked.
  }
  try {
    window.dispatchEvent(new Event("notice-prefs"));
  } catch {
    // No window in a test process.
  }
}
