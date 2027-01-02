import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { typingKeyFor, useGame, useGameState } from "../state/GameContext";
import { Avatar, Banner, Card, CopyButton, Empty, Meter } from "../components/Bits";
import type { NpcAction } from "../types";
import { api } from "../lib/api";
import { ActionPanel, relationshipText, ThreadArchive, threadEntries, type ActionSlot } from "./phone/apps/shared";

/** Number of message bubbles that sit below the visible part of the chat. */
function countBelowFold(el: HTMLElement): number {
  const bottom = el.getBoundingClientRect().bottom;
  let count = 0;
  el.querySelectorAll<HTMLElement>(".bubble, .receipt-line").forEach((node) => {
    if (node.getBoundingClientRect().top >= bottom - 4) count += 1;
  });
  return count;
}

export default function TalkScreen() {
  const { npcId } = useParams();
  const state = useGameState();
  const { sendMessage, executeAction, cancelAction, askForNumber, busy, error, config, typingNpcs, hiddenMessageIds, refresh } = useGame();
  const navigate = useNavigate();
  const [draft, setDraft] = useState("");
  const [numberLine, setNumberLine] = useState<string | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [belowCount, setBelowCount] = useState(0);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [toolError, setToolError] = useState<string | null>(null);
  const [runningAction, setRunningAction] = useState<{ label: string; minutes: number } | null>(null);

  const rel =
    state.relationships.find((r) => r.npc_id === npcId) ??
    state.locationPeople?.find((p) => p.npc_id === npcId);
  const pending = (state.pendingReplies ?? []).find(
    (p) => p.npc_id === npcId && (p.channel ?? "phone") === "face_to_face",
  );
  const typing = Boolean(typingNpcs[typingKeyFor(npcId ?? "", "face_to_face")]);
  const actions = (state.npcActions ?? []).filter(
    (a) => a.npc_id === npcId && (a.channel ?? "phone") === "face_to_face",
  );
  const runningInProgress = (state.inProgressActions ?? []).filter(
    (a) => a.npc_id === npcId && (a.channel ?? "phone") === "face_to_face",
  );
  const thread = useMemo(
    () => threadEntries(state.messages, state.actionReceipts ?? [], npcId, "face_to_face", hiddenMessageIds, state.save.now),
    [state.messages, state.actionReceipts, npcId, hiddenMessageIds, state.save.now],
  );

  // When the player also sends phone messages to this person, mark each
  // in-person bubble so the two chats stay easy to tell apart.
  const showChannel =
    (state.messages ?? []).some((m) => m.npc_id === npcId && (m.channel ?? "phone") === "phone") &&
    (state.messages ?? []).some((m) => m.npc_id === npcId && (m.channel ?? "phone") === "face_to_face");

  const placeName = (id: string) => config?.locations.find((l) => l.id === id)?.name ?? id;
  const scrollDown = (smooth = false) => {
    requestAnimationFrame(() => {
      const el = chatRef.current;
      if (!el) return;
      if (smooth) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      else el.scrollTop = el.scrollHeight;
      setShowScrollDown(false);
      setBelowCount(0);
    });
  };
  const onChatScroll = () => {
    const el = chatRef.current;
    if (!el) return;
    const far = el.scrollHeight - el.scrollTop - el.clientHeight > 80;
    setShowScrollDown(far);
    setBelowCount(far ? countBelowFold(el) : 0);
  };

  // Show the newest line when the talk screen opens or a reply lands.
  useEffect(() => {
    scrollDown();
  }, [thread.length, npcId]);

  if (!rel) return <Empty>Contact not found.</Empty>;

  const ask = async () => {
    const result = await askForNumber(rel.npc_id);
    if (result) setNumberLine(result.line);
  };

  // In-person talk needs both people in the same room at this moment.
  const together = rel.current_location === state.character.location_id;
  const theirPlace = placeName(rel.current_location);
  const myPlace = placeName(state.character.location_id);
  const genderText = rel.gender_label ?? (rel.gender === "female" ? "Woman" : "Man");

  const send = async () => {
    const text = draft.trim();
    if (!text || busy !== null || !together || rel.online === false) return;
    setDraft("");
    await sendMessage(rel.npc_id, text, "face_to_face");
    scrollDown();
  };

  const clearChat = async () => {
    if (busy !== null) return;
    if (!window.confirm("Clear this chat? The messages move to Older messages.")) return;
    setToolError(null);
    try {
      await api.clearChat(rel.npc_id, "face_to_face");
      setArchiveOpen(false);
      void refresh();
    } catch (e: unknown) {
      setToolError(e instanceof Error ? e.message : "Could not clear this chat.");
    }
  };

  const act = async (action: NpcAction, slot?: ActionSlot) => {
    if (busy !== null || !together) return;
    const minutes = slot?.minutes ?? Number(action.params?.duration_minutes ?? 0);
    setRunningAction({ label: action.label, minutes: minutes > 0 ? minutes : 1 });
    const result = await executeAction(action.id, slot);
    setRunningAction(null);
    if (!result) return;
    scrollDown();
    // If the action took the pair apart, the face-to-face talk is over.
    if (result.ok && result.together === false) {
      navigate(result.locationId ? `/world/${result.locationId}` : "/people");
    }
  };

  const cancel = async (action: NpcAction) => {
    if (busy !== null) return;
    await cancelAction(action.id);
    scrollDown();
  };

  return (
    <div className="page thread">
      <button className="back-link" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/people"))}>
        ← Back
      </button>
      <Card className="thread-head talk-head">
        <div className="row" style={{ gap: 10 }}>
          <Avatar name={rel.name} npcId={rel.npc_id} />
          <div className="grow col">
            <span style={{ fontWeight: 650 }}>{rel.name}</span>
            <span className="small muted">
              {genderText} · {rel.role}
              {rel.company_name ? ` · ${rel.company_name}` : ""} · In person at {myPlace}
            </span>
          </div>
          <span className={`pill ${rel.online ? (rel.busy ? "" : "good") : ""}`}>
            {rel.online ? (rel.busy ? "Busy" : "Online") : "Asleep"}
          </span>
        </div>
        <div className="row between wrap" style={{ marginTop: 6, gap: 4 }}>
          <span className="row" style={{ gap: 4 }}>
            <button
              className="btn btn-sm btn-ghost about-toggle"
              aria-expanded={archiveOpen}
              onClick={() => setArchiveOpen((v) => !v)}
            >
              {archiveOpen ? "Hide older" : "Older"}
            </button>
            <button className="btn btn-sm btn-ghost about-toggle" disabled={busy !== null} onClick={() => void clearChat()}>
              Clear
            </button>
            <button
              className="btn btn-sm btn-ghost about-toggle"
              aria-expanded={aboutOpen}
              onClick={() => setAboutOpen((v) => !v)}
            >
              {aboutOpen ? "Hide about" : "About"}
            </button>
          </span>
        </div>
        {aboutOpen ? (
          <div className="col about-panel" style={{ gap: 8 }}>
            <span className="small muted rel-text">{relationshipText(rel)}</span>
            <span className="small muted">
              {genderText} · Level {rel.rank} · {rel.can_talk ? "will speak with you" : "too senior to speak with you"}
            </span>
            <div className="row" style={{ gap: 8 }}>
              <Meter label="Trust" value={rel.trust} />
              <Meter label="Respect" value={rel.respect} />
            </div>
            <p className="small muted scope">{rel.knowledge_scope}</p>
            <span className="small muted">
              {rel.online_label ?? (rel.online ? "Online" : "Offline")}
              {rel.next_online && !rel.online ? ` · back ${new Date(rel.next_online).toISOString().slice(11, 16)}` : ""}
            </span>
            <div className="row between small">
              <span className="muted">Phone</span>
              {rel.phone ? (
                <span className="copy-value">
                  <span className="mono">{rel.phone.slice(0, 4)} {rel.phone.slice(4)}</span>
                  <CopyButton value={rel.phone} label="phone number" />
                </span>
              ) : rel.can_talk ? (
                <button className="btn btn-sm" disabled={busy !== null || !together} onClick={() => void ask()}>
                  Ask for their number
                </button>
              ) : (
                <span className="muted">private line</span>
              )}
            </div>
            <div className="row between small">
              <span className="muted">Account</span>
              {rel.account_number ? (
                <span className="copy-value">
                  <span className="mono">{rel.account_number}</span>
                  <CopyButton value={rel.account_number} label="account number" />
                </span>
              ) : (
                <span className="mono">—</span>
              )}
            </div>
            <span className="small" style={{ color: "var(--muted-2)" }}>
              {config?.aiAvailable ? "Face-to-face" : "Short replies"}
            </span>
          </div>
        ) : null}
      </Card>

      <ThreadArchive
        npcId={npcId}
        channel="face_to_face"
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        nowIso={state.save.now}
      />
      {numberLine ? <div className="banner">{numberLine}</div> : null}
      {!rel.can_talk ? (
        <Card className="flat">
          <p className="card-text">They outrank you by more than three levels. Build your standing first.</p>
        </Card>
      ) : null}

      <div className="chat-wrap">
      <div className="chat" ref={chatRef} onScroll={onChatScroll}>
        {thread.length === 0 ? <Empty>No conversation yet. Speak to them in person.</Empty> : null}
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
            <div key={m.id} className={`bubble ${m.sender === "player" ? "player" : "npc"}`}>
              {showChannel ? <span className="channel-tag">In person</span> : null}
              {m.body}
            </div>
          );
        })}
        {runningInProgress.length > 0 ? (
          <div className="wa-waiting" role="status">
            <span className="wa-typing" aria-hidden>
              <span className="wa-typing-dot" />
              <span className="wa-typing-dot" />
              <span className="wa-typing-dot" />
            </span>
            <span>
              {runningInProgress[0].label} in progress…
              {(() => {
                const left = Math.max(
                  0,
                  Math.round(
                    (Date.parse(runningInProgress[0].completes_at ?? state.save.now) -
                      Date.parse(state.save.now)) /
                      60000,
                  ),
                );
                return left > 0 ? ` ≈${left} min` : "";
              })()}
            </span>
          </div>
        ) : runningAction ? (
          <div className="wa-waiting" role="status">
            <span className="wa-typing" aria-hidden>
              <span className="wa-typing-dot" />
              <span className="wa-typing-dot" />
              <span className="wa-typing-dot" />
            </span>
            <span>
              {runningAction.label} in progress…
              {runningAction.minutes > 0 ? ` ≈${runningAction.minutes} min` : ""}
            </span>
          </div>
        ) : null}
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
                : `Waiting for ${rel.name.split(" ")[0]} · ${rel.online_label ?? "no answer yet"}`}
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
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>↓</span>
          {belowCount > 0 ? <span className="scroll-down-count">{belowCount}</span> : null}
        </button>
      ) : null}
      </div>

      {toolError ? <Banner tone="bad">{toolError}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}
      {!together ? (
        <Banner
          tone="bad"
          text={`${rel.name.split(" ")[0]} is at ${theirPlace} now. You are at ${myPlace}. Go to the same place to talk in person.`}
        >
          {rel.name.split(" ")[0]} is at {theirPlace} now. You are at {myPlace}. Go to the same place to talk in
          person. <Link to="/world">Open World</Link>
        </Banner>
      ) : rel.online === false ? (
        <div className="banner">
          {rel.name.split(" ")[0]} has gone to bed. You can still send a phone message; the reply comes after they wake.
        </div>
      ) : null}

      <ActionPanel
        actions={together ? actions : []}
        inProgress={together ? runningInProgress : []}
        disabled={busy !== null || !together}
        now={state.save.now}
                onAct={(action, slot) => void act(action, slot)}
        onCancel={(action) => void cancel(action)}
        onStop={(action) => void cancel(action)}
      />

      <form className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          aria-label="Message"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            !together ? "You are not with them…" : rel.online === false ? "They are asleep…" : "Speak…"
          }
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
          className="btn btn-accent btn-sm"
          type="submit"
          disabled={busy !== null}
          aria-disabled={busy !== null || draft.trim().length === 0 || rel.online === false || !together}
          onMouseDown={(e) => e.preventDefault()}
        >
          {busy === "message" ? "…" : "Send"}
        </button>
      </form>
    </div>
  );
}
