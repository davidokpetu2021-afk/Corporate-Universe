import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGame, useGameState } from "../../state/GameContext";
import { Avatar, Banner, Card, Empty } from "../../components/Bits";
import { LineIcon } from "../../components/Icons";
import { api } from "../../lib/api";
import { clock, isMailNotification, shortDate } from "../../lib/format";

const PAGE_SIZE = 8;
const REPLY_APPS = new Set(["mail", "linkedwork", "business"]);

/** Corporate mail. It is the official record for notices, bills, board papers,
 *  licences, statements and HR letters. Rows stay compact until opened. */
export function MailApp() {
  const state = useGameState();
  const { replyMail, markRead, busy } = useGame();
  const navigate = useNavigate();
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Record<string, string[]>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const mail = useMemo(
    () =>
      state.notifications
        .filter(isMailNotification)
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
    [state.notifications],
  );
  const shown = unreadOnly ? mail.filter((m) => !m.read || m.id === openId) : mail;
  const visible = shown.slice(0, limit);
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

  const toggleOpen = (id: string, read: boolean) => {
    const next = openId === id ? null : id;
    setOpenId(next);
    if (next) {
      if (!read) void markRead(id);
      const item = mail.find((m) => m.id === id);
      if (item && REPLY_APPS.has(item.app)) void loadSuggestions(next);
    }
  };

  const openSource = (action: string | null | undefined, id: string) => {
    if (!action) return;
    void markRead(id);
    navigate(action);
  };
  const senderNpcId = (sender?: string | null) => {
    const name = String(sender ?? "").trim();
    if (!name) return undefined;
    return state.relationships.find((r) => r.name === name)?.npc_id;
  };

  return (
    <div className="col" style={{ gap: 8 }}>
      {notice ? <Banner tone="good">{notice}</Banner> : null}
      <div className="row between mail-toolbar">
        <span className="section-label">Inbox · {unread} unread</span>
        <button
          className="btn btn-sm btn-ghost"
          onClick={() => {
            setUnreadOnly((v) => !v);
            setLimit(PAGE_SIZE);
            setOpenId(null);
          }}
        >
          {unreadOnly ? "All mail" : "Unread"}
        </button>
      </div>
      {shown.length === 0 ? <Empty>No mail here yet.</Empty> : null}
      {visible.map((m) => {
        const open = openId === m.id;
        const senderId = senderNpcId(m.sender);
        return (
          <Card key={m.id} className={`mail-item ${m.read ? "" : "unread"} ${open ? "open" : ""}`.trim()}>
            <button
              type="button"
              className="mail-head"
              aria-expanded={open}
              onClick={() => toggleOpen(m.id, Boolean(m.read))}
            >
              {senderId ? <Avatar name={String(m.sender)} npcId={senderId} size="sm" /> : null}
              <span className={`notif-dot ${m.read ? "read" : ""}`} aria-hidden />
              <span className="grow col" style={{ gap: 2 }}>
                <span className="mail-meta row between" style={{ gap: 6 }}>
                  <span className="truncate">{m.sender || "CUNIVERSE"}</span>
                  <span style={{ whiteSpace: "nowrap" }}>
                    {shortDate(m.created_at)} {clock(m.created_at)}
                  </span>
                </span>
                <span className="mail-subject">
                  <span className="sr-only">{m.read ? "" : "Unread. "}</span>
                  {m.title}
                </span>
                {!open ? <span className="mail-preview">{m.body}</span> : null}
              </span>
              <span className="row" style={{ gap: 4, marginTop: 7, flex: "none" }}>
                {m.priority === "high" ? (
                  <span className="mail-flag" title="Important" aria-label="Important">
                    !
                  </span>
                ) : null}
                <span className="collapse-arrow" aria-hidden style={open ? { transform: "rotate(180deg)" } : undefined}>
                  <LineIcon name="chevronDown" size={16} />
                </span>
              </span>
            </button>

            {open ? (
              <div className="col" style={{ gap: 8 }}>
                <p className="card-text" style={{ color: "var(--text)" }}>{m.body}</p>
                {m.attachment ? (
                  <div className="row between small mail-attach">
                    <span className="muted">Attachment · {m.attachment.label}</span>
                    <span className="pill">{m.attachment.kind}</span>
                  </div>
                ) : null}
                <div className="row wrap" style={{ gap: 6 }}>
                  {m.action ? (
                    <button className="btn btn-sm btn-accent" onClick={() => openSource(m.action, m.id)}>
                      Open source
                    </button>
                  ) : null}
                  {REPLY_APPS.has(m.app) ? (
                    <button
                      className="btn btn-sm btn-ghost"
                      onClick={() => {
                        setOpenId(null);
                      }}
                    >
                      Close
                    </button>
                  ) : null}
                </div>
                {REPLY_APPS.has(m.app) ? (
                  <div className="col" style={{ gap: 6 }}>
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
              </div>
            ) : null}
          </Card>
        );
      })}
      {shown.length > visible.length ? (
        <button className="btn btn-sm btn-block" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
          Show earlier mail ({shown.length - visible.length} more)
        </button>
      ) : null}
      <span className="small muted">
        Mail keeps every official notice after the banner is gone. Open a row to read it, or tap Open source to jump to the record.
      </span>
    </div>
  );
}
