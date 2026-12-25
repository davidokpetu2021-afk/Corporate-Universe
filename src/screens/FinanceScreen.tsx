import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Banner, Card, Collapse, Empty, PageHead } from "../components/Bits";
import { naira, shortDate } from "../lib/format";
import { api } from "../lib/api";
import type { MonthlySpending } from "../types";

export default function FinanceScreen() {
  const state = useGameState();
  const { transfer, busy, error } = useGame();
  const total = state.accounts.reduce((sum, a) => sum + a.balance, 0);
  const personal = state.accounts.find((a) => a.kind === "personal");
  const target = state.accounts.find((a) => a.kind === "company") ?? state.accounts.find((a) => a.kind === "bank") ?? state.accounts.find((a) => a.id !== personal?.id);
  const [fromId, setFromId] = useState(personal?.id ?? "");
  const [toId, setToId] = useState(target?.id ?? "");
  const [amount, setAmount] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [spending, setSpending] = useState<MonthlySpending[] | null>(null);
  const [spendingFailed, setSpendingFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .spending()
      .then((result) => {
        if (!alive) return;
        setSpending(result.spending);
        setSpendingFailed(false);
      })
      .catch(() => {
        if (!alive) return;
        setSpending([]);
        setSpendingFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const maxSpent = Math.max(1, ...(spending ?? []).map((entry) => entry.spent));
  const thisMonthSpent = spending && spending.length > 0 ? spending[spending.length - 1].spent : 0;

  const move = async () => {
    const value = Number(amount);
    if (!value || busy) return;
    setNotice(null);
    const message = await transfer(fromId, toId, value);
    if (message) {
      setNotice(message);
      setAmount("");
    }
  };

  return (
    <div className="page">
      <PageHead
        title="Finance"
        right={
          <Link className="btn btn-sm btn-ghost" to="/ledger">
            Full ledger
          </Link>
        }
      />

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

      <Collapse
        title="Spending by month"
        summary={spendingFailed ? "Not available" : spending ? `${naira(thisMonthSpent)} this month` : "Loading…"}
        defaultOpen
      >
        {spending === null ? (
          <Empty>Loading spending…</Empty>
        ) : spendingFailed ? (
          <Empty>Could not load spending.</Empty>
        ) : spending.every((entry) => entry.spent === 0) ? (
          <Empty>No spending in the last six months.</Empty>
        ) : (
          <div className="col" style={{ gap: 10 }}>
            {spending.map((entry) => (
              <div key={entry.month} className="col" style={{ gap: 4 }}>
                <div className="row between small">
                  <span className="muted">
                    {entry.label} {entry.month.slice(0, 4)}
                  </span>
                  <span className="mono">{naira(entry.spent)}</span>
                </div>
                <div
                  className="bar-track"
                  role="img"
                  aria-label={`${entry.label} ${entry.month.slice(0, 4)} spending: ${naira(entry.spent)}`}
                >
                  <div className="bar-fill" style={{ width: `${Math.round((entry.spent / maxSpent) * 100)}%` }} />
                </div>
              </div>
            ))}
            <span className="small muted">
              Money that left your accounts in the last six months. Transfers between your own accounts do not count.
            </span>
          </div>
        )}
      </Collapse>

      {state.payroll ? (
        <Collapse
          title="Payroll"
          summary={`${naira(state.payroll.net)} on ${shortDate(state.payroll.payday)}`}
          defaultOpen
        >
          <div className="row between small">
            <span className="muted">Job</span>
            <span>
              {state.payroll.role}
              {state.payroll.company ? ` · ${state.payroll.company}` : ""}
            </span>
          </div>
          <div className="row between small">
            <span className="muted">Next payday</span>
            <span className="mono">{shortDate(state.payroll.payday)}</span>
          </div>
          <div className="row between small">
            <span className="muted">Gross salary</span>
            <span className="mono">{naira(state.payroll.gross)}</span>
          </div>
          <div className="row between small">
            <span className="muted">Deductions</span>
            <span className="mono amount-neg">{naira(state.payroll.deduction)}</span>
          </div>
          <div className="row between small">
            <span className="muted">Net to wallet</span>
            <span className="mono">{naira(state.payroll.net)}</span>
          </div>
        </Collapse>
      ) : null}

      <Collapse title="Accounts" summary={`${state.accounts.length}`}>
        {state.accounts.map((a) => (
          <Card key={a.id} className="flat">
            <div className="row between">
              <div className="col">
                <span style={{ fontWeight: 650 }}>{a.label}</span>
                <span className="small muted">
                  {a.kind === "personal" ? "Personal" : a.kind === "bank" ? "Bank" : "Company"} · {a.currency}
                </span>
              </div>
              <span className="mono" style={{ fontWeight: 700 }}>
                {naira(a.balance)}
              </span>
            </div>
          </Card>
        ))}
      </Collapse>

      <Collapse title="Move money" summary="Between your accounts">
        {state.accounts.length < 2 ? (
          <Empty>You need two accounts to move money.</Empty>
        ) : (
          <div className="col" style={{ gap: 8 }}>
            <select className="input" aria-label="From account" value={fromId} onChange={(e) => setFromId(e.target.value)}>
              {state.accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.label}</option>
              ))}
            </select>
            <select className="input" aria-label="To account" value={toId} onChange={(e) => setToId(e.target.value)}>
              {state.accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.label}</option>
              ))}
            </select>
            <input
              className="input"
              aria-label="Amount to transfer"
              type="number"
              placeholder="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            {error ? <Banner tone="bad">{error}</Banner> : null}
            {notice ? <Banner tone="good">{notice}</Banner> : null}
            <button className="btn btn-accent btn-block" disabled={busy !== null || !amount} onClick={() => void move()}>
              {busy === "transfer" ? "Moving…" : "Transfer"}
            </button>
          </div>
        )}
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
