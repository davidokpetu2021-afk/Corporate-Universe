import { useGameState } from "../state/GameContext";
import { Card, Empty, PageHead } from "../components/Bits";
import { naira, shortDate } from "../lib/format";

export default function FinanceScreen() {
  const state = useGameState();
  const total = state.accounts.reduce((sum, a) => sum + a.balance, 0);

  return (
    <div className="page">
      <PageHead title="Finance" sub="Every balance is a ledger. Personal and company money stay separate." />

      <Card className="accent">
        <span className="section-label">Net position</span>
        <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em" }}>{naira(total)}</span>
        <span className="small muted">{state.accounts.length} account(s) · fictional currency</span>
      </Card>

      {state.accounts.map((a) => (
        <Card key={a.id}>
          <div className="row between">
            <div className="col">
              <span style={{ fontWeight: 650 }}>{a.label}</span>
              <span className="small muted">{a.kind === "personal" ? "Personal" : "Company"} · {a.currency}</span>
            </div>
            <span className="mono" style={{ fontWeight: 700 }}>
              {naira(a.balance)}
            </span>
          </div>
        </Card>
      ))}

      <span className="section-label">Statement</span>
      <Card>
        {state.transactions.length === 0 ? (
          <Empty>No transactions yet.</Empty>
        ) : (
          <div className="list">
            {state.transactions.map((t) => (
              <div key={t.id} className="list-item">
                <div className="grow col">
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>{t.description}</span>
                  <span className="small muted">
                    {shortDate(t.timestamp)} · {t.type.replace(/_/g, " ")}
                  </span>
                </div>
                <span className={`mono small ${t.amount >= 0 ? "amount-pos" : "amount-neg"}`}>
                  {t.amount >= 0 ? "+" : ""}
                  {naira(t.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <p className="small muted">
        Transfers and credit applications are locked in this build. The ledger and validation layer are already in
        place on the server.
      </p>
    </div>
  );
}
