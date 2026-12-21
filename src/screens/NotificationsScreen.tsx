import { useState } from "react";
import { useGame, useGameState } from "../state/GameContext";
import { useNavigate } from "react-router-dom";
import { Card, Empty, PageHead } from "../components/Bits";
import { appLabel, relativeTime } from "../lib/format";
import {
  barsToNoticesEnabled,
  noticePopupsEnabled,
  setBarsToNotices,
  setNoticePopups,
} from "../lib/noticePrefs";
import type { Notification } from "../types";

export default function NotificationsScreen() {
  const state = useGameState();
  const { markRead, busy } = useGame();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<string>("all");
  const [saveBars, setSaveBars] = useState(() => barsToNoticesEnabled());
  const [popups, setPopups] = useState(() => noticePopupsEnabled());

  const all = state.notifications;
  const lifeEvents = state.lifeEvents ?? [];
  const apps: string[] = [];
  for (const n of all) if (!apps.includes(n.app)) apps.push(n.app);
  // Fall back to All when the chosen filter has no rows left.
  const active = filter === "all" || filter === "life" || apps.includes(filter) ? filter : "all";
  const list: Notification[] =
    active === "life" ? lifeEvents : active === "all" ? all : all.filter((n) => n.app === active);

  const toggleBars = () => {
    const next = !saveBars;
    setSaveBars(next);
    setBarsToNotices(next);
  };

  const togglePopups = () => {
    const next = !popups;
    setPopups(next);
    setNoticePopups(next);
  };

  const openSource = (id: string, action?: string | null) => {
    void markRead(id);
    if (action) navigate(action);
  };

  return (
    <div className="page">
      <PageHead title="Notifications" />

      <div className="chip-row">
        <button className={`chip ${active === "all" ? "selected" : ""}`} onClick={() => setFilter("all")}>
          All
        </button>
        <button className={`chip ${active === "life" ? "selected" : ""}`} onClick={() => setFilter("life")}>
          Life events{lifeEvents.length > 0 ? ` · ${lifeEvents.length}` : ""}
        </button>
        {apps.map((app) => (
          <button key={app} className={`chip ${active === app ? "selected" : ""}`} onClick={() => setFilter(app)}>
            {appLabel(app)}
          </button>
        ))}
      </div>

      <Card>
        <div className="row between" style={{ gap: 12 }}>
          <div className="col">
            <span style={{ fontWeight: 650 }}>Save feedback bars</span>
            <span className="small muted">
              Red and green feedback bars come as notifications: an unread row here and a pop-up in the normal notification frame. They never go to Corporate Mail.
            </span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${saveBars ? "selected" : ""}`}
            aria-pressed={saveBars}
            onClick={toggleBars}
          >
            {saveBars ? "On" : "Off"}
          </button>
        </div>
      </Card>

      <Card>
        <div className="row between" style={{ gap: 12 }}>
          <div className="col">
            <span style={{ fontWeight: 650 }}>Bar notice pop-ups</span>
            <span className="small muted">
              Red and green feedback bars pop up on screen. When this is off, they stay in the bell list and on this page.
            </span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${popups ? "selected" : ""}`}
            aria-pressed={popups}
            onClick={togglePopups}
          >
            {popups ? "On" : "Off"}
          </button>
        </div>
      </Card>

      {list.length === 0 ? (
        <Empty>
          {active === "life"
            ? "No life events from your relations yet."
            : active === "all"
              ? "No notifications yet."
              : `No ${appLabel(active)} notifications yet.`}
        </Empty>
      ) : (
        <div className="list">
          {list.map((n) => (
            <Card key={n.id}>
              <div className="row between">
                <span style={{ fontWeight: 650, fontSize: 13.5, flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {n.title}
                </span>
                {(n.repeat_count ?? 0) > 0 ? (
                  <span className="pill" style={{ marginLeft: 6, flexShrink: 0 }}>{`×${(n.repeat_count ?? 0) + 1}`}</span>
                ) : null}
                <span className="small muted" style={{ whiteSpace: "nowrap", flexShrink: 0, marginLeft: 8 }}>
                  {relativeTime(n.created_at, state.save.now)}
                </span>
              </div>
              {n.body && n.body !== n.title ? <p className="card-text">{n.body}</p> : null}
              <div className="row between small">
                <span className="muted">{active === "life" ? "Life event" : appLabel(n.app)}</span>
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
