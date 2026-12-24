import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { typingKeyFor, useGame, useGameState } from "../../../state/GameContext";
import { Avatar, Banner, Empty } from "../../../components/Bits";
import { clock } from "../../../lib/format";
import { LineIcon } from "../../../components/Icons";
import { parseMeta, SuggestionChips } from "./shared";

export function MessageThread() {
  const { npcId } = useParams();
  const state = useGameState();
  const { sendMessage, busy, error, refresh, typingNpcs, hiddenMessageIds } = useGame();
  const [draft, setDraft] = useState("");
  const [suggestOpen, setSuggestOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const rel = state.relationships.find((r) => r.npc_id === npcId);
  const presets = [
    "Hello, how are you?",
    "Can I ask you something?",
    "Do you work here?",
    "Are you from around here?",
    "Excuse me, please.",
    "Goodbye.",
  ];
  const thread = useMemo(
    () => state.messages
      .filter((m) => m.npc_id === npcId && (m.channel ?? "phone") === "phone" && !hiddenMessageIds.has(m.id))
      .sort((a, b) => {
        const t = Date.parse(a.created_at) - Date.parse(b.created_at);
        if (t !== 0) return t;
        if (a.sender === b.sender) return 0;
        return a.sender === "player" ? -1 : 1;
      }),
    [state.messages, npcId, hiddenMessageIds],
  );

  // When the player also talks to this person face to face, mark each phone
  // bubble so the two chats stay easy to tell apart.
  const showChannel =
    thread.length > 0 &&
    state.messages.some((m) => m.npc_id === npcId && (m.channel ?? "phone") === "face_to_face");
  const pending = (state.pendingReplies ?? []).find(
    (p) => p.npc_id === npcId && (p.channel ?? "phone") === "phone",
  );
  const typing = Boolean(typingNpcs[typingKeyFor(npcId ?? "", "phone")]);
  const waitingOnNpc = Boolean(pending)
    || typing
    || Boolean(thread.length > 0 && thread[thread.length - 1].sender === "player");

  // An unanswered message is retried on the server. Poll while the player waits
  // so the reply appears on its own when the line comes back.
  useEffect(() => {
    if (!waitingOnNpc) return;
    const id = setInterval(() => void refresh(), 12_000);
    return () => clearInterval(id);
  }, [waitingOnNpc, refresh]);

  // Scroll only the phone body. scrollIntoView would also scroll the fixed
  // phone stage and shift the frame sideways.
  const scrollDown = () =>
    requestAnimationFrame(() => {
      const end = endRef.current;
      const body = end?.closest<HTMLElement>(".phone-body");
      if (end && body) body.scrollTop = body.scrollHeight;
    });

  // Show the last message when the thread opens, not the first.
  useEffect(() => {
    scrollDown();
  }, [thread.length, npcId]);

  if (!rel) return <Empty>Contact not found.</Empty>;

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    setSuggestOpen(false);
    await sendMessage(rel.npc_id, text);
    scrollDown();
  };

  const sendLine = async (text: string) => {
    if (busy) return;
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

      <div className="wa-messages chat">
        {thread.length === 0 ? <Empty>No messages yet. Say something useful.</Empty> : null}
        {thread.map((m) => {
          const meta = m.sender === "npc" ? parseMeta(m.meta) : null;
          return (
            <div key={m.id} className={`bubble ${m.sender === "player" ? "player" : "npc"} wa-bubble`}>
              {showChannel ? <span className="channel-tag">Phone</span> : null}
              {m.body}
              {meta?.proposedAction ? (
                <span className="small" style={{ display: "block", marginTop: 6, color: "var(--accent)" }}>
                  Suggested next step: {meta.proposedAction.label}
                </span>
              ) : null}
              <span className="wa-time">
                {clock(m.created_at)}
                {m.sender === "player" ? (() => {
                  const msgTime = Date.parse(m.created_at);
                  const seen = thread.some(
                    (x) => x.sender === "npc" && Date.parse(x.created_at) > msgTime,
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
        <div ref={endRef} />
      </div>

      {error ? <Banner tone="bad">{error}</Banner> : null}

      {suggestOpen ? (
        <SuggestionChips
          key={thread.length}
          npcId={rel.npc_id}
          channel="phone"
          presets={presets}
          disabled={busy !== null}
          onPick={(line) => {
            setSuggestOpen(false);
            void sendLine(line);
          }}
        />
      ) : null}

      <div className="wa-composer composer">
        <button className="wa-attach" aria-label="Attach" type="button">
          <LineIcon name="paperclip" size={18} />
        </button>
        <input
          aria-label="Message"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={() => setSuggestOpen(true)}
          placeholder="Message…"
          maxLength={500}
          onKeyDown={(e) => {
            if (e.key === "Enter") void send();
          }}
        />
        <button
          className="wa-send"
          onClick={send}
          disabled={busy !== null || draft.trim().length === 0}
          aria-label="Send"
        >
          {busy === "message" ? "…" : (
            <LineIcon name={draft.trim().length === 0 ? "mic" : "send"} size={18} />
          )}
        </button>
      </div>
    </div>
  );
}
