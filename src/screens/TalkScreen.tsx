import { useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Avatar, Card, Empty, Meter } from "../components/Bits";
import { parseMeta, SuggestionChips } from "../screens/phone/apps";

export default function TalkScreen() {
  const { npcId } = useParams();
  const state = useGameState();
  const { sendMessage, askForNumber, busy, error, config } = useGame();
  const navigate = useNavigate();
  const [draft, setDraft] = useState("");
  const [numberLine, setNumberLine] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const rel = state.relationships.find((r) => r.npc_id === npcId);
  const thread = useMemo(
    () =>
      state.messages
        .filter((m) => m.npc_id === npcId && (m.channel ?? "phone") === "face_to_face")
        .sort((a, b) => {
          const t = Date.parse(a.created_at) - Date.parse(b.created_at);
          if (t !== 0) return t;
          // Keep the player's message above the reply when timestamps match.
          if (a.sender === b.sender) return 0;
          return a.sender === "player" ? -1 : 1;
        }),
    [state.messages, npcId],
  );

  if (!rel) return <Empty>Contact not found.</Empty>;

  const ask = async () => {
    const result = await askForNumber(rel.npc_id);
    if (result) setNumberLine(result.line);
  };

  const presets = ["Hello. Do you have a moment?", "I wanted to ask you something.", "How is your day going?", "I will let you get back to work."];
  const scrollDown = () => requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end" }));

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    await sendMessage(rel.npc_id, text, "face_to_face");
    scrollDown();
  };

  const sendLine = async (text: string) => {
    if (busy) return;
    await sendMessage(rel.npc_id, text, "face_to_face");
    scrollDown();
  };

  return (
    <div className="page thread">
      <button className="back-link" onClick={() => navigate("/people")}>
        ← People
      </button>
      <Card className="thread-head">
        <div className="row" style={{ gap: 10 }}>
          <Avatar name={rel.name} />
          <div className="grow col">
            <span style={{ fontWeight: 650 }}>{rel.name}</span>
            <span className="small muted">
              {rel.role}
              {rel.company_name ? ` · ${rel.company_name}` : ""}
            </span>
          </div>
          <span className="pill">{rel.trust > 50 ? "warm" : "guarded"}</span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Meter label="Trust" value={rel.trust} />
          <Meter label="Respect" value={rel.respect} />
        </div>
        <p className="small muted scope">{rel.knowledge_scope}</p>
        <span className="small" style={{ color: "var(--muted-2)" }}>
          {config?.aiAvailable ? "Face-to-face · AI dialogue with memory" : "AI unavailable · chat stays quiet"}
        </span>
        <div className="row between small" style={{ marginTop: 6 }}>
          <span className="muted">Phone</span>
          {rel.phone ? (
            <span className="mono">{rel.phone.slice(0, 4)} {rel.phone.slice(4)}</span>
          ) : rel.can_talk ? (
            <button className="btn btn-sm" disabled={busy !== null} onClick={() => void ask()}>
              Ask for their number
            </button>
          ) : (
            <span className="muted">private line</span>
          )}
        </div>
        <span className="small muted">Level {rel.rank} · {rel.can_talk ? "will speak with you" : "too senior to speak with you"}</span>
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
              {m.body}
              {meta?.proposedAction ? (
                <span className="small" style={{ display: "block", marginTop: 6, color: "var(--accent)" }}>
                  Suggested next step: {meta.proposedAction.label}
                </span>
              ) : null}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {error ? <div className="banner bad">{error}</div> : null}

      <SuggestionChips
        npcId={rel.npc_id}
        channel="face_to_face"
        presets={presets}
        disabled={busy !== null}
        onPick={(line) => void sendLine(line)}
      />

      <div className="composer">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Speak…"
          maxLength={500}
          onKeyDown={(e) => {
            if (e.key === "Enter") void send();
          }}
        />
        <button className="btn btn-accent btn-sm" onClick={send} disabled={busy !== null || draft.trim().length === 0}>
          {busy === "message" ? "…" : "Send"}
        </button>
      </div>
      <p className="small muted">
        Face-to-face conversation is separate from phone messages. AI remembers both.
      </p>
    </div>
  );
}
