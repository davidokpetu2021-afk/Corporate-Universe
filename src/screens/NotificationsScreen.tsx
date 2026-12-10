import { useGame, useGameState } from "../state/GameContext";
import { Card, Empty, PageHead } from "../components/Bits";
import { relativeTime } from "../lib/format";

export default function NotificationsScreen() {
  const state = useGameState();
  const { markRead, busy } = useGame();

  return (
    <div className="page">
      <PageHead title="Notifications" sub="City and personal alerts." />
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
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
