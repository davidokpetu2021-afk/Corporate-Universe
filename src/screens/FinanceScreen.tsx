import { useGameState } from "../state/GameContext";
import { Card, Collapse, Empty, PageHead } from "../components/Bits";
import { naira, shortDate } from "../lib/format";

export default function FinanceScreen() {
  const state = useGameState();
  const total = state.accounts.reduce((sum, a) => sum + a.balance, 0);

  return (
    <div className="page">
      <PageHead title="Finance" />

      <Collapse
        title="Net worth"
        summary={naira(state.netWorth?.total ?? total)}
        defaultOpen
        className="accent"
      >
        <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em" }}>
          {naira(state.netWorth?.total ?? total)}
        </span>
        <div className="row between small" style={{ marginTop: 8 }}>
          <span className="muted">Cash</span>
          <span className="mono">{naira(state.netWorth?.cash ?? total)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Property and other assets</span>
          <span className="mono">{naira(state.netWorth?.assets ?? 0)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Loans owed</span>
          <span className="mono amount-neg">{naira(state.netWorth?.debts ?? 0)}</span>
        </div>
      </Collapse>

      <Collapse title="Accounts" summary={`${state.accounts.length}`}>
        {state.accounts.map((a) => (
          <Card key={a.id} className="flat">
            <div className="row between">
              <div className="col">
                <span style={{ fontWeight: 650 }}>{a.label}</span>
                <span className="small muted">
                  {a.kind === "personal" ? "Personal" : "Company"} · {a.currency}
                </span>
              </div>
              <span className="mono" style={{ fontWeight: 700 }}>
                {naira(a.balance)}
              </span>
            </div>
          </Card>
        ))}
      </Collapse>

      <Collapse title="Statement" summary={`${state.transactions.length} entries`}>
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
      </Collapse>
    </div>
  );
}
