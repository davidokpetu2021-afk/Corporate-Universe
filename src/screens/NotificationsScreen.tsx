import { useState } from "react";
import { useGame, useGameState } from "../state/GameContext";
import { useNavigate } from "react-router-dom";
import { Banner, Card, Empty, PageHead } from "../components/Bits";
import { naira, relativeTime, shortDate } from "../lib/format";

export default function NotificationsScreen() {
  const state = useGameState();
  const { markRead, reportRobbery, busy } = useGame();
  const navigate = useNavigate();
  const [notice, setNotice] = useState<string | null>(null);
  const cases = state.policeCases ?? [];
  const caseStatus: Record<string, string> = {
    none: "Not reported",
    pending: "Under review",
    recovered: "Recovered",
    closed: "Closed",
  };

  const report = async () => {
    setNotice(null);
    const message = await reportRobbery();
    if (message) setNotice(message);
  };

  const openSource = (id: string, action?: string | null) => {
    void markRead(id);
    if (action) navigate(action);
  };

  return (
    <div className="page">
      <PageHead title="Notifications" />
      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {cases.length > 0 ? (
        <Card className="accent">
          <span className="section-label">Police cases</span>
          <div className="col" style={{ gap: 8 }}>
            {cases.map((c) => (
              <div key={c.id} className="col" style={{ gap: 2 }}>
                <div className="row between">
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>
                    Robbery · {shortDate(c.robberyAt)}
                  </span>
                  <span className={`pill ${c.status === "recovered" ? "good" : c.status === "pending" ? "accent" : c.status === "none" ? "bad" : ""}`}>
                    {caseStatus[c.status] ?? c.status}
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
        </Card>
      ) : null}
      {state.notifications.length === 0 ? (
        <Empty>No notifications yet.</Empty>
      ) : (
        <div className="list">
          {state.notifications.map((n) => (
            <Card key={n.id} className={n.read ? "" : "accent"}>
              <div className="row between">
                <span style={{ fontWeight: 650, fontSize: 13.5 }}>{n.title}</span>
                <span className="small muted">{relativeTime(n.created_at, state.save.now)}</span>
              </div>
              {n.body && n.body !== n.title ? <p className="card-text">{n.body}</p> : null}
              <div className="row between small">
                <span className="muted">{n.app === "notice" ? "Notice" : n.app}</span>
                {!n.read ? (
                  <button
                    className="btn btn-sm"
                    disabled={busy !== null}
                    onClick={() => void markRead(n.id)}
                  >
                    Mark read
                  </button>
                ) : (
                  <span className="pill good">read</span>
                )}
                {n.action ? (
                  <button className="btn btn-sm btn-accent" onClick={() => openSource(n.id, n.action)}>
                    Open
                  </button>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
