import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty } from "../../../components/Bits";
import { naira, shortDate } from "../../../lib/format";
import { POLICE_CASE_STATUS } from "./shared";

export function PoliceApp() {
  const state = useGameState();
  const { reportRobbery, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const cases = state.policeCases ?? [];
  const robbery = state.robbery;

  const report = async () => {
    if (busy) return;
    setNotice(null);
    const message = await reportRobbery();
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Metropolitan Police</span>
        <span style={{ fontWeight: 650, fontSize: 14 }}>Robbery reports</span>
        <span className="small muted">
          Report a robbery within 7 days. A case settles in 3 days. If the police find the robbers, half of the loss not
          paid by insurance comes back to your wallet.
        </span>
        {robbery?.lastAt ? (
          <div className="row between small">
            <span className="muted">Last robbery</span>
            <span className="mono">
              {shortDate(robbery.lastAt)} · {naira(robbery.lastAmount)}
            </span>
          </div>
        ) : null}
      </Card>

      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      <span className="section-label">Your cases</span>
      {cases.length === 0 ? (
        <Empty>No robbery on record. Your record is clean.</Empty>
      ) : (
        cases.map((c) => (
          <Card key={c.id}>
            <div className="row between">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>Robbery · {shortDate(c.robberyAt)}</span>
              <span
                className={`pill ${c.status === "recovered" ? "good" : c.status === "pending" ? "accent" : c.status === "none" ? "bad" : ""}`}
              >
                {POLICE_CASE_STATUS[c.status] ?? c.status}
              </span>
            </div>
            <div className="row between small">
              <span className="muted">Taken from wallet</span>
              <span className="mono">{naira(c.amount)}</span>
            </div>
            {c.payout > 0 ? (
              <div className="row between small">
                <span className="muted">Recovered</span>
                <span className="mono amount-pos">{naira(c.payout)}</span>
              </div>
            ) : null}
            {c.status === "pending" && c.dueAt ? (
              <span className="small muted">Police update due {shortDate(c.dueAt)}.</span>
            ) : null}
            {c.status === "none" && c.canReport ? (
              <button
                className="btn btn-sm btn-accent btn-block"
                style={{ marginTop: 8 }}
                disabled={busy !== null}
                onClick={() => void report()}
              >
                {busy === "police" ? "Filing…" : "Report to police"}
              </button>
            ) : null}
            {c.status === "none" && !c.canReport ? (
              <span className="small muted">
                This case can no longer be reported. The police take reports within 7 days of the robbery.
              </span>
            ) : null}
          </Card>
        ))
      )}

      <Link className="btn btn-block" to="/phone/bank">
        Wallet insurance in Bank
      </Link>
    </div>
  );
}
