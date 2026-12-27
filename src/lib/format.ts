import { isAgeStageNotification, isDeathNotification } from "../../server/noticeRules";

export { isLifeEventNotification } from "../../server/noticeRules";

export const naira = (value: number, compact = false): string => {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (compact && abs >= 1_000_000) return `${sign}₦${(abs / 1_000_000).toFixed(1)}m`;
  if (compact && abs >= 10_000) return `${sign}₦${Math.round(abs / 1000)}k`;
  return `${sign}₦${Math.round(abs).toLocaleString("en-NG")}`;
};

export const shortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

/** True on Saturday or Sunday in game time. Matches the server rule. */
export const isWeekend = (iso: string): boolean => {
  const day = new Date(iso).getUTCDay();
  return day === 0 || day === 6;
};

export const fullDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

export const gameDay = (iso: string): number => {
  const start = Date.parse("2026-01-05T00:00:00.000Z");
  return 1 + Math.floor((Date.parse(iso) - start) / 86400_000);
};

export const clock = (iso: string): string =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/** Calendar day in game time, for chat date bars. */
export const dayKey = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
};

/** WhatsApp-style date label: Today, Yesterday, or a short dated day. */
export function chatDayLabel(iso: string, nowIso: string): string {
  const day = dayKey(iso);
  const today = dayKey(nowIso);
  if (!day) return "";
  if (day === today) return "Today";
  const yesterday = new Date(Date.parse(`${today}T00:00:00.000Z`) - 86_400_000).toISOString().slice(0, 10);
  if (day === yesterday) return "Yesterday";
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return new Date(`${day}T00:00:00.000Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}

export const roleTitle = (role: string): string =>
  role.replace(/\b\w/g, (c) => c.toUpperCase());

export const initials = (name: string): string =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

export function relativeTime(iso: string, nowIso: string): string {
  const diff = Date.parse(nowIso) - Date.parse(iso);
  const hours = Math.round(diff / 3_600_000);
  if (hours < 1) return "now";
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/** True for notices that belong in Corporate Mail. Chat and the news feed
 *  keep their own apps; routine actions such as meals and visits stay out. */
export function isMailNotification(n: { app: string; title: string }): boolean {
  if (
    n.app === "messages" ||
    n.app === "newswire" ||
    n.app === "notice" ||
    n.app === "hospital" ||
    n.app === "gym" ||
    n.app === "housing" ||
    n.app === "police" ||
    n.app === "food"
  ) {
    return false;
  }
  if (n.app === "world") {
    // Deaths and age-stage notices stay out of mail. They show only in the
    // notification centre, and only for people in the player's relations.
    if (isDeathNotification(n.title) || isAgeStageNotification(n.title)) return false;
    return !(
      n.title === "Meal" ||
      n.title === "Sleep" ||
      n.title.startsWith("Visited ") ||
      n.title.startsWith("Trained at ") ||
      n.title.startsWith("Joined ")
    );
  }
  return true;
}

const APP_LABELS: Record<string, string> = {
  notice: "Notice",
  world: "World",
  bank: "Bank",
  mail: "Mail",
  messages: "Messages",
  newswire: "Newswire",
  calendar: "Calendar",
  linkedwork: "LinkedWork",
  business: "Business",
  bills: "Bills",
  hospital: "Hospital",
  family: "Family",
  police: "Police",
  housing: "Housing",
  gym: "Gym",
  food: "Food",
};

/** Sender rule for a bar notice: Alert for a red bar, Update for a green bar. */
export function notificationTone(n: { sender?: string | null }): "good" | "bad" {
  return n.sender === "Alert" ? "bad" : "good";
}

/** Short name for a notification app in filters and cards. */
export const appLabel = (app: string): string =>
  APP_LABELS[app] ?? (app ? app.charAt(0).toUpperCase() + app.slice(1) : "Other");
