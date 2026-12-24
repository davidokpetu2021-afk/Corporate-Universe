import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useGame } from "../state/GameContext";
import { appLabel, clock, gameDay, relativeTime } from "../lib/format";
import { Banner, Empty } from "./Bits";
import { LineIcon } from "./Icons";
import { NotificationBanner } from "./NotificationBanner";
import type { Notification } from "../types";

const NAV = [
  { to: "/", label: "Home", icon: "home", end: true },
  { to: "/phone", label: "Phone", icon: "phone" },
  { to: "/world", label: "World", icon: "world" },
  { to: "/career", label: "Career", icon: "career" },
  { to: "/more", label: "More", icon: "more" },
];

export default function Layout() {
  const { state, liveNow, error, offline, clearError, markRead } = useGame();
  const [bellOpen, setBellOpen] = useState(false);
  const lastTapRef = useRef(0);
  const sheetRef = useRef<HTMLDivElement>(null);

  // The bell sheet works by keyboard: focus moves inside, Tab stays inside,
  // Escape closes it and focus returns to the bell button.
  useEffect(() => {
    if (!bellOpen) return;
    const sheet = sheetRef.current;
    const previous = document.activeElement as HTMLElement | null;
    sheet?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setBellOpen(false);
        return;
      }
      if (event.key !== "Tab" || !sheet) return;
      const items = Array.from(
        sheet.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (items.length === 0) {
        event.preventDefault();
        sheet.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === sheet)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [bellOpen]);
  const location = useLocation();
  const navigate = useNavigate();

  // Alt+1 to Alt+5 open the five bottom tabs.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const codeMatch = /^(?:Digit|Numpad)([1-5])$/.exec(event.code);
      const index = (codeMatch ? Number(codeMatch[1]) : Number(event.key)) - 1;
      if (!Number.isInteger(index) || index < 0 || index >= NAV.length) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      navigate(NAV[index].to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  // A new page starts at the top. The layout stays mounted so the phone frame
  // and other shared shells never jump on a route change.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Double tap (or double click) the sticky header to open the private admin page.
  const onHeaderTap = (event: PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button, a")) return;
    const now = Date.now();
    if (now - lastTapRef.current < 500) {
      lastTapRef.current = 0;
      navigate("/admin");
    } else {
      lastTapRef.current = now;
    }
  };

  if (!state) return null;
  const unread = state.notifications.filter((n) => !n.read).length;
  const nearNotification = [...state.notifications]
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, 12);
  const todayKey = String(state.save.now).slice(0, 10);
  const notificationGroups: { key: string; label: string; items: Notification[] }[] = [];
  for (const n of nearNotification) {
    const key = String(n.created_at).slice(0, 10);
    let group = notificationGroups.find((g) => g.key === key);
    if (!group) {
      const label =
        key === todayKey
          ? "Today"
          : new Date(n.created_at).toLocaleDateString("en-GB", {
              weekday: "short",
              day: "2-digit",
              month: "short",
              timeZone: "UTC",
            });
      group = { key, label, items: [] };
      notificationGroups.push(group);
    }
    group.items.push(n);
  }

  const openNotification = (n: Notification) => {
    setBellOpen(false);
    if (!n.read) void markRead(n.id);
    navigate(n.action ?? "/notifications");
  };

  const phoneRoute = location.pathname.startsWith("/phone");

  return (
    <div className={`app-shell ${phoneRoute ? "phone-shell" : ""}`.trim()}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <NotificationBanner />
      <header className="topbar" onPointerUp={onHeaderTap} onDoubleClick={() => navigate("/admin")}>
        <div className="brand">
          <span className="brand-mark">CUNIVERSE 2</span>
          <span className="brand-sub">
            {new Date(liveNow).toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", timeZone: "UTC" })} · {clock(liveNow)} · Day {gameDay(liveNow)}
          </span>
        </div>
        <button
          className="btn btn-sm btn-ghost"
          onClick={() => setBellOpen(true)}
          aria-label={`Notifications, ${unread} unread`}
          style={{ position: "relative" }}
        >
          <LineIcon name="bell" size={20} />
          {unread > 0 ? <span className="pill info" style={{ marginLeft: 2 }}>{unread}</span> : null}
        </button>
      </header>

      {offline ? (
        <div className="shell-banner">
          <div className="shell-status" role="status" aria-live="polite">
            Reconnecting… Your last state is still on screen.
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="shell-banner">
          <Banner tone="bad" text={error} onClick={clearError} role="alert">
            {error} <span className="muted small">(tap to dismiss)</span>
          </Banner>
        </div>
      ) : null}

      {state.jail.active ? (
        <div className="shell-banner">
          <Banner
            tone="bad"
            text={`In a police cell for ${state.jail.reason} · ${state.jail.daysLeft} day${state.jail.daysLeft === 1 ? "" : "s"} left. Advance time to serve the sentence.`}
          >
            In a police cell for {state.jail.reason} · {state.jail.daysLeft} day
            {state.jail.daysLeft === 1 ? "" : "s"} left. Advance time to serve the sentence.
          </Banner>
        </div>
      ) : null}

      <main id="main-content" tabIndex={-1} style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <Outlet />
      </main>

      <nav className="bottom-nav">
        <div className="bottom-nav-inner">
          {NAV.map((item, index) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              aria-keyshortcuts={`Alt+${index + 1}`}
              className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
            >
              <span className="nav-icon" aria-hidden>
                <LineIcon name={item.icon} size={21} />
              </span>
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>

      {bellOpen ? (
        <div className="sheet-backdrop" onClick={() => setBellOpen(false)}>
          <div
            className="sheet"
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-head">
              <h3 className="card-title">Notifications</h3>
              <div className="sheet-actions">
                {unread > 0 ? (
                  <button className="btn btn-sm btn-ghost" onClick={() => void markRead()}>
                    Mark all read
                  </button>
                ) : null}
                <Link className="btn btn-sm btn-ghost" to="/notifications" onClick={() => setBellOpen(false)}>
                  View all
                </Link>
                <button className="btn btn-sm btn-ghost" onClick={() => setBellOpen(false)}>
                  Close
                </button>
              </div>
            </div>
            {nearNotification.length === 0 ? (
              <Empty>Nothing yet. The city is quiet.</Empty>
            ) : (
              <div className="col" style={{ gap: 10 }}>
                {notificationGroups.map((group) => (
                  <div key={group.key} className="col" style={{ gap: 6 }}>
                    <span className="section-label">{group.label}</span>
                    <div className="list">
                      {group.items.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          className={`list-item notif-row notif-box ${n.read ? "read" : "unread"}`.trim()}
                          onClick={() => openNotification(n)}
                        >
                          <span className={`notif-dot ${n.read ? "read" : ""}`} aria-hidden />
                          <div className="grow col">
                            <div className="row between">
                              <span className="sr-only">{n.read ? "" : "Unread. "}</span>
                              <span style={{ fontWeight: n.read ? 500 : 650, fontSize: 13.5, flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" }}>
                                {n.title}
                              </span>
                              {(n.repeat_count ?? 0) > 0 ? (
                                <span className="pill" style={{ marginLeft: 6, flexShrink: 0 }}>{`×${(n.repeat_count ?? 0) + 1}`}</span>
                              ) : null}
                              <span className="small muted" style={{ whiteSpace: "nowrap", flexShrink: 0, marginLeft: 8 }}>
                                {relativeTime(n.created_at, state.save.now)}
                              </span>
                            </div>
                            {n.body && n.body !== n.title ? (
                              <span className="small muted notif-preview">{n.body}</span>
                            ) : null}
                            <span className="small" style={{ color: "var(--muted-2)" }}>
                              {n.sender || appLabel(n.app)} · open ›
                            </span>
                          </div>
                        </button>
                      ))}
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
