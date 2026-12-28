import { Fragment, useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { chatDayLabel, clock, dayKey } from "../../../lib/format";
import type { ActionReceipt, Message, MessageMeta, NpcAction } from "../../../types";

export type ThreadEntry =
  | { kind: "message"; at: string; m: Message }
  | { kind: "receipt"; at: string; r: ActionReceipt }
  | { kind: "day"; at: string; label: string };

/** Chat bubbles and action receipts for one thread, in time order.
 *  With a game clock, a dated bar starts each new day, as in WhatsApp. */
export function threadEntries(
  messages: Message[],
  receipts: ActionReceipt[],
  npcId: string | undefined,
  channel: "phone" | "face_to_face",
  hiddenMessageIds: Set<string>,
  nowIso?: string,
): ThreadEntry[] {
  const msgs: ThreadEntry[] = messages
    .filter((m) => m.npc_id === npcId && (m.channel ?? "phone") === channel && !hiddenMessageIds.has(m.id))
    .map((m) => ({ kind: "message", at: m.created_at, m }));
  const rows: ThreadEntry[] = receipts
    .filter((r) => r.npc_id === npcId && (r.channel ?? "phone") === channel)
    .map((r) => ({ kind: "receipt", at: r.created_at, r }));
  const sorted = [...msgs, ...rows].sort((a, b) => {
    const t = Date.parse(a.at) - Date.parse(b.at);
    if (t !== 0) return t;
    // A logged receipt line comes before the NPC comment at the same moment.
    if (a.kind !== b.kind) return a.kind === "receipt" ? -1 : 1;
    if (a.kind === "message" && b.kind === "message" && a.m.sender !== b.m.sender) {
      return a.m.sender === "player" ? -1 : 1;
    }
    return 0;
  });
  if (!nowIso) return sorted;
  const out: ThreadEntry[] = [];
  let lastDay = "";
  for (const entry of sorted) {
    const day = dayKey(entry.at);
    if (day !== lastDay) {
      out.push({ kind: "day", at: entry.at, label: chatDayLabel(entry.at, nowIso) });
      lastDay = day;
    }
    out.push(entry);
  }
  return out;
}

export function parseMeta(raw: string | null): MessageMeta | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MessageMeta;
  } catch {
    return null;
  }
}

export interface ActionSlot {
  startAt: string;
  minutes: number;
}

function addDaysIso(dayIso: string, days: number, hm: string): string {
  const base = Date.parse(`${dayIso}T00:00:00.000Z`);
  const day = new Date(base + days * 86400000).toISOString().slice(0, 10);
  return `${day}T${hm}:00.000Z`;
}

/** Time choices for a booking or meeting, in the same game-time format the Calendar shows. */
export function slotOptions(nowIso: string | undefined, current?: string | null): { value: string; label: string }[] {
  const baseMs = nowIso && Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now();
  const base = new Date(baseMs).toISOString();
  const day = base.slice(0, 10);
  const out: { value: string; label: string }[] = [];
  const add = (value: string, label: string) => {
    if (value <= base || out.some((o) => o.value === value)) return;
    out.push({ value, label });
  };
  if (current && Number.isFinite(Date.parse(current))) {
    const iso = new Date(Date.parse(current)).toISOString();
    add(iso, `Suggested · ${iso.slice(0, 10)} ${iso.slice(11, 16)}`);
  }
  add(new Date(baseMs + 3600000).toISOString(), "In 1 hour");
  add(addDaysIso(day, 1, "10:00"), "Tomorrow · 10:00");
  add(addDaysIso(day, 1, "15:00"), "Tomorrow · 15:00");
  add(addDaysIso(day, 2, "10:00"), "In 2 days · 10:00");
  add(addDaysIso(day, 2, "15:00"), "In 2 days · 15:00");
  add(addDaysIso(day, 5, "10:00"), "In 5 days · 10:00");
  return out;
}

function defaultSlotStart(action: NpcAction, nowIso: string | undefined): string {
  const p = action.params ?? {};
  const baseMs = nowIso && Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now();
  const base = new Date(baseMs).toISOString();
  if (p.record_start_at) {
    const parsed = Date.parse(String(p.record_start_at));
    if (Number.isFinite(parsed)) {
      const iso = new Date(parsed).toISOString();
      if (iso > base) return iso;
    }
  }
  return new Date(baseMs + 3600000).toISOString();
}

/**
 * Contextual action buttons offered by the NPC. One tap is approval: the
 * server executes the agreed action at once and records a receipt.
 */
export function ActionPanel({
  actions,
  inProgress = [],
  disabled,
  now,
  onAct,
  onCancel,
  onStop,
}: {
  actions: NpcAction[];
  inProgress?: NpcAction[];
  disabled: boolean;
  now?: string;
  onAct: (action: NpcAction, slot?: ActionSlot) => void;
  onCancel?: (action: NpcAction) => void;
  onStop?: (action: NpcAction) => void;
}) {
  // One live suggestion per thread, and at most one running action.
  const [approval, setApproval] = useState<NpcAction | null>(null);
  const [slotStart, setSlotStart] = useState("");
  const [slotMinutes, setSlotMinutes] = useState(60);
  const running = inProgress[0];
  const action = actions[0];
  if (!running && !action) return null;
  const cancelStyle = {
    position: "absolute" as const,
    top: 2,
    right: 2,
    zIndex: 2,
    background: "transparent",
    border: "none",
    cursor: "pointer",
    fontSize: 12,
    lineHeight: 1,
    padding: 2,
  };
  const left = running?.completes_at && now
    ? Math.max(0, Math.round((Date.parse(running.completes_at) - Date.parse(now)) / 60_000))
    : 0;
  return (
    <div className="action-panel">
      {running ? (
        <div key={`running-${running.id}`} className="action-btn-wrap" style={{ position: "relative" }}>
          {onStop ? (
            <button
              type="button"
              className="action-cancel"
              aria-label="Stop this action"
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation();
                onStop(running);
              }}
              style={cancelStyle}
            >
              ×
            </button>
          ) : null}
          <div className="action-btn action-running" role="status">
            <span className="action-label">{running.label}</span>
            <span className="action-meta">In progress{left > 0 ? ` · ≈${left} min left` : ""}</span>
          </div>
        </div>
      ) : null}
      {action ? (() => {
        const p = action.params ?? {};
        const cost = Number(p.total_cost ?? 0);
        const notes: string[] = [];
        if (cost > 0) notes.push(`₦${Math.round(cost).toLocaleString("en-NG")}`);
        if (p.actor === "both" && p.location_name) notes.push(p.location_name);
        if (p.condition) notes.push(String(p.condition));
        if (p.requires_trust) notes.push(`Needs trust ${p.requires_trust}+`);
        const duration = Number(p.duration_minutes ?? 0);
        if (duration > 0) notes.push(`≈${duration} min`);
        const npcSuggested = (action.initiator ?? "npc") === "npc";
        return (
          <div key={action.id} className="action-btn-wrap" style={{ position: "relative" }}>
            {npcSuggested && onCancel ? (
              <button
                type="button"
                className="action-cancel"
                aria-label="Decline this suggestion"
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  onCancel(action);
                }}
                style={cancelStyle}
              >
                ×
              </button>
            ) : null}
            <button
              type="button"
              className="action-btn"
              disabled={disabled}
              onClick={() => {
                // A booking, meeting or contract gets a details pop-up first.
                if (p.record_kind) {
                  setApproval(action);
                  setSlotStart(defaultSlotStart(action, now));
                  const fallback = String(p.record_kind) === "meeting" ? 30 : 60;
                  setSlotMinutes(Number(p.record_minutes ?? p.duration_minutes ?? fallback) || fallback);
                  return;
                }
                onAct(action);
              }}
            >
              <span className="action-label">{action.label}</span>
              {notes.length > 0 ? <span className="action-meta">{notes.join(" · ")}</span> : null}
            </button>
          </div>
        );
      })() : null}
      {approval ? (() => {
        const p = approval.params ?? {};
        const kind = String(p.record_kind ?? "booking");
        const kindName = kind === "contract" ? "contract" : kind === "meeting" ? "meeting" : "booking";
        const pickable = kind === "booking" || kind === "meeting";
        const when = p.record_start_at
          ? `${String(p.record_start_at).slice(0, 10)} at ${String(p.record_start_at).slice(11, 16)} game time`
          : "";
        const chosenStart = slotStart || String(p.record_start_at ?? "");
        const chosenWhen = `${chosenStart.slice(0, 10)} at ${chosenStart.slice(11, 16)} game time`;
        const options = pickable ? slotOptions(now, chosenStart) : [];
        const lengths = [...new Set([30, 45, 60, 90, 120, slotMinutes])].filter((m) => m >= 15).sort((a, b) => a - b);
        const cost = Number(p.total_cost ?? 0);
        const minutes = Number(p.record_minutes ?? p.duration_minutes ?? 0) || 0;
        return (
          <div className="sheet-backdrop" onClick={() => setApproval(null)}>
            <div
              className="sheet"
              role="dialog"
              aria-modal="true"
              aria-label={`Approve this ${kindName}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sheet-head">
                <h3 className="card-title">Approve {kindName}</h3>
                <div className="sheet-actions">
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => setApproval(null)}>
                    Cancel
                  </button>
                </div>
              </div>
              <span style={{ fontWeight: 650 }}>{approval.label}</span>
              <div className="col" style={{ gap: 4 }}>
                {p.location_name ? <span className="small muted">Place: {String(p.location_name)}</span> : null}
                {pickable ? (
                  <>
                    <label className="col" style={{ gap: 3 }}>
                      <span className="small muted">Time (game time)</span>
                      <select
                        className="input"
                        aria-label="Choose a time slot"
                        value={slotStart}
                        onChange={(e) => setSlotStart(e.target.value)}
                      >
                        {options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="col" style={{ gap: 3 }}>
                      <span className="small muted">Length</span>
                      <select
                        className="input"
                        aria-label="Choose the length"
                        value={slotMinutes}
                        onChange={(e) => setSlotMinutes(Number(e.target.value))}
                      >
                        {lengths.map((m) => (
                          <option key={m} value={m}>
                            {m} min
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className="small muted">Chosen: {chosenWhen}</span>
                  </>
                ) : when ? (
                  <span className="small muted">Time: {when}</span>
                ) : minutes > 0 ? (
                  <span className="small muted">Length: about {minutes} min</span>
                ) : null}
                {cost > 0 ? <span className="small muted">Cost: ₦{Math.round(cost).toLocaleString("en-NG")}</span> : null}
                <span className="small muted">
                  After you approve, this goes into your Calendar. Reminders come 3 game days before and 3 hours
                  before. Cancel it in the chat or in the Calendar to remove it.
                </span>
              </div>
              <button
                type="button"
                className="btn btn-accent"
                disabled={disabled}
                onClick={() => {
                  const chosen = approval;
                  setApproval(null);
                  if (!chosen) return;
                  if (pickable) {
                    onAct(chosen, { startAt: slotStart, minutes: slotMinutes });
                  } else {
                    onAct(chosen);
                  }
                }}
              >
                Approve and log to Calendar
              </button>
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}

/** Plain words for the relationship, in the same tiers the NPC tone uses. */
export function relationshipText(rel: {
  trust: number;
  respect: number;
  loyalty: number;
  rivalry?: number;
}): string {
  const trust = Number(rel.trust);
  const respect = Number(rel.respect);
  const loyalty = Number(rel.loyalty);
  const bars = `trust ${trust}, respect ${respect}, loyalty ${loyalty}`;
  if (trust <= 10 && respect <= 10 && loyalty <= 10) {
    return `Rock bottom: ${bars}. Open contempt. Refuses to cooperate.`;
  }
  if (trust <= 25 || respect <= 25 || Number(rel.rivalry ?? 0) >= 60) {
    return `Low: ${bars}. Guarded and short. Unlikely to help.`;
  }
  if (trust >= 60 && respect >= 55 && loyalty >= 40) {
    return `High: ${bars}. Warm and open. Ready to cooperate.`;
  }
  if (trust >= 40 && respect >= 40) {
    return `Steady: ${bars}. Civil and fair. Cooperates when fair.`;
  }
  return `Mixed: ${bars}. Keeps their guard up in line with the numbers.`;
}

/** Older messages for one thread, saved before the live thread was trimmed or cleared. */
export function ThreadArchive({
  npcId,
  channel,
  open,
  onClose,
  nowIso,
}: {
  npcId: string | undefined;
  channel: "phone" | "face_to_face";
  open: boolean;
  onClose: () => void;
  nowIso?: string;
}) {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open || !npcId) return;
    let alive = true;
    setMessages(null);
    setError(null);
    api
      .threadArchive(npcId, channel)
      .then((res) => {
        if (alive) setMessages(res.messages);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : "Could not load older messages.");
      });
    return () => {
      alive = false;
    };
  }, [open, npcId, channel]);
  if (!open) return null;
  return (
    <div className="thread-archive" role="region" aria-label="Older messages">
      <div className="row between">
        <span className="section-label">Older messages</span>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
          Close
        </button>
      </div>
      {error ? (
        <span className="small muted">{error}</span>
      ) : messages === null ? (
        <span className="small muted">Loading…</span>
      ) : messages.length === 0 ? (
        <span className="small muted">No older messages.</span>
      ) : (
        <div className="thread-archive-list col">
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const newDay = Boolean(nowIso) && (!prev || dayKey(prev.created_at) !== dayKey(m.created_at));
            return (
              <Fragment key={m.id}>
                {newDay ? (
                  <div className="wa-day" role="separator">
                    {chatDayLabel(m.created_at, nowIso!)}
                  </div>
                ) : null}
                <div className={`bubble ${m.sender === "player" ? "player" : "npc"}`}>
                  {m.body}
                  <span className="wa-time">{clock(m.created_at)}</span>
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Sparkline({ values }: { values: number[] }) {
  if (!values || values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 120;
  const height = 34;
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * width},${height - ((v - min) / range) * height}`)
    .join(" ");
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const OWNERSHIP_COLORS = ["var(--accent-2)", "var(--accent)", "var(--accent-4)", "var(--accent-3)"];
export const POLICE_CASE_STATUS: Record<string, string> = {
  none: "Not reported",
  pending: "Under review",
  recovered: "Recovered",
  closed: "Closed",
};
