import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGame } from "../state/GameContext";
import { notificationTone } from "../lib/format";
import type { Notification } from "../types";

const BANNER_MS = 6000;

/**
 * Native-phone style banner for important events.
 *
 * The banner shows once for six seconds. It never deletes the notification: the
 * row stays in the notification centre. A tap opens the record that caused it.
 */
export function NotificationBanner() {
  const { state, markRead, clearError } = useGame();
  const navigate = useNavigate();
  const [current, setCurrent] = useState<Notification | null>(null);
  const shown = useRef<Set<string>>(new Set());
  const openedAt = useRef<string>(new Date().toISOString());

  // Pick the next important notification that arrived while this app was open.
  useEffect(() => {
    if (!state || current) return;
    const next = state.notifications
      .filter(
        (n) =>
          !n.read &&
          n.priority === "high" &&
          !shown.current.has(n.id) &&
          String(n.banner_at ?? n.created_at) >= openedAt.current,
      )
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0];
    if (next) {
      shown.current.add(next.id);
      setCurrent(next);
    }
  }, [state, current]);

  // Keep the banner for six real seconds, then remove it. The record stays.
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => setCurrent(null), BANNER_MS);
    return () => clearTimeout(timer);
  }, [current]);

  if (!current) return null;

  const open = () => {
    const target = current.action;
    void markRead(current.id);
    setCurrent(null);
    if (target) navigate(target);
    else navigate("/notifications");
  };

  return (
    <div className={`notif-banner ${notificationTone(current)}`} role="status" aria-live="polite">
      <button className="notif-banner-main" onClick={open}>
        <span className="notif-banner-app">{current.sender || current.app}</span>
        <span className="notif-banner-title">{current.title}</span>
        <span className="notif-banner-body">{current.body}</span>
      </button>
      <button
        className="notif-banner-close"
        aria-label="Dismiss notification"
        onClick={(event) => {
          event.stopPropagation();
          setCurrent(null);
          clearError();
        }}
      >
        ×
      </button>
    </div>
  );
}
