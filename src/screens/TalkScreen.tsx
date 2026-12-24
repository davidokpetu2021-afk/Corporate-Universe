import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { typingKeyFor, useGame, useGameState } from "../state/GameContext";
import { Avatar, Banner, Card, Empty, Meter } from "../components/Bits";
import { parseMeta, SuggestionChips } from "./phone/apps/shared";

export default function TalkScreen() {
  const { npcId } = useParams();
  const state = useGameState();
  const { sendMessage, askForNumber, busy, error, config, typingNpcs, hiddenMessageIds } = useGame();
  const navigate = useNavigate();
  const [draft, setDraft] = useState("");
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [numberLine, setNumberLine] = useState<string | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const rel = state.relationships.find((r) => r.npc_id === npcId);
  const pending = (state.pendingReplies ?? []).find(
    (p) => p.npc_id === npcId && (p.channel ?? "phone") === "face_to_face",
  );
  const typing = Boolean(typingNpcs[typingKeyFor(npcId ?? "", "face_to_face")]);
  const thread = useMemo(
    () =>
      state.messages
        .filter((m) => m.npc_id === npcId && (m.channel ?? "phone") === "face_to_face" && !hiddenMessageIds.has(m.id))
        .sort((a, b) => {
          const t = Date.parse(a.created_at) - Date.parse(b.created_at);
          if (t !== 0) return t;
          // Keep the player's message above the reply when timestamps match.
          if (a.sender === b.sender) return 0;
          return a.sender === "player" ? -1 : 1;
        }),
    [state.messages, npcId, hiddenMessageIds],
  );

  // When the player also sends phone messages to this person, mark each
  // in-person bubble so the two chats stay easy to tell apart.
  const showChannel =
    thread.length > 0 &&
    state.messages.some((m) => m.npc_id === npcId && (m.channel ?? "phone") === "phone");

  const placeName = (id: string) => config?.locations.find((l) => l.id === id)?.name ?? id;

  const presets =
    npcId === "npc-hr-officer-chika"
      ? [
          "I would like to discuss my salary.",
          "I want to apply for annual leave.",
          "Can I get a day off next week?",
          "My workload feels too heavy right now.",
          "What is the status of my leave request?",
        ]
      : ["Hello. Do you have a moment?", "I wanted to ask you something.", "How is your day going?", "I will let you get back to work."];
  const scrollDown = () => requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end" }));

  useEffect(() => {
    if (!suggestOpen) return;
    const id = setTimeout(() => setSuggestOpen(false), 20000);
    return () => clearTimeout(id);
  }, [suggestOpen]);

  // Show the newest line when the talk screen opens or a reply lands.
  useEffect(() => {
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end" }));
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

  const send = async () => {
    const text = draft.trim();
    if (!text || busy || !together || rel.online === false) return;
    setDraft("");
    await sendMessage(rel.npc_id, text, "face_to_face");
    scrollDown();
  };

  const sendLine = async (text: string) => {
    if (busy || !together || rel.online === false) return;
    await sendMessage(rel.npc_id, text, "face_to_face");
    scrollDown();
  };

  return (
    <div className="page thread">
      <button className="back-link" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/people"))}>
        ← Back
      </button>
      <Card className="thread-head talk-head">
        <div className="row" style={{ gap: 10 }}>
          <Avatar name={rel.name} />
          <div className="grow col">
            <span style={{ fontWeight: 650 }}>{rel.name}</span>
            <span className="small muted">
              {rel.role}
              {rel.company_name ? ` · ${rel.company_name}` : ""} · In person at {myPlace}
            </span>
          </div>
          <span className={`pill ${rel.online ? (rel.busy ? "" : "good") : ""}`}>
            {rel.online ? (rel.busy ? "Busy" : "Online") : "Asleep"}
          </span>
        </div>
        <div className="row between" style={{ marginTop: 6 }}>
          <span className="small muted">
            Level {rel.rank} · {rel.can_talk ? "will speak with you" : "too senior to speak with you"}
          </span>
          <button
            className="btn btn-sm btn-ghost about-toggle"
            aria-expanded={aboutOpen}
            onClick={() => setAboutOpen((v) => !v)}
          >
            {aboutOpen ? "Hide about" : "About"}
          </button>
        </div>

        {aboutOpen ? (
          <div className="col about-panel" style={{ gap: 8 }}>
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
                <span className="mono">{rel.phone.slice(0, 4)} {rel.phone.slice(4)}</span>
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
              <span className="mono">{rel.account_number ?? "—"}</span>
            </div>
            <span className="small" style={{ color: "var(--muted-2)" }}>
              {config?.aiAvailable ? "Face-to-face · AI dialogue with memory" : "Short replies · AI line is busy"}
            </span>
          </div>
        ) : null}
      </Card>

      {numberLine ? <div className="banner">{numberLine}</div> : null}
      {!rel.can_talk ? (
        <Card className="flat">
          <p className="card-text">They outrank you by more than three levels. Build your standing first.</p>
        </Card>
      ) : null}

      <div className="chat">
        {thread.length === 0 ? <Empty>No conversation yet. Speak to them in person.</Empty> : null}
        {thread.map((m) => {
          const meta = m.sender === "npc" ? parseMeta(m.meta) : null;
          return (
            <div key={m.id} className={`bubble ${m.sender === "player" ? "player" : "npc"}`}>
              {showChannel ? <span className="channel-tag">In person</span> : null}
              {m.body}
              {meta?.proposedAction ? (
                <span className="small" style={{ display: "block", marginTop: 6, color: "var(--accent)" }}>
                  Suggested next step: {meta.proposedAction.label}
                </span>
              ) : null}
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
                : `Waiting for ${rel.name.split(" ")[0]} · ${rel.online_label ?? "no answer yet"}`}
            </span>
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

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

      {suggestOpen ? (
        <SuggestionChips
          key={thread.length}
          npcId={rel.npc_id}
          channel="face_to_face"
          presets={presets}
          disabled={busy !== null || !together}
          onPick={(line) => {
            setSuggestOpen(false);
            void sendLine(line);
          }}
        />
      ) : null}

      <div className="composer">
        <input
          aria-label="Message"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={() => setSuggestOpen(true)}
          placeholder={
            !together ? "You are not with them…" : rel.online === false ? "They are asleep…" : "Speak…"
          }
          maxLength={500}
          onKeyDown={(e) => {
            if (e.key === "Enter") void send();
          }}
        />
        <button
          className="btn btn-accent btn-sm"
          onClick={send}
          disabled={busy !== null || draft.trim().length === 0 || rel.online === false || !together}
        >
          {busy === "message" ? "…" : "Send"}
        </button>
      </div>
    </div>
  );
}
