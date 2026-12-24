import { useState } from "react";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card } from "../../../components/Bits";
import { naira, shortDate } from "../../../lib/format";

export function SportsApp() {
  const state = useGameState();
  const { buyTicket, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const sports = state.sports;

  const buy = async (id: string) => {
    setNotice(null);
    const message = await buyTicket(id);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">{sports.league}</span>
        <span className="small muted">City Stadium holds the big matches. A seat goes on your calendar.</span>
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <span className="section-label">Fixtures</span>
      {sports.fixtures.map((f) => (
        <Card key={f.id}>
          <div className="row between">
            <div className="col">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{f.home} vs {f.away}</span>
              <span className="small muted">{shortDate(f.date)} · {f.kickoff} · {f.venue}</span>
            </div>
            <span className={`pill ${f.score ? "good" : "accent"}`}>{f.score ?? "on sale"}</span>
          </div>
          {!f.score ? (
            <button
              className="btn btn-sm btn-accent btn-block"
              disabled={busy !== null}
              onClick={() => void buy(f.id)}
            >
              {busy === "ticket" ? "Booking…" : `Buy seat · ${naira(f.ticket)}`}
            </button>
          ) : null}
        </Card>
      ))}

      <span className="section-label">Table</span>
      <Card>
        <div className="row between small muted">
          <span style={{ width: 22 }}>#</span>
          <span className="grow">Club</span>
          <span>P</span>
          <span>W</span>
          <span>D</span>
          <span>L</span>
          <span style={{ width: 32, textAlign: "right" }}>Pts</span>
        </div>
        {sports.table.map((row, index) => (
          <div key={row.name} className="row between small" style={{ padding: "4px 0" }}>
            <span style={{ width: 22, color: "var(--muted-2)" }}>{index + 1}</span>
            <span className="grow truncate" style={{ fontWeight: index < 3 ? 650 : 400 }}>{row.name}</span>
            <span>{row.played}</span>
            <span>{row.won}</span>
            <span>{row.drawn}</span>
            <span>{row.lost}</span>
            <span className="mono" style={{ width: 32, textAlign: "right" }}>{row.points}</span>
          </div>
        ))}
      </Card>

      <span className="section-label">Latest results</span>
      {sports.results.map((f) => (
        <div key={f.id} className="row between small">
          <span className="muted">{f.home} vs {f.away}</span>
          <span className="mono">{f.score}</span>
        </div>
      ))}
    </div>
  );
}
