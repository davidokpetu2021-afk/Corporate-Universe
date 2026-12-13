import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useGame } from "../state/GameContext";
import { clock, fullDate, gameDay, relativeTime } from "../lib/format";
import { Empty } from "./Bits";
import { NotificationBanner } from "./NotificationBanner";

const NAV = [
  { to: "/", label: "Home", icon: "⌂", end: true },
  { to: "/phone", label: "Phone", icon: "▣" },
  { to: "/world", label: "World", icon: "◎" },
  { to: "/career", label: "Career", icon: "◈" },
  { to: "/more", label: "More", icon: "☰" },
];

export default function Layout() {
  const { state, liveNow, error, clearError, markRead } = useGame();
  const [bellOpen, setBellOpen] = useState(false);
  const location = useLocation();

  if (!state) return null;
  const unread = state.notifications.filter((n) => !n.read).length;
  const nearNotification = state.notifications.slice(0, 12);

  return (
    <div className="app-shell">
      <NotificationBanner />
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">CUNIVERSE 2</span>
          <span className="brand-sub">
            {fullDate(liveNow)} · {clock(liveNow)} · Lekota · Day {gameDay(liveNow)}
          </span>
        </div>
        <button
          className="btn btn-sm btn-ghost"
          onClick={() => {
            setBellOpen(true);
            if (unread > 0) void markRead();
          }}
          aria-label="Notifications"
          style={{ position: "relative" }}
        >
          ◦
          {unread > 0 ? <span className="pill accent" style={{ marginLeft: 2 }}>{unread}</span> : null}
        </button>
      </header>

      {error ? (
        <div style={{ padding: "0 16px" }}>
          <div className="banner bad" onClick={clearError} role="alert">
            {error} <span className="muted small">(tap to dismiss)</span>
          </div>
        </div>
      ) : null}

      {state.jail.active ? (
        <div style={{ padding: "0 16px" }}>
          <div className="banner bad">
            In a police cell for {state.jail.reason} · {state.jail.daysLeft} day
            {state.jail.daysLeft === 1 ? "" : "s"} left. Advance time to serve the sentence.
          </div>
        </div>
      ) : null}

      <main key={location.pathname} style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <Outlet />
      </main>

      <nav className="bottom-nav">
        <div className="bottom-nav-inner">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
            >
              <span className="nav-icon" aria-hidden>
                {item.icon}
              </span>
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>

      {bellOpen ? (
        <div className="sheet-backdrop" onClick={() => setBellOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <h3 className="card-title">Notifications</h3>
              <button className="btn btn-sm btn-ghost" onClick={() => setBellOpen(false)}>
                Close
              </button>
            </div>
            {nearNotification.length === 0 ? (
              <Empty>Nothing yet. The city is quiet.</Empty>
            ) : (
              <div className="list">
                {nearNotification.map((n) => (
                  <div key={n.id} className="list-item">
                    <div className="grow col">
                      <div className="row between">
                        <span style={{ fontWeight: 600, fontSize: 13.5 }}>{n.title}</span>
                        <span className="small muted">{relativeTime(n.created_at, state.save.now)}</span>
                      </div>
                      <span className="small muted">{n.body}</span>
                      <span className="small" style={{ color: "var(--muted-2)" }}>
                        {n.app}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

    </div>
  );
}
