import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Card, PageHead } from "../components/Bits";

const DISTRICT_ORDER = [
  "Corporate",
  "Commercial",
  "Banking",
  "Industrial",
  "Residential",
  "Government",
  "Conference",
  "Transport",
];

export default function WorldScreen() {
  const state = useGameState();
  const { config } = useGame();
  const current = state.character.location_id;
  const locations = config?.locations ?? [];

  return (
    <div className="page">
      <PageHead title="Lekota" sub="Semi-open corporate city. Select a district to open its interface." />

      {DISTRICT_ORDER.map((district) => {
        const group = locations.filter((l) => l.district === district);
        if (group.length === 0) return null;
        return (
          <div key={district} className="col" style={{ gap: 8 }}>
            <span className="section-label">{district}</span>
            {group.map((l) => (
              <Link key={l.id} to={`/world/${l.id}`} className="card">
                <div className="row between">
                  <div className="col">
                    <span style={{ fontWeight: 650 }}>{l.name}</span>
                    <span className="small muted">{l.district}</span>
                  </div>
                  {l.id === current ? <span className="pill accent">You are here</span> : <span className="pill">Open</span>}
                </div>
                <p className="card-text">{l.blurb}</p>
                <span className="small" style={{ color: "var(--muted-2)" }}>
                  {l.actions.length} actions · travel takes 2 hours
                </span>
              </Link>
            ))}
          </div>
        );
      })}

      <Card className="flat">
        <span className="section-label">Your position</span>
        <p className="card-text">
          {locations.find((l) => l.id === current)?.name ?? "Home"} · day {state.save.day} in the city
        </p>
      </Card>
    </div>
  );
}
