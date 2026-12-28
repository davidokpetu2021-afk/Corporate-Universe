import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGame } from "../state/GameContext";
import { noticePopupsEnabled } from "../lib/noticePrefs";
import type { Notification } from "../types";
import { CalendarReminderActions } from "./CalendarReminderActions";

const BANNER_MS = 5000;
const REMINDER_MS = 12000;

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
  const [sheetOpen, setSheetOpen] = useState(false);
  const shown = useRef<Set<string>>(new Set());
  const openedAt = useRef<string>(new Date().toISOString());

  // Pick the next important notification that arrived while this app was open.
  // Bar notices skip the pop-up when the player turns it off, but stay unread.
  useEffect(() => {
    if (!state || current) return;
    const popupsOn = noticePopupsEnabled();
    const next = state.notifications
      .filter(
        (n) =>
          !n.read &&
          n.priority === "high" &&
          !shown.current.has(n.id) &&
          String(n.banner_at ?? n.created_at) >= openedAt.current,
      )
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
      .find((n) => {
        if (n.app === "notice" && !popupsOn) {
          shown.current.add(n.id);
          return false;
        }
        return true;
      });
    if (next) {
      shown.current.add(next.id);
      setCurrent(next);
    }
  }, [state, current]);

  // Close a bar pop-up at once when the player turns bar pop-ups off.
  useEffect(() => {
    const onPrefs = () => {
      if (!noticePopupsEnabled()) setCurrent((now) => (now?.app === "notice" ? null : now));
    };
    window.addEventListener("notice-prefs", onPrefs);
    return () => window.removeEventListener("notice-prefs", onPrefs);
  }, []);

  // Keep the banner for a few real seconds, then remove it. The record stays.
  // A Calendar reminder stays longer so the player can edit the slot or cancel.
  // It never closes while the edit or cancel sheet is open.
  useEffect(() => {
    if (!current || sheetOpen) return;
    const ms = current.calendar_event_id ? REMINDER_MS : BANNER_MS;
    const timer = setTimeout(() => setCurrent(null), ms);
    return () => clearTimeout(timer);
  }, [current, sheetOpen]);

  if (!current) return null;

  const open = () => {
    const target = current.action;
    void markRead(current.id);
    setCurrent(null);
    if (target) navigate(target);
    else navigate("/notifications");
  };

  return (
    <div className="notif-banner" role="status" aria-live="polite">
      <div className="notif-banner-content">
        <button className="notif-banner-main" onClick={open}>
          <span className="notif-banner-app">{current.sender || current.app}</span>
          <span className="notif-banner-title">{current.title}</span>
          <span className="notif-banner-body">{current.body}</span>
        </button>
        <CalendarReminderActions
          notification={current}
          variant="banner"
          onOpenChange={setSheetOpen}
          onDone={() => setCurrent(null)}
        />
      </div>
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
