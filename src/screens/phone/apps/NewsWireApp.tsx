import { useGameState } from "../../../state/GameContext";
import { Card, Empty } from "../../../components/Bits";
import { shortDate } from "../../../lib/format";

export function NewsWireApp() {
  const state = useGameState();
  const news = state.worldEvents.filter((e) => e.type === "world.news");
  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Business news</span>
      {news.length === 0 ? <Empty>No news yet. Advance time to let the city move.</Empty> : null}
      {news.map((e) => {
        const payload = JSON.parse(e.payload) as { title: string; source: string; body: string };
        return (
          <Card key={e.id}>
            <div className="row between">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{payload.title}</span>
              <span className="small muted">{shortDate(e.created_at)}</span>
            </div>
            <p className="card-text">{payload.body}</p>
            <span className="small" style={{ color: "var(--muted-2)" }}>
              Source: {payload.source}
            </span>
          </Card>
        );
      })}
    </div>
  );
}
