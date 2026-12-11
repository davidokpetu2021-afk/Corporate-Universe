import type { LocationHoursDef } from "../types";

/** Same rule as the server: holiday hours, then weekend, then weekday. */
export function isOpenNow(
  hours: LocationHoursDef | undefined,
  iso: string,
  publicHolidays: string[] = [],
): boolean {
  if (!hours) return true;
  const holiday = publicHolidays.includes(iso.slice(0, 10));
  const day = new Date(iso).getUTCDay();
  const weekend = day === 0 || day === 6;
  const range = holiday ? hours.holiday : weekend ? hours.weekend : hours.weekday;
  if (range === "closed") return false;
  const [open, close] = range.split("-").map((t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + (m || 0);
  });
  const now = new Date(iso);
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  return mins >= open && mins < close;
}

/** Short text for a card, for example "09:00-17:00". */
export function hoursText(hours: LocationHoursDef | undefined): string {
  if (!hours) return "Always open";
  const part = (range: string) => (range === "closed" ? "closed" : range);
  return `${part(hours.weekday)} weekdays · ${part(hours.weekend)} weekends`;
}
