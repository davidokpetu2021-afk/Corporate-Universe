import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useGame } from "../state/GameContext";
import { clock, fullDate, relativeTime, shortDate } from "../lib/format";
import { Card, Empty } from "./Bits";

const NAV = [
  { to: "/", label: "Home", icon: "⌂", end: true },
  { to: "/phone", label: "Phone", icon: "▣" },
  { to: "/world", label: "World", icon: "◎" },
  { to: "/career", label: "Career", icon: "◈" },
  { to: "/more", label: "More", icon: "☰" },
];

export default function Layout() {
  const { state, advanceTime, busy, error, clearError, markRead } = useGame();
  const [bellOpen, setBellOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const location = useLocation();

  if (!state) return null;
  const unread = state.notifications.filter((n) => !n.read).length;
  const nearNotification = state.notifications.slice(0, 12);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">Corporate Universe</span>
          <span className="brand-sub">
            {fullDate(state.save.now)} · {clock(state.save.now)} · Lekota · Day {state.save.day}
          </span>
        </div>
        <button className="btn btn-sm btn-ghost" onClick={() => setTimeOpen(true)} aria-label="Advance time">
          ⏱
        </button>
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

      {timeOpen ? (
        <div className="sheet-backdrop" onClick={() => setTimeOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h3 className="card-title">Advance time</h3>
            <p className="card-text">
              Salary, rent, deadlines and city news resolve when time moves. Today is {shortDate(state.save.now)}.
            </p>
            <Card>
              <div className="row between small">
                <span className="muted">Upcoming</span>
                <span>{state.calendar.filter((e) => e.status === "scheduled").length} scheduled</span>
              </div>
              <div className="row between small">
                <span className="muted">Objective</span>
                <span className="truncate" style={{ maxWidth: "65%" }}>
                  {state.save.objective}
                </span>
              </div>
            </Card>
            <div className="row" style={{ gap: 8 }}>
              {[1].map((d) => (
                <button
                  key={d}
                  className={`btn ${d === 1 ? "btn-accent" : ""} grow`}
                  disabled={busy !== null}
                  onClick={async () => {
                    setTimeOpen(false);
                    await advanceTime(d);
                  }}
                >
                  {d} day{d > 1 ? "s" : ""}
                </button>
              ))}
            </div>
            <button className="btn btn-ghost btn-block" onClick={() => setTimeOpen(false)}>
              Stay on this day
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
