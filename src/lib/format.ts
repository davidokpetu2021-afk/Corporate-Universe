export const naira = (value: number, compact = false): string => {
  if (compact && Math.abs(value) >= 1_000_000) return `₦${(value / 1_000_000).toFixed(1)}m`;
  if (compact && Math.abs(value) >= 10_000) return `₦${Math.round(value / 1000)}k`;
  return `₦${Math.round(value).toLocaleString("en-NG")}`;
};

export const shortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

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
