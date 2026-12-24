import { useState } from "react";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty } from "../../../components/Bits";
import { naira, shortDate } from "../../../lib/format";

export function BillsApp() {
  const state = useGameState();
  const { payBill, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const unpaid = state.bills.filter((b) => b.status !== "paid");
  const paid = state.bills.filter((b) => b.status === "paid");
  const dueTotal = unpaid.reduce((sum, b) => sum + Number(b.amount), 0);
  const personal = state.accounts.find((a) => a.kind === "personal");

  const pay = async (id: string) => {
    setNotice(null);
    const message = await payBill(id);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Bills this month</span>
        <span style={{ fontSize: 24, fontWeight: 700 }}>{naira(dueTotal)}</span>
        <span className="small muted">
          {unpaid.length} open · wallet {naira(personal?.balance ?? 0)}
        </span>
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <span className="section-label">Open bills</span>
      {unpaid.length === 0 ? <Empty>Everything is paid. Good.</Empty> : null}
      {unpaid.map((bill) => (
        <Card key={bill.id}>
          <div className="row between">
            <div className="col">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{bill.title}</span>
              <span className="small muted">{bill.provider}</span>
            </div>
            <span className={`pill ${bill.overdue ? "bad" : ""}`}>{bill.overdue ? "late" : "due"}</span>
          </div>
          <div className="row between small">
            <span className="muted">Due {shortDate(bill.due_at)}</span>
            <span className="mono">{naira(bill.amount)}</span>
          </div>
          {bill.note ? <span className="small muted">{bill.note}</span> : null}
          <button
            className="btn btn-sm btn-accent btn-block"
            disabled={busy !== null}
            onClick={() => void pay(bill.id)}
          >
            {busy === "bill" ? "Paying…" : `Pay ${naira(bill.amount)}`}
          </button>
        </Card>
      ))}

      <span className="section-label">Paid</span>
      {paid.slice(0, 6).map((bill) => (
        <div key={bill.id} className="row between">
          <div className="col">
            <span className="small" style={{ fontWeight: 600 }}>{bill.title}</span>
            <span className="small muted">{bill.provider}{bill.note ? ` · ${bill.note}` : ""}</span>
          </div>
          <div className="col" style={{ alignItems: "flex-end" }}>
            <span className="mono small">{naira(bill.amount)}</span>
            <span className="pill good">paid</span>
          </div>
        </div>
      ))}
      {paid.length === 0 ? <p className="small muted">No bills paid yet this month.</p> : null}
    </div>
  );
}
