import { useState } from "react";
import { Link } from "react-router-dom";
import { typingKeyFor, useGame, useGameState } from "../../../state/GameContext";
import { Avatar } from "../../../components/Bits";
import { relativeTime } from "../../../lib/format";

/** One-line preview that fits the chat card. */
function preview(body: string, max = 48): string {
  const text = body.replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function MessagesApp() {
  const state = useGameState();
  const { typingNpcs, hiddenMessageIds } = useGame();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const threads = state.relationships
    .filter((rel) => rel.is_contact)
    .map((rel) => {
      // Phone chats show phone messages only. In-person talk stays off the phone.
      // A reply that is still typing stays hidden here until it lands.
      const thread = state.messages.filter(
        (m) =>
          m.npc_id === rel.npc_id &&
          (m.channel ?? "phone") === "phone" &&
          !hiddenMessageIds.has(m.id),
      );
      const last = thread[thread.length - 1];
      const pending = (state.pendingReplies ?? []).some(
        (p) => p.npc_id === rel.npc_id && (p.channel ?? "phone") === "phone",
      );
      const typing = Boolean(typingNpcs[typingKeyFor(rel.npc_id, "phone")]);
      return { rel, last, pending, typing };
    })
    .sort((a, b) => {
      const aTime = a.last ? Date.parse(a.last.created_at) : 0;
      const bTime = b.last ? Date.parse(b.last.created_at) : 0;
      if (aTime !== bTime) return bTime - aTime;
      return a.rel.name.localeCompare(b.rel.name);
    })
    .filter((t) =>
      !needle ||
      t.rel.name.toLowerCase().includes(needle) ||
      (t.last?.body ?? "").toLowerCase().includes(needle),
    );

  return (
    <div className="col" style={{ gap: 6 }}>
      <input
        className="vivo-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search messages"
        aria-label="Search messages"
      />
      <span className="section-label">Chats</span>
      {threads.map(({ rel, last, pending, typing }) => (
        <Link key={rel.npc_id} to={`/phone/messages/${rel.npc_id}`} className="card wa-chat-card">
          <div className="row" style={{ gap: 10 }}>
            <Avatar name={rel.name} npcId={rel.npc_id} />
            <div className="grow col" style={{ gap: 2 }}>
              <div className="row between">
                <span style={{ fontWeight: 650, fontSize: 13.5 }}>{rel.name}</span>
                {last ? <span className="small muted">{relativeTime(last.created_at, state.save.now)}</span> : null}
              </div>
              <span className="wa-chat-preview">
                {typing
                  ? "Typing…"
                  : pending
                    ? "Waiting for reply…"
                    : preview(
                        last
                          ? last.sender === "player"
                            ? `You: ${last.body}`
                            : last.body
                          : rel.role,
                      )}
              </span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
