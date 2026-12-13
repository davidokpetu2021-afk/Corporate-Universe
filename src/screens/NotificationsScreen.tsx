import { useGame, useGameState } from "../state/GameContext";
import { useNavigate } from "react-router-dom";
import { Card, Empty, PageHead } from "../components/Bits";
import { relativeTime } from "../lib/format";

export default function NotificationsScreen() {
  const state = useGameState();
  const { markRead, busy } = useGame();
  const navigate = useNavigate();

  const openSource = (id: string, action?: string | null) => {
    void markRead(id);
    if (action) navigate(action);
  };

  return (
    <div className="page">
      <PageHead title="Notifications" />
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
              <p className="card-text">{n.body}</p>
              <div className="row between small">
                <span className="muted">{n.app}</span>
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
