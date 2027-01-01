import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { typingKeyFor, useGame, useGameState } from "../../../state/GameContext";
import { Avatar, Banner, CopyButton, Empty } from "../../../components/Bits";
import { clock } from "../../../lib/format";
import { api } from "../../../lib/api";
import { LineIcon } from "../../../components/Icons";
import type { NpcAction } from "../../../types";
import { ActionPanel, relationshipText, ThreadArchive, threadEntries, type ActionSlot } from "./shared";

/** Number of message bubbles that sit below the visible part of the list. */
function countBelowFold(el: HTMLElement): number {
  const bottom = el.getBoundingClientRect().bottom;
  let count = 0;
  el.querySelectorAll<HTMLElement>(".bubble, .receipt-line").forEach((node) => {
    if (node.getBoundingClientRect().top >= bottom - 4) count += 1;
  });
  return count;
}

export function MessageThread() {
  const { npcId } = useParams();
  const state = useGameState();
  const { sendMessage, executeAction, cancelAction, busy, error, refresh, typingNpcs, hiddenMessageIds } = useGame();
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [belowCount, setBelowCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [toolError, setToolError] = useState<string | null>(null);

  const rel = state.relationships.find((r) => r.npc_id === npcId);
  const thread = useMemo(
    () => threadEntries(state.messages, state.actionReceipts ?? [], npcId, "phone", hiddenMessageIds, state.save.now),
    [state.messages, state.actionReceipts, npcId, hiddenMessageIds, state.save.now],
  );

  // When the player also talks to this person face to face, mark each phone
  // bubble so the two chats stay easy to tell apart.
  const showChannel =
    (state.messages ?? []).some((m) => m.npc_id === npcId && (m.channel ?? "phone") === "phone") &&
    (state.messages ?? []).some((m) => m.npc_id === npcId && (m.channel ?? "phone") === "face_to_face");
  const pending = (state.pendingReplies ?? []).find(
    (p) => p.npc_id === npcId && (p.channel ?? "phone") === "phone",
  );
  const actions = (state.npcActions ?? []).filter(
    (a) => a.npc_id === npcId && (a.channel ?? "phone") === "phone",
  );
  const inProgress = (state.inProgressActions ?? []).filter(
    (a) => a.npc_id === npcId && (a.channel ?? "phone") === "phone",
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
      setBelowCount(0);
    });
  };
  const onListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const far = el.scrollHeight - el.scrollTop - el.clientHeight > 80;
    setShowScrollDown(far);
    setBelowCount(far ? countBelowFold(el) : 0);
  };
  const clearChat = async () => {
    if (!rel || busy !== null) return;
    if (!window.confirm("Clear this chat? The messages move to Older messages.")) return;
    setToolError(null);
    try {
      await api.clearChat(rel.npc_id, "phone");
      setMenuOpen(false);
      setArchiveOpen(false);
      void refresh();
    } catch (e: unknown) {
      setToolError(e instanceof Error ? e.message : "Could not clear this chat.");
    }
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

  const act = async (action: NpcAction, slot?: ActionSlot) => {
    if (busy !== null) return;
    await executeAction(action.id, slot);
    scrollDown();
  };

  const cancel = async (action: NpcAction) => {
    if (busy !== null) return;
    await cancelAction(action.id);
    scrollDown();
  };

  return (
    <div className="col thread wa-thread" style={{ gap: 0 }}>
      <div className="wa-header">
        <Avatar name={rel.name} npcId={rel.npc_id} />
        <div className="wa-header-info grow col">
          <span className="wa-name">{rel.name}</span>
          <span className="wa-status">
            <span className="wa-status-text">
              {rel.phone ? `${rel.phone.slice(0, 4)} ${rel.phone.slice(4)}` : rel.role}
            </span>
            {rel.phone ? <CopyButton value={rel.phone} label="phone number" /> : null}
          </span>
        </div>
        <div className="wa-header-actions">
          <span className="wa-icon" aria-hidden><LineIcon name="phone" size={18} /></span>
          <button
            type="button"
            className="wa-icon wa-menu-btn"
            aria-label="Chat options"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <LineIcon name="dots" size={18} />
          </button>
        </div>
      </div>
      <div className="wa-subbar">
        <span className="mono">Trust {rel.trust} · Respect {rel.respect}</span>
        <span className="wa-rel-text">{relationshipText(rel)}</span>
      </div>
      {menuOpen ? (
        <div className="wa-thread-menu row">
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => {
              setArchiveOpen(true);
              setMenuOpen(false);
            }}
          >
            Older messages
          </button>
          <button type="button" className="btn btn-sm btn-ghost" disabled={busy !== null} onClick={() => void clearChat()}>
            Clear chat
          </button>
          <a
            className="btn btn-sm btn-ghost"
            href={`/api/portrait/${encodeURIComponent(rel.npc_id)}.svg`}
            download={`${rel.name}-portrait.svg`.replace(/\s+/g, "-")}
          >
            Save portrait
          </a>
        </div>
      ) : null}
      <ThreadArchive
        npcId={npcId}
        channel="phone"
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        nowIso={state.save.now}
      />

      <div className="chat-wrap">
      <div className="wa-messages chat" ref={listRef} onScroll={onListScroll}>
        {thread.length === 0 ? <Empty>No messages yet. Say something useful.</Empty> : null}
        {thread.map((entry) => {
          if (entry.kind === "day") {
            return (
              <div key={`day-${entry.at}`} className="wa-day" role="separator">
                {entry.label}
              </div>
            );
          }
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
          aria-label={belowCount > 0 ? `Scroll to latest messages, ${belowCount} below` : "Scroll to latest messages"}
          onClick={() => scrollDown(true)}
        >
          <LineIcon name="chevronDown" size={18} />
          {belowCount > 0 ? <span className="scroll-down-count">{belowCount}</span> : null}
        </button>
      ) : null}
      </div>

      {toolError ? <Banner tone="bad">{toolError}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <ActionPanel
        actions={actions}
        inProgress={inProgress}
        disabled={busy !== null}
        now={state.save.now}
        onAct={(action, slot) => void act(action, slot)}
        onCancel={(action) => void cancel(action)}
        onStop={(action) => void cancel(action)}
      />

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
