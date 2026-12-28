import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useGame, useGameState } from "../state/GameContext";
import { clock, shortDate } from "../lib/format";
import { slotOptions } from "../screens/phone/apps/shared";
import type { Notification } from "../types";

const LENGTHS = [30, 45, 60, 90, 120];

/**
 * Buttons for a Calendar reminder: see the slot, move it, or cancel the booking
 * right from the reminder. The same actions also live in the Calendar app.
 */
export function CalendarReminderActions({
  notification,
  variant = "card",
  onOpenChange,
  onDone,
}: {
  notification: Notification;
  variant?: "banner" | "card";
  onOpenChange?: (open: boolean) => void;
  onDone?: () => void;
}) {
  const state = useGameState();
  const { refresh, markRead } = useGame();
  const [sheet, setSheet] = useState<"edit" | "cancel" | null>(null);
  const [startAt, setStartAt] = useState("");
  const [minutes, setMinutes] = useState(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eventId = notification.calendar_event_id;
  const event = eventId ? state.calendar.find((e) => e.id === eventId) : undefined;
  const live = Boolean(event && event.status === "scheduled");

  useEffect(() => {
    onOpenChange?.(sheet !== null);
  }, [sheet, onOpenChange]);
  useEffect(
    () => () => {
      onOpenChange?.(false);
    },
    [onOpenChange],
  );

  if (!event || !live) return null;

  const currentMinutes = Number(/About (\d+) min/.exec(String(event.detail ?? ""))?.[1] ?? 0) || 60;
  const options = slotOptions(state.save.now, event.start_time);
  const lengths = [...new Set([...LENGTHS, currentMinutes, minutes])].filter((m) => m >= 15).sort((a, b) => a - b);
  const kindText = event.type === "meeting" ? "meeting" : "booking";

  const openEdit = () => {
    setError(null);
    const nowMs = Date.parse(state.save.now);
    const startMs = Date.parse(event.start_time);
    setStartAt(Number.isFinite(startMs) && startMs > nowMs ? new Date(startMs).toISOString() : "");
    setMinutes(currentMinutes);
    setSheet("edit");
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.rescheduleCalendarEvent(event.id, { startAt, minutes });
      await refresh();
      void markRead(notification.id);
      setSheet(null);
      onDone?.();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not move this event.");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.cancelCalendarEvent(event.id);
      await refresh();
      void markRead(notification.id);
      setSheet(null);
      onDone?.();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not cancel this event.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={variant === "banner" ? "notif-banner-actions" : "cal-reminder-actions"}>
        <button type="button" className="btn btn-sm" onClick={openEdit}>
          Edit slot
        </button>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => {
            setError(null);
            setSheet("cancel");
          }}
        >
          Cancel booking
        </button>
      </div>
      {sheet === "edit" ? (
        <div
          className="sheet-backdrop"
          style={{ zIndex: 70 }}
          onClick={() => busy === false && setSheet(null)}
        >
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={`Change this ${kindText} slot`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-head">
              <h3 className="card-title">Change the slot</h3>
              <div className="sheet-actions">
                <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => setSheet(null)}>
                  Close
                </button>
              </div>
            </div>
            <span style={{ fontWeight: 650 }}>{event.title}</span>
            <span className="small muted">
              Now: {shortDate(event.start_time)} · {clock(event.start_time)} · About {currentMinutes} min
            </span>
            <label className="col" style={{ gap: 3 }}>
              <span className="small muted">New time (game time)</span>
              <select
                className="input"
                aria-label="Choose a new time slot"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
              >
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="col" style={{ gap: 3 }}>
              <span className="small muted">Length</span>
              <select
                className="input"
                aria-label="Choose the new length"
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
              >
                {lengths.map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </label>
            <p className="small muted" style={{ margin: 0 }}>
              The old reminders stop. New reminders come 3 game days before and 3 game hours before the new time.
            </p>
            {error ? (
              <p className="small" style={{ color: "var(--bad)", margin: 0 }}>
                {error}
              </p>
            ) : null}
            <button
              type="button"
              className="btn btn-accent"
              disabled={busy || !startAt}
              onClick={() => void save()}
            >
              {busy ? "Saving…" : "Save new slot"}
            </button>
          </div>
        </div>
      ) : null}
      {sheet === "cancel" ? (
        <div
          className="sheet-backdrop"
          style={{ zIndex: 70 }}
          onClick={() => busy === false && setSheet(null)}
        >
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={`Cancel this ${kindText}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-head">
              <h3 className="card-title">Cancel this {kindText}?</h3>
              <div className="sheet-actions">
                <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => setSheet(null)}>
                  Keep it
                </button>
              </div>
            </div>
            <span style={{ fontWeight: 650 }}>{event.title}</span>
            <span className="small muted">
              {shortDate(event.start_time)} · {clock(event.start_time)}
            </span>
            <p className="small muted" style={{ margin: 0 }}>
              This removes it from your schedule and stops its reminders. If it came from a chat, that booking is
              cancelled there too.
            </p>
            {error ? (
              <p className="small" style={{ color: "var(--bad)", margin: 0 }}>
                {error}
              </p>
            ) : null}
            <button type="button" className="btn btn-accent" disabled={busy} onClick={() => void cancel()}>
              {busy ? "Cancelling…" : `Yes, cancel ${kindText}`}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
