import { useGameState } from "../../../state/GameContext";
import { Card, Empty } from "../../../components/Bits";
import { clock, shortDate } from "../../../lib/format";

export function CalendarApp() {
  const state = useGameState();
  return (
    <div className="col" style={{ gap: 8 }}>
      <span className="section-label">Schedule</span>
      {state.calendar.length === 0 ? <Empty>Nothing scheduled.</Empty> : null}
      {state.calendar.map((e) => (
        <Card key={e.id}>
          <div className="row between">
            <div className="col">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{e.title}</span>
              <span className="small muted">
                {shortDate(e.start_time)} · {clock(e.start_time)}
              </span>
            </div>
            <span className={`pill ${e.status === "overdue" ? "bad" : e.status === "done" ? "good" : ""}`}>
              {e.status}
            </span>
          </div>
          <p className="card-text">{e.detail}</p>
        </Card>
      ))}
    </div>
  );
}
