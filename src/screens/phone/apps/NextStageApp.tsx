import { useGameState } from "../../../state/GameContext";
import { Card } from "../../../components/Bits";

export function NextStageApp() {
  const state = useGameState();
  const owned = state.companies.find((c) => c.player_owned);
  return (
    <div className="col" style={{ gap: 10 }}>
      <Card>
        <span className="section-label">Not available yet</span>
        <span className="small muted">
          {owned ? "Company owner, limited governance access" : state.employment ? "Employed, no governance access" : "No employer"}
        </span>
      </Card>
    </div>
  );
}
