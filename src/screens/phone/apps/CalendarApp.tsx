import { useState } from "react";
import { api } from "../../../lib/api";
import { useGame, useGameState } from "../../../state/GameContext";
import { Card, Empty } from "../../../components/Bits";
import { clock, shortDate } from "../../../lib/format";
import type { CalendarEvent } from "../../../types";

const RECORD_LABELS: Record<string, string> = {
  booking: "Booking",
  meeting: "Meeting",
  contract: "Contract",
};

type Tab = "upcoming" | "past";

/** What the Calendar can say about the reminders for one entry. */
function reminderText(e: CalendarEvent, startIso: string, nowMs: number): string | null {
  if (!RECORD_LABELS[e.type]) return null;
  const flags = String(e.reminder_flags ?? "")
    .split(",")
    .filter(Boolean);
  // An entry that was moved to a new slot starts its reminders again.
  const key = startIso.slice(0, 16);
  const daySent = flags.includes(`d3@${key}`);
  const hourSent = flags.includes(`h3@${key}`);
  if (e.status !== "scheduled") {
    if (!daySent && !hourSent) return null;
    if (daySent && hourSent) return "Reminders sent: 3 game days before and 3 game hours before.";
    return daySent ? "Reminder sent: 3 game days before." : "Reminder sent: 3 game hours before.";
  }
  if (daySent && hourSent) return "Reminders sent: 3 game days before and 3 game hours before.";
  const startMs = Date.parse(startIso);
  if (daySent) return "3-day reminder sent · 3-hour reminder due.";
  if (hourSent) return "3-hour reminder sent.";
  if (Number.isFinite(startMs) && startMs > nowMs && startMs - nowMs <= 3 * 3600000) {
    return "Reminders: 3 game days before and 3 game hours before (soon).";
  }
  return "Reminders: 3 game days before and 3 game hours before.";
}

export function CalendarApp() {
  const state = useGameState();
  const { refresh } = useGame();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("upcoming");
  const [confirming, setConfirming] = useState<CalendarEvent | null>(null);

  const nowIso = state.save.now;
  const nowMs = Date.parse(nowIso);
  const isUpcoming = (e: CalendarEvent) =>
    e.status === "scheduled" && Number.isFinite(Date.parse(e.start_time)) && Date.parse(e.start_time) >= nowMs;
  const upcoming = state.calendar.filter(isUpcoming).sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));
  const past = state.calendar
    .filter((e) => !isUpcoming(e))
    .sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time));
  const list = tab === "upcoming" ? upcoming : past;
  // Group the cards under the day they happen.
  const days: { day: string; items: CalendarEvent[] }[] = [];
  for (const e of list) {
    const day = String(e.start_time).slice(0, 10);
    const last = days[days.length - 1];
    if (last && last.day === day) last.items.push(e);
    else days.push({ day, items: [e] });
  }

  const cancel = async (event: CalendarEvent) => {
    if (busyId !== null) return;
    setBusyId(event.id);
    setError(null);
    try {
      await api.cancelCalendarEvent(event.id);
      setConfirming(null);
      await refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not cancel this event.");
    } finally {
      setBusyId(null);
    }
  };

  const confirmKind = confirming ? String(RECORD_LABELS[confirming.type] ?? "event").toLowerCase() : "";

  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="row" style={{ gap: 6 }}>
        <button
          type="button"
          className={`btn btn-sm ${tab === "upcoming" ? "btn-accent" : "btn-ghost"}`}
          aria-pressed={tab === "upcoming"}
          onClick={() => setTab("upcoming")}
        >
          Upcoming ({upcoming.length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${tab === "past" ? "btn-accent" : "btn-ghost"}`}
          aria-pressed={tab === "past"}
          onClick={() => setTab("past")}
        >
          Past ({past.length})
        </button>
      </div>
      {error ? <p className="small" style={{ color: "var(--bad)" }}>{error}</p> : null}
      {list.length === 0 ? <Empty>{tab === "upcoming" ? "Nothing scheduled." : "Nothing in the past."}</Empty> : null}
      {days.map((group) => (
        <div key={group.day} className="col" style={{ gap: 6 }}>
          <span className="section-label">{shortDate(`${group.day}T00:00:00.000Z`)}</span>
          {group.items.map((e) => {
            const recordLabel = RECORD_LABELS[e.type];
            const cancellable = e.status === "scheduled" && (recordLabel || e.source_id);
            const reminder = reminderText(e, e.start_time, nowMs);
            return (
              <Card key={e.id}>
                <div className="row between">
                  <div className="col">
                    <span style={{ fontWeight: 650, fontSize: 13.5 }}>{e.title}</span>
                    <span className="small muted">
                      {recordLabel ? `${recordLabel} · ` : ""}
                      {shortDate(e.start_time)} · {clock(e.start_time)}
                    </span>
                  </div>
                  <span
                    className={`pill ${
                      e.status === "overdue" || e.status === "cancelled" ? "bad" : e.status === "done" ? "good" : ""
                    }`}
                  >
                    {e.status}
                  </span>
                </div>
                <p className="card-text">{e.detail}</p>
                {reminder ? <span className="small muted">{reminder}</span> : null}
                {cancellable ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    disabled={busyId !== null}
                    onClick={() => setConfirming(e)}
                  >
                    Cancel
                  </button>
                ) : null}
              </Card>
            );
          })}
        </div>
      ))}
      {confirming ? (
        <div className="sheet-backdrop" onClick={() => busyId === null && setConfirming(null)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={`Cancel this ${confirmKind}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-head">
              <h3 className="card-title">Cancel this {confirmKind}?</h3>
              <div className="sheet-actions">
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  disabled={busyId !== null}
                  onClick={() => setConfirming(null)}
                >
                  Keep it
                </button>
              </div>
            </div>
            <span style={{ fontWeight: 650 }}>{confirming.title}</span>
            <span className="small muted">
              {shortDate(confirming.start_time)} · {clock(confirming.start_time)}
            </span>
            <p className="small muted" style={{ margin: 0 }}>
              This removes it from your schedule and stops its reminders. If it came from a chat, that booking is
              cancelled there too.
            </p>
            <button
              type="button"
              className="btn btn-accent"
              disabled={busyId !== null}
              onClick={() => void cancel(confirming)}
            >
              {busyId === confirming.id ? "Cancelling…" : `Yes, cancel ${confirmKind}`}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
