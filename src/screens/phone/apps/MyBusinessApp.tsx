import { Link } from "react-router-dom";
import { useGameState } from "../../../state/GameContext";
import { Card, Empty } from "../../../components/Bits";
import { naira } from "../../../lib/format";
import { CompanyOps } from "../../../components/Work";

export function MyBusinessApp() {
  const state = useGameState();
  const owned = state.companies.find((c) => c.player_owned);
  if (!owned) {
    return (
      <div className="col" style={{ gap: 10 }}>
        <Empty>No company on file yet. Register a business in the Business tab.</Empty>
        <Link className="btn btn-sm btn-accent" to="/business">
          Open Business
        </Link>
      </div>
    );
  }
  return (
    <div className="col" style={{ gap: 10 }}>
      <Card>
        <span className="small muted">{owned.industry}</span>
        <span style={{ fontSize: 18, fontWeight: 700 }}>{owned.name}</span>
        <div className="row between small">
          <span className="muted">Valuation</span>
          <span className="mono">{naira(owned.valuation, true)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Cash</span>
          <span className="mono">{naira(owned.cash, true)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Staff</span>
          <span>{owned.employees}</span>
        </div>
      </Card>
      <CompanyOps />
    </div>
  );
}
