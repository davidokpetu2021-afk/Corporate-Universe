import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty } from "../../../components/Bits";
import { naira, shortDate } from "../../../lib/format";
import { BoughtBusinesses } from "../../../components/BoughtBusinesses";

export function BusinessApp() {
  const state = useGameState();
  const { busy, error } = useGame();
  const owned = state.companies.find((c) => c.player_owned);
  const bought = state.boughtBusinesses;

  if (!owned) {
    return (
      <div className="col" style={{ gap: 10 }}>
        <Empty>
          No company on file yet. Register a business in the Business tab to sign contracts. You can still buy an
          existing business below.
        </Empty>
        <Link className="btn btn-sm btn-accent" to="/business">
          Open Business
        </Link>
        {error ? <Banner tone="bad">{error}</Banner> : null}
        <BoughtBusinesses />
      </div>
    );
  }

  const payroll = state.departments.reduce((sum, d) => sum + d.headcount * d.salary, 0);
  const staff = state.departments.reduce((sum, d) => sum + d.headcount, 0);
  const active = state.projects.filter((p) => p.status === "active");
  const completed = state.projects.filter((p) => p.status === "completed");
  const earned = completed.reduce((sum, p) => sum + Number(p.payout), 0);
  const spent = completed.reduce((sum, p) => sum + Number(p.cost), 0);
  const companyTx = state.transactions.filter((t) =>
    state.accounts.some((a) => a.kind === "company" && a.id === t.account_id),
  );
  const inflow = companyTx.filter((t) => t.amount > 0).reduce((sum, t) => sum + t.amount, 0);
  const outflow = companyTx.filter((t) => t.amount < 0).reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const rows: { label: string; value: string; tone?: string }[] = [
    { label: "Cash", value: naira(owned.cash, true) },
    { label: "Valuation", value: naira(owned.valuation, true) },
    { label: "Monthly payroll", value: naira(payroll), tone: "amount-neg" },
    { label: "Staff", value: String(staff) },
    { label: "Active contracts", value: String(active.length) },
    {
      label: "Completed contract profit",
      value: naira(earned - spent),
      tone: earned - spent >= 0 ? "amount-pos" : "amount-neg",
    },
    { label: "Money from bought businesses", value: naira(bought?.totalIncome ?? 0), tone: "amount-pos" },
    { label: "Money in (recent)", value: naira(inflow), tone: "amount-pos" },
    { label: "Money out (recent)", value: naira(outflow), tone: "amount-neg" },
    { label: "Reputation", value: `${owned.reputation}/100` },
  ];

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="small muted">{owned.industry}</span>
        <span style={{ fontSize: 19, fontWeight: 700 }}>{owned.name}</span>
        <span className="small muted">
          {active.length} active contract{active.length === 1 ? "" : "s"} · {staff} on payroll
        </span>
      </Card>

      {error ? <Banner tone="bad">{error}</Banner> : null}

      <span className="section-label">Tracking</span>
      <Card>
        {rows.map((row) => (
          <div key={row.label} className="row between small" style={{ padding: "4px 0" }}>
            <span className="muted">{row.label}</span>
            <span className={`mono ${row.tone ?? ""}`}>{row.value}</span>
          </div>
        ))}
      </Card>

      <span className="section-label">Contracts</span>
      {active.length === 0 ? <Empty>No running contract. Find one in DealRoom.</Empty> : null}
      {active.map((p) => (
        <Card key={p.id}>
          <div className="row between">
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{p.name}</span>
            <span className="pill accent">running</span>
          </div>
          <span className="small muted">
            Staff quota: {(p.requirements ?? []).map((r) => `${r.heads} ${r.department}`).join(", ") || p.department}
          </span>
          <div className="row between small">
            <span className="muted">Cost {naira(p.cost)}</span>
            <span className="mono">payout {naira(p.payout)}</span>
          </div>
          <span className="small muted">Delivers {shortDate(p.ends_at)}.</span>
        </Card>
      ))}
      <Link className="btn btn-sm btn-accent" to="/phone/dealroom">
        {busy === "deal" ? "Starting contract…" : "Open DealRoom for new contracts"}
      </Link>

      <BoughtBusinesses />

      <span className="section-label">Recent company money</span>
      <Card>
        {companyTx.slice(0, 8).map((t) => (
          <div key={t.id} className="row between small" style={{ padding: "3px 0" }}>
            <span className="muted truncate" style={{ maxWidth: "65%" }}>
              {t.description}
            </span>
            <span className={`mono ${t.amount >= 0 ? "amount-pos" : "amount-neg"}`}>{naira(t.amount)}</span>
          </div>
        ))}
        {companyTx.length === 0 ? <p className="small muted">No company transactions yet.</p> : null}
      </Card>
    </div>
  );
}
