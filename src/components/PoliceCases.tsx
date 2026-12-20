import { useState } from "react";
import { Banner, Card } from "./Bits";
import { useGame, useGameState } from "../state/GameContext";
import { naira, shortDate } from "../lib/format";

const CASE_STATUS: Record<string, string> = {
  none: "Not reported",
  pending: "Under review",
  recovered: "Recovered",
  closed: "Closed",
};

/** Police case list for each robbery. The latest case can be reported here. */
export function PoliceCasesCard({ hideWhenEmpty = false }: { hideWhenEmpty?: boolean }) {
  const state = useGameState();
  const { reportRobbery, busy } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const cases = state.policeCases ?? [];

  if (cases.length === 0 && hideWhenEmpty) return null;

  const report = async () => {
    setNotice(null);
    const message = await reportRobbery();
    if (message) setNotice(message);
  };

  return (
    <Card className="accent">
      <span className="section-label">Police cases</span>
      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {cases.length === 0 ? (
        <span className="small muted">No recent robbery to report.</span>
      ) : (
        <div className="col" style={{ gap: 8 }}>
          {cases.map((c) => (
            <div key={c.id} className="col" style={{ gap: 2 }}>
              <div className="row between">
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>Robbery · {shortDate(c.robberyAt)}</span>
                <span className={`pill ${c.status === "recovered" ? "good" : c.status === "pending" ? "accent" : c.status === "none" ? "bad" : ""}`}>
                  {CASE_STATUS[c.status] ?? c.status}
                </span>
              </div>
              <span className="small muted">
                ₦{Math.round(c.amount).toLocaleString("en-NG")} taken from wallet
                {c.payout > 0 ? ` · ${naira(c.payout)} recovered` : ""}
                {c.status === "pending" && c.dueAt ? ` · update by ${shortDate(c.dueAt)}` : ""}
              </span>
              {c.latest && c.canReport ? (
                <button className="btn btn-sm btn-accent" disabled={busy !== null} onClick={() => void report()}>
                  {busy === "police" ? "Filing…" : "Report to police"}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
