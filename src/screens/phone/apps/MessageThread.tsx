import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { typingKeyFor, useGame, useGameState } from "../../../state/GameContext";
import { Avatar, Banner, Empty } from "../../../components/Bits";
import { clock } from "../../../lib/format";
import { LineIcon } from "../../../components/Icons";
import { threadEntries } from "./shared";

export function MessageThread() {
  const { npcId } = useParams();
  const state = useGameState();
  const { sendMessage, busy, error, refresh, typingNpcs, hiddenMessageIds } = useGame();
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const rel = state.relationships.find((r) => r.npc_id === npcId);
  const thread = useMemo(
    () => threadEntries(state.messages, state.actionReceipts ?? [], npcId, "phone", hiddenMessageIds),
    [state.messages, state.actionReceipts, npcId, hiddenMessageIds],
  );

  // When the player also talks to this person face to face, mark each phone
  // bubble so the two chats stay easy to tell apart.
  const showChannel =
    (state.messages ?? []).some((m) => m.npc_id === npcId && (m.channel ?? "phone") === "phone") &&
    (state.messages ?? []).some((m) => m.npc_id === npcId && (m.channel ?? "phone") === "face_to_face");
  const pending = (state.pendingReplies ?? []).find(
    (p) => p.npc_id === npcId && (p.channel ?? "phone") === "phone",
  );
  const typing = Boolean(typingNpcs[typingKeyFor(npcId ?? "", "phone")]);
  const lastMessage = [...thread].reverse().find((entry) => entry.kind === "message");
  const waitingOnNpc = Boolean(pending)
    || typing
    || Boolean(lastMessage && lastMessage.kind === "message" && lastMessage.m.sender === "player");

  // An unanswered message is retried on the server. Poll while the player waits
  // so the reply appears on its own when the line comes back.
  useEffect(() => {
    if (!waitingOnNpc) return;
    const id = setInterval(() => void refresh(), 12_000);
    return () => clearInterval(id);
  }, [waitingOnNpc, refresh]);

  const scrollDown = (smooth = false) => {
    requestAnimationFrame(() => {
      const el = listRef.current;
      if (!el) return;
      if (smooth) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      else el.scrollTop = el.scrollHeight;
      setShowScrollDown(false);
    });
  };
  const onListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    setShowScrollDown(el.scrollHeight - el.scrollTop - el.clientHeight > 80);
  };

  // Show the last message when the thread opens, not the first.
  useEffect(() => {
    scrollDown();
  }, [thread.length, npcId]);

  if (!rel) return <Empty>Contact not found.</Empty>;

  const send = async () => {
    const text = draft.trim();
    if (!text || busy !== null) return;
    setDraft("");
    await sendMessage(rel.npc_id, text);
    scrollDown();
  };

  return (
    <div className="col thread wa-thread" style={{ gap: 0 }}>
      <div className="wa-header">
        <Avatar name={rel.name} />
        <div className="wa-header-info grow col">
          <span className="wa-name">{rel.name}</span>
          <span className="wa-status">
            {rel.phone ? `${rel.phone.slice(0, 4)} ${rel.phone.slice(4)}` : rel.role}
          </span>
        </div>
        <div className="wa-header-actions">
          <span className="wa-icon" aria-hidden><LineIcon name="phone" size={18} /></span>
          <span className="wa-icon" aria-hidden><LineIcon name="dots" size={18} /></span>
        </div>
      </div>
      <div className="wa-subbar">
        <span className="mono">Trust {rel.trust} · Respect {rel.respect}</span>
        <span className="pill" style={{ marginLeft: "auto" }}>{rel.trust > 50 ? "warm" : "guarded"}</span>
      </div>

      <div className="chat-wrap">
      <div className="wa-messages chat" ref={listRef} onScroll={onListScroll}>
        {thread.length === 0 ? <Empty>No messages yet. Say something useful.</Empty> : null}
        {thread.map((entry) => {
          if (entry.kind === "receipt") {
            return (
              <div key={`receipt-${entry.r.id}`} className="receipt-line" role="note">
                {entry.r.receipt}
              </div>
            );
          }
          const m = entry.m;
          return (
            <div key={m.id} className={`bubble ${m.sender === "player" ? "player" : "npc"} wa-bubble`}>
              {showChannel ? <span className="channel-tag">Phone</span> : null}
              {m.body}
              <span className="wa-time">
                {clock(m.created_at)}
                {m.sender === "player" ? (() => {
                  const msgTime = Date.parse(m.created_at);
                  const seen = state.messages.some(
                    (x) => x.sender === "npc" && x.npc_id === npcId && Date.parse(x.created_at) > msgTime,
                  );
                  if (seen) return <span className="wa-ticks blue">✓✓</span>;
                  if (!rel.online) return <span className="wa-ticks grey">✓</span>;
                  return <span className="wa-ticks grey">✓✓</span>;
                })() : null}
              </span>
            </div>
          );
        })}
        {pending || typing ? (
          <div className="wa-waiting" role="status">
            {typing ? (
              <span className="wa-typing" aria-hidden>
                <span className="wa-typing-dot" />
                <span className="wa-typing-dot" />
                <span className="wa-typing-dot" />
              </span>
            ) : null}
            <span>
              {typing
                ? "Typing…"
                : `Waiting for reply · ${rel.online_label ?? (rel.online ? "no answer yet" : "asleep")}`}
            </span>
          </div>
        ) : null}
      </div>
      {showScrollDown ? (
        <button
          type="button"
          className="scroll-down-btn"
          aria-label="Scroll to latest messages"
          onClick={() => scrollDown(true)}
        >
          <LineIcon name="chevronDown" size={18} />
        </button>
      ) : null}
      </div>

      {error ? <Banner tone="bad">{error}</Banner> : null}

      <form
        className="wa-composer composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <button
          className="wa-attach"
          aria-label="Attach"
          type="button"
          onMouseDown={(e) => e.preventDefault()}
        >
          <LineIcon name="paperclip" size={18} />
        </button>
        <input
          aria-label="Message"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message…"
          maxLength={500}
          enterKeyHint="send"
          autoComplete="off"
          autoCorrect="off"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <button
          className="wa-send"
          type="submit"
          disabled={busy !== null}
          aria-disabled={busy !== null || draft.trim().length === 0}
          aria-label="Send"
          onMouseDown={(e) => e.preventDefault()}
        >
          {busy === "message" ? "…" : (
            <LineIcon name={draft.trim().length === 0 ? "mic" : "send"} size={18} />
          )}
        </button>
      </form>
    </div>
  );
}
