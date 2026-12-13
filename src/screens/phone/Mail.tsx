import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGame, useGameState } from "../../state/GameContext";
import { Card, Empty } from "../../components/Bits";
import { api } from "../../lib/api";
import { clock, shortDate } from "../../lib/format";

/** Corporate mail. It is the official record for bills, board notices, licences,
 *  statements and HR letters. Each row shows the sender, time, document, and an
 *  action that opens the source record. */
export function MailApp() {
  const state = useGameState();
  const { replyMail, markRead, busy } = useGame();
  const navigate = useNavigate();
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Record<string, string[]>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);

  const mail = state.notifications.filter((n) => ["mail", "linkedwork", "business"].includes(n.app));
  const shown = unreadOnly ? mail.filter((m) => !m.read) : mail;
  const unread = mail.filter((m) => !m.read).length;

  const fallbackFor = (title: string) =>
    title.toLowerCase().includes("hr")
      ? ["Thank you, I will review this.", "Could you clarify one point?", "Noted, I will follow up."]
      : ["Thank you for the update.", "Noted.", "I will act on this."];

  const loadSuggestions = async (id: string, refresh = false) => {
    if (!refresh && suggestions[id]) return;
    setLoadingId(id);
    try {
      const result = await api.mailSuggestions(id);
      setSuggestions((prev) => ({ ...prev, [id]: result.suggestions.slice(0, 3) }));
    } catch {
      const item = mail.find((m) => m.id === id);
      setSuggestions((prev) => ({ ...prev, [id]: fallbackFor(item?.title ?? "") }));
    } finally {
      setLoadingId(null);
    }
  };

  const sendReply = async (id: string, text: string) => {
    setNotice(null);
    const msg = await replyMail(id, text);
    if (msg) {
      setNotice(msg);
      setOpenId(null);
    }
  };

  const openSource = (action: string | null | undefined, id: string) => {
    if (!action) return;
    void markRead(id);
    navigate(action);
  };

  return (
    <div className="col" style={{ gap: 8 }}>
      {notice ? <div className="banner good">{notice}</div> : null}
      <div className="row between">
        <span className="section-label">Inbox · {unread} unread</span>
        <button className="btn btn-sm btn-ghost" onClick={() => setUnreadOnly((v) => !v)}>
          {unreadOnly ? "Show all" : "Unread only"}
        </button>
      </div>
      {shown.length === 0 ? <Empty>No corporate mail yet.</Empty> : null}
      {shown.map((m) => (
        <Card key={m.id} className={m.read ? "" : "accent"}>
          <div className="row between">
            <span className="small" style={{ fontWeight: 650, color: "var(--muted-2)" }}>
              {m.sender || "CUNIVERSE"}
            </span>
            <span className="small muted">
              {shortDate(m.created_at)} {clock(m.created_at)}
            </span>
          </div>
          <span style={{ fontWeight: 650, fontSize: 13.5 }}>{m.title}</span>
          <p className="card-text">{m.body}</p>
          <div className="row between small">
            <span className={`pill ${m.read ? "" : "accent"}`}>{m.read ? "read" : "unread"}</span>
            {m.priority === "high" ? <span className="pill bad">important</span> : null}
          </div>
          {m.attachment ? (
            <div className="row between small" style={{ marginTop: 6 }}>
              <span className="muted">📎 {m.attachment.label}</span>
              <span className="pill">{m.attachment.kind}</span>
            </div>
          ) : null}
          <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            {m.action ? (
              <button className="btn btn-sm btn-accent" onClick={() => openSource(m.action, m.id)}>
                Open
              </button>
            ) : null}
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => {
                const next = openId === m.id ? null : m.id;
                setOpenId(next);
                if (next) {
                  void loadSuggestions(next);
                  if (!m.read) void markRead(m.id);
                }
              }}
            >
              {openId === m.id ? "Close" : "Reply"}
            </button>
            {!m.read ? (
              <button className="btn btn-sm btn-ghost" disabled={busy !== null} onClick={() => void markRead(m.id)}>
                Mark read
              </button>
            ) : null}
          </div>
          {openId === m.id ? (
            <div className="col" style={{ gap: 6, marginTop: 8 }}>
              {loadingId === m.id ? (
                <span className="small muted">Writing replies…</span>
              ) : (
                <>
                  {(suggestions[m.id] ?? fallbackFor(m.title)).map((p) => (
                    <button key={p} className="btn btn-sm" disabled={busy !== null} onClick={() => void sendReply(m.id, p)}>
                      {busy === "mail" ? "Sending…" : p}
                    </button>
                  ))}
                  <button className="btn btn-sm btn-ghost" disabled={busy !== null} onClick={() => void loadSuggestions(m.id, true)}>
                    Other replies
                  </button>
                </>
              )}
            </div>
          ) : null}
        </Card>
      ))}
      <span className="small muted">
        Mail keeps every notice even after the banner is gone. The action button opens the record that caused the message.
      </span>
    </div>
  );
}
