// Page notices always become notifications and pop up at the top.
export function barsToNoticesEnabled(): boolean {
  return true;
}

export function setBarsToNotices(_enabled: boolean): void {
  // Page notices stay on by design.
}

export function noticePopupsEnabled(): boolean {
  return true;
}

export function setNoticePopups(_enabled: boolean): void {
  // The five-second pop-up stays on by design.
  try {
    window.dispatchEvent(new Event("notice-prefs"));
  } catch {
    // No window in a test process.
  }
}