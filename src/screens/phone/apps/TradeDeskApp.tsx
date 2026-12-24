import { useGameState } from "../../../state/GameContext";
import { Card, Empty } from "../../../components/Bits";
import { naira } from "../../../lib/format";

export function TradeDeskApp() {
  const state = useGameState();
  const owned = state.companies.find((c) => c.player_owned);
  const holdings = state.shareholdings;
  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Your holdings</span>
      {holdings.length === 0 ? <Empty>No shareholdings on file.</Empty> : null}
      {holdings.map((h) => {
        const company = state.companies.find((c) => c.id === h.company_id);
        return (
          <Card key={h.id}>
            <div className="row between">
              <span style={{ fontWeight: 650 }}>{company?.name ?? h.company_id}</span>
              <span className="pill">{h.pct}%</span>
            </div>
            <div className="row between small">
              <span className="muted">Shares</span>
              <span className="mono">{h.quantity.toLocaleString("en-NG")}</span>
            </div>
            <div className="row between small">
              <span className="muted">Voting rights</span>
              <span>{h.voting_rights}%</span>
            </div>
            <div className="row between small">
              <span className="muted">Class</span>
              <span>{h.share_class}</span>
            </div>
          </Card>
        );
      })}
      {owned ? (
        <Card className="accent">
          <span className="section-label">Company valuation</span>
          <span style={{ fontSize: 20, fontWeight: 700 }}>{naira(owned.valuation, true)}</span>
        </Card>
      ) : null}
    </div>
  );
}
