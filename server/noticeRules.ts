// Shared rules for feedback-bar notices and life-event notices.
// Pure functions: the server and the web app both use them.

/** A repeat of the same bar within this window is a double call, not a new one. */
export const NOTICE_DEDUPE_MS = 1500;
/** Repeats of the same bar within this window add to one notice with a count. */
export const NOTICE_GROUP_WINDOW_MS = 24 * 3600_000;

/** Long notice text keeps a short title. */
export function noticeTitle(text: string): string {
  return text.length > 90 ? `${text.slice(0, 89)}…` : text;
}

export type NoticeAction = "insert" | "group" | "skip";

/** Decide what to do with a bar notice whose text matches the latest saved
 *  notice. Times are compared with the real clock, not the game clock. */
export function decideNoticeAction(
  existing: { created_at: string; repeat_count: number } | undefined,
  realNowMs: number,
): NoticeAction {
  if (!existing) return "insert";
  const stamp = Date.parse(existing.created_at);
  if (!Number.isFinite(stamp)) return "insert";
  const age = realNowMs - stamp;
  if (age < 0 || age > NOTICE_GROUP_WINDOW_MS) return "insert";
  if (age < NOTICE_DEDUPE_MS) return "skip";
  return "group";
}

const DEATH_TITLE = / has died$/i;
const AGE_STAGE_TITLE = / is now (infant|child|adolescent|adult|middle age|old age)$/i;
const LIFE_EVENT_TITLES = [
  DEATH_TITLE,
  AGE_STAGE_TITLE,
  / is managing a condition$/i,
  /health improved$/i,
  / is expecting$/i,
  / had a baby$/i,
];

export function isDeathNotification(title: string): boolean {
  return DEATH_TITLE.test(title);
}

export function isAgeStageNotification(title: string): boolean {
  return AGE_STAGE_TITLE.test(title);
}

/** True for a relation's life event: death, age stage, illness or birth. */
export function isLifeEventNotification(n: { app: string; title: string }): boolean {
  return n.app === "world" && LIFE_EVENT_TITLES.some((pattern) => pattern.test(n.title));
}
