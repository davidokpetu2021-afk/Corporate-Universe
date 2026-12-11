import { useGameState } from "../state/GameContext";
import { Card, Collapse, Empty, PageHead, Stat } from "../components/Bits";
import { naira } from "../lib/format";
import { CompanyOps } from "../components/Work";

export default function BusinessScreen() {
  const state = useGameState();
  const owned = state.companies.find((c) => c.player_owned);

  return (
    <div className="page">
      <PageHead title="Business" />

      {!owned ? (
        <Card>
          <Empty>You do not own a company.</Empty>
        </Card>
      ) : (
        <>
          <Collapse
            title={owned.name}
            summary={`${owned.industry} · ${owned.status}`}
            defaultOpen
            className="accent"
          >
            <div className="row between small">
              <span className="muted">Ownership</span>
              <span>100% founder</span>
            </div>
            <div className="stat-grid">
              <Stat label="Valuation" value={naira(owned.valuation, true)} />
              <Stat label="Company cash" value={naira(owned.cash, true)} />
              <Stat label="Debt" value={naira(owned.debt, true)} />
              <Stat label="Reputation" value={owned.reputation} />
            </div>
          </Collapse>

          <CompanyOps />
        </>
      )}
    </div>
  );
}
