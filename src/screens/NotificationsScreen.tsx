import { useState } from "react";
import { useGame, useGameState } from "../state/GameContext";
import { useNavigate } from "react-router-dom";
import { Avatar, Card, Empty, PageHead } from "../components/Bits";
import { appLabel, relativeTime } from "../lib/format";
import { CalendarReminderActions } from "../components/CalendarReminderActions";
import type { Notification } from "../types";

export default function NotificationsScreen() {
  const state = useGameState();
  const { markRead, busy } = useGame();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<string>("all");
  const [readFilter, setReadFilter] = useState<"all" | "unread" | "read">("all");
  const [query, setQuery] = useState("");

  const all = state.notifications;
  const lifeEvents = state.lifeEvents ?? [];
  const unreadCount = all.filter((n) => !n.read).length;
  const apps: string[] = [];
  for (const n of all) if (!apps.includes(n.app)) apps.push(n.app);
  const active = filter === "all" || filter === "life" || apps.includes(filter) ? filter : "all";
  const baseList: Notification[] =
    active === "life" ? lifeEvents : active === "all" ? all : all.filter((n) => n.app === active);
  const appUnread =
    active !== "all" && active !== "life" ? all.filter((n) => !n.read && n.app === active).length : 0;
  const needle = query.trim().toLowerCase();
  const list = baseList.filter((n) => {
    if (readFilter === "unread" && n.read) return false;
    if (readFilter === "read" && !n.read) return false;
    if (!needle) return true;
    return [n.title, n.body, n.sender].some((part) => String(part ?? "").toLowerCase().includes(needle));
  });

  const openSource = (id: string, action?: string | null) => {
    void markRead(id);
    if (action) navigate(action);
  };
  const senderNpcId = (sender?: string | null) => {
    const name = String(sender ?? "").trim();
    if (!name) return undefined;
    return state.relationships.find((r) => r.name === name)?.npc_id;
  };

  return (
    <div className="page">
      <PageHead title="Notifications" />

      {all.some((n) => !n.read) ? (
        <div className="row" style={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
          {appUnread > 0 ? (
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy !== null}
              onClick={() => void markRead(undefined, active)}
            >
              Mark {appLabel(active)} read
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={busy !== null}
            onClick={() => void markRead()}
          >
            Mark all read
          </button>
        </div>
      ) : null}

      <div className="field">
        <label className="field-label" htmlFor="notification-search">
          Search notifications
        </label>
        <input
          id="notification-search"
          className="input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Title, text or sender"
          type="search"
        />
      </div>

      <div className="chip-row">
        {(["all", "unread", "read"] as const).map((id) => (
          <button
            key={id}
            type="button"
            className={`chip ${readFilter === id ? "selected" : ""}`}
            onClick={() => setReadFilter(id)}
          >
            {id === "all" ? "All read states" : id === "unread" ? `Unread${unreadCount > 0 ? ` · ${unreadCount}` : ""}` : "Read"}
          </button>
        ))}
      </div>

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

      {list.length === 0 ? (
        <Empty>
          {needle || readFilter !== "all"
            ? "No notifications match these filters."
            : active === "life"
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
                {senderNpcId(n.sender) ? (
                  <Avatar name={String(n.sender)} npcId={senderNpcId(n.sender)} size="sm" />
                ) : null}
                <span style={{ fontWeight: 650, fontSize: 13.5, flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" }}>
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
              <CalendarReminderActions notification={n} variant="card" />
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
                  <span className="pill">read</span>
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