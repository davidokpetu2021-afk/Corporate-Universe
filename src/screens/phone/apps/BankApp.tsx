import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, CopyButton } from "../../../components/Bits";
import { naira, shortDate } from "../../../lib/format";

export function BankApp() {
  const state = useGameState();
  const { transfer, transferToPerson, requestLoan, repayLoan, buyInsurance, busy, error } = useGame();
  const [fromId, setFromId] = useState(state.accounts[0]?.id ?? "");
  const [toId, setToId] = useState(state.accounts[1]?.id ?? state.accounts[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [sendTo, setSendTo] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [loanAmount, setLoanAmount] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const doTransfer = async () => {
    const value = Number(amount);
    if (!value || busy) return;
    setNotice(null);
    const message = await transfer(fromId, toId, value);
    if (message) {
      setNotice(message);
      setAmount("");
    }
  };

  const doSend = async () => {
    const value = Number(sendAmount);
    if (!value || busy) return;
    setNotice(null);
    const message = await transferToPerson(sendTo, value);
    if (message) {
      setNotice(message);
      setSendAmount("");
      setSendTo("");
    }
  };

  const doLoan = async () => {
    const value = Number(loanAmount);
    if (!value || busy) return;
    setNotice(null);
    const message = await requestLoan(value, 90);
    if (message) {
      setNotice(message);
      setLoanAmount("");
    }
  };

  const doInsure = async () => {
    if (busy) return;
    setNotice(null);
    const message = await buyInsurance();
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Accounts</span>
      {state.accounts.map((a) => (
        <Card key={a.id}>
          <span className="small muted">{a.label}</span>
          <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em" }}>{naira(a.balance)}</span>
          <span className="small muted">
            {a.kind === "personal" ? "Wallet" : a.kind === "bank" ? "Bank" : "Company"} account · Credit limit {naira(a.credit_limit)}
          </span>
          {a.kind === "bank" ? <span className="small muted">Monthly maintenance ₦500 · 0.5% transfer charge</span> : null}
          {a.kind === "personal" && state.robbery?.insuranceActive ? (
            <span className="row" style={{ gap: 6 }}>
              <span className="pill good">Covered</span>
              <span className="small muted">Wallet cover to {shortDate(state.robbery.insuranceUntil ?? "")}</span>
            </span>
          ) : null}
          <span className="copy-value small" style={{ color: "var(--muted-2)" }}>
            <span className="mono">
              Account {a.account_number ? `${a.account_number.slice(0, 3)} ${a.account_number.slice(3, 6)} ${a.account_number.slice(6)}` : "—"}
            </span>
            {a.account_number ? <CopyButton value={a.account_number} label="account number" /> : null}
          </span>
        </Card>
      ))}

      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {state.robbery ? (
        <Card>
          <span className="section-label">Wallet insurance</span>
          {state.robbery.insuranceActive ? (
            <span className="small">
              Covered to {shortDate(state.robbery.insuranceUntil ?? "")}. If you are robbed, the insurer pays back{" "}
              {state.robbery.insuranceCoverPct}% of the stolen wallet money.
            </span>
          ) : (
            <span className="small muted">
              Not covered. Wallet cover costs {naira(state.robbery.insurancePremium)} for{" "}
              {state.robbery.insuranceDays} days. The premium comes from your bank account, or your wallet if the bank is
              short. If you are robbed, the insurer pays back {state.robbery.insuranceCoverPct}% of the stolen wallet
              money.
            </span>
          )}
          {state.robbery.insurancePayout > 0 ? (
            <span className="small muted">
              Wallet insurance paid back {naira(state.robbery.insurancePayout)} after your last robbery.
            </span>
          ) : null}
          <button className="btn btn-sm btn-accent btn-block" disabled={busy !== null} onClick={() => void doInsure()}>
            {busy === "insurance"
              ? "Saving…"
              : `${state.robbery.insuranceActive ? "Extend cover" : "Buy cover"} · ${naira(state.robbery.insurancePremium)}`}
          </button>
        </Card>
      ) : null}

      <Card className="accent">
        <span className="section-label">Transfer between accounts</span>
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
          <button className="btn btn-accent btn-block" disabled={busy !== null || !amount} onClick={() => void doTransfer()}>
            {busy === "transfer" ? "Transferring…" : "Transfer"}
          </button>
        </div>
      </Card>

      <Card className="accent">
        <span className="section-label">Send to a person</span>
        <div className="col" style={{ gap: 8 }}>
          <input
            className="input"
            aria-label="Recipient account number"
            inputMode="numeric"
            placeholder="Account number (10 digits)"
            value={sendTo}
            onChange={(e) => setSendTo(e.target.value)}
          />
          <input
            className="input"
            aria-label="Amount to send"
            type="number"
            placeholder="Amount"
            value={sendAmount}
            onChange={(e) => setSendAmount(e.target.value)}
          />
          <button
            className="btn btn-accent btn-block"
            disabled={busy !== null || sendTo.replace(/\D/g, "").length !== 10 || !sendAmount}
            onClick={() => void doSend()}
          >
            {busy === "send" ? "Sending…" : "Send money"}
          </button>
        </div>
      </Card>

      <Card>
        <span className="section-label">Credit</span>
        <div className="row" style={{ gap: 8 }}>
          <input
            className="input grow"
            aria-label="Loan amount"
            type="number"
            placeholder="Loan amount"
            value={loanAmount}
            onChange={(e) => setLoanAmount(e.target.value)}
          />
          <button className="btn btn-accent" disabled={busy !== null || !loanAmount} onClick={() => void doLoan()}>
            {busy === "loan" ? "…" : "Apply"}
          </button>
        </div>
        {state.loans.length > 0 ? (
          <div className="list" style={{ marginTop: 10 }}>
            {state.loans.map((l) => (
              <div key={l.id} className="list-item">
                <div className="grow col">
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>
                    ₦{Math.round(l.amount).toLocaleString("en-NG")} · {l.status}
                  </span>
                  {l.status === "pending" ? (
                    <span className="small muted">Under review · decision by {shortDate(l.review_at ?? l.due_at)}</span>
                  ) : (
                    <span className="small muted">
                      {l.installment && l.next_due_at && (l.outstanding ?? 0) > l.installment
                        ? `Next installment ${shortDate(l.next_due_at)} · final date ${shortDate(l.due_at)}`
                        : `${l.status === "overdue" ? "Overdue" : "Due"} ${shortDate(l.due_at)}`}{" "}
                      · {(l.interest_rate * 100).toFixed(0)}% interest
                      {l.penalty ? ` · penalty ${naira(l.penalty)}` : ""}
                    </span>
                  )}
                  {l.status === "active" || l.status === "overdue" ? (
                    <span className="small muted">
                      Paid {naira(l.paid ?? 0)} · left {naira(l.outstanding ?? 0)}
                      {l.installment ? ` · ${naira(l.installment)} a month` : ""}
                    </span>
                  ) : null}
                  {l.decision_note ? <span className="small muted">{l.decision_note}</span> : null}
                </div>
                {l.status === "active" || l.status === "overdue" ? (
                  <div className="col" style={{ gap: 6, alignItems: "flex-end" }}>
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null || !l.outstanding}
                      onClick={() =>
                        void repayLoan(l.id, "installment").then((message) => {
                          if (message) setNotice(message);
                        })
                      }
                    >
                      {busy === "repay" ? "…" : `Pay ${naira(Math.min(l.installment ?? l.outstanding ?? 0, l.outstanding ?? 0))}`}
                    </button>
                    <button
                      className="btn btn-sm btn-ghost"
                      disabled={busy !== null || !l.outstanding}
                      onClick={() =>
                        void repayLoan(l.id, "full").then((message) => {
                          if (message) setNotice(message);
                        })
                      }
                    >
                      Repay all
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <Link className="btn btn-block" to="/phone/property">
        Property and assets
      </Link>

      <span className="section-label">Recent transactions</span>
      <Card>
        {state.transactions.slice(0, 12).map((t) => (
          <div key={t.id} className="row between">
            <div className="col grow">
              <span className="small" style={{ fontWeight: 600 }}>
                {t.description}
              </span>
              <span className="small muted">{shortDate(t.timestamp)} · {t.type.replace(/_/g, " ")}</span>
            </div>
            <span className={`mono small ${t.amount >= 0 ? "amount-pos" : "amount-neg"}`}>{naira(t.amount)}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}
