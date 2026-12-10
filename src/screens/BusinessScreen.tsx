import { useGameState } from "../state/GameContext";
import { Card, Empty, PageHead, Stat } from "../components/Bits";
import { naira } from "../lib/format";
import { CompanyOps } from "../components/Work";

export default function BusinessScreen() {
  const state = useGameState();
  const owned = state.companies.find((c) => c.player_owned);

  return (
    <div className="page">
      <PageHead title="Business" sub="Company ownership and operations." />

      {!owned ? (
        <Card>
          <Empty>
            You do not own a company. Company registration, staffing, budgets and clients arrive in the business stage.
          </Empty>
          <p className="card-text">
            The data model is already prepared: companies, employments, ledger accounts, shareholdings and audit records.
          </p>
        </Card>
      ) : (
        <>
          <Card className="accent">
            <div className="row between">
              <div className="col">
                <span style={{ fontWeight: 700, fontSize: 17 }}>{owned.name}</span>
                <span className="small muted">
                  {owned.industry} · registered {owned.founded_year}
                </span>
              </div>
              <span className="pill accent">{owned.status}</span>
            </div>
            <div className="row between small">
              <span className="muted">Ownership</span>
              <span>100% founder · all ordinary shares</span>
            </div>
          </Card>

          <div className="stat-grid">
            <Stat label="Valuation" value={naira(owned.valuation, true)} hint="Pre-revenue estimate" />
            <Stat label="Company cash" value={naira(owned.cash, true)} hint="Operating account" />
            <Stat label="Debt" value={naira(owned.debt, true)} hint="No facilities yet" />
            <Stat label="Reputation" value={owned.reputation} hint="Market standing" />
          </div>

          <CompanyOps />
        </>
      )}
    </div>
  );
}
