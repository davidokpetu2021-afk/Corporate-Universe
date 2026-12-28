import { useState } from "react";
import { api } from "../../../lib/api";
import { useGame, useGameState } from "../../../state/GameContext";
import { Card, Empty } from "../../../components/Bits";
import { clock, shortDate } from "../../../lib/format";

const RECORD_LABELS: Record<string, string> = {
  booking: "Booking",
  meeting: "Meeting",
  contract: "Contract",
};

export function CalendarApp() {
  const state = useGameState();
  const { refresh } = useGame();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cancel = async (eventId: string) => {
    if (busyId !== null) return;
    setBusyId(eventId);
    setError(null);
    try {
      await api.cancelCalendarEvent(eventId);
      await refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Could not cancel this event.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="col" style={{ gap: 8 }}>
      <span className="section-label">Schedule</span>
      {error ? <p className="small" style={{ color: "var(--bad)" }}>{error}</p> : null}
      {state.calendar.length === 0 ? <Empty>Nothing scheduled.</Empty> : null}
      {state.calendar.map((e) => {
        const recordLabel = RECORD_LABELS[e.type];
        const cancellable = e.status === "scheduled" && (recordLabel || e.source_id);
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
            {cancellable ? (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                disabled={busyId !== null}
                onClick={() => void cancel(e.id)}
              >
                {busyId === e.id ? "Cancelling…" : "Cancel"}
              </button>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}
