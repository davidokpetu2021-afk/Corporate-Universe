// Romance, courtship, weddings, intimacy and the "missing you" rule.
// One module owns the whole ladder: friend -> dating -> engaged -> married.
// Old saves keep a Kemi marriage: a spouse tie is read as a married courtship.
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { gameHooks, RuleError } from "./hooks.ts";
import { START_TIME } from "./world.ts";

type Row = Record<string, unknown>;

function one(sql: string, ...params: unknown[]): Row | undefined {
  return db.prepare(sql).get(...(params as never[])) as Row | undefined;
}
function many(sql: string, ...params: unknown[]): Row[] {
  return db.prepare(sql).all(...(params as never[])) as Row[];
}
function run(sql: string, ...params: unknown[]) {
  return db.prepare(sql).run(...(params as never[]));
}

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * 86400000).toISOString();
}
function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(fromIso);
  const b = Date.parse(toIso);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.floor((b - a) / 86400000));
}
function money(amount: number): string {
  return `₦${Math.round(amount).toLocaleString("en-NG")}`;
}
function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
function firstName(name: unknown): string {
  return String(name ?? "").trim().split(/\s+/)[0] || "She";
}

export type RomanceStage = "friend" | "dating" | "engaged" | "married";

/** The three close friends who start open to a relationship. */
export const ROMANCE_FRIENDS = ["npc-kemi", "npc-bisi", "npc-friend-yetunde"] as const;
/** A proposal is possible after three game months from the start of the game. */
export const ROMANCE_GATE_DAYS = 90;
/** A small ring cost, in naira. The wedding itself is free. */
export const RING_COST = 150_000;
export const WEDDING_VENUES: { id: string; name: string; blurb: string }[] = [
  { id: "gracefield-community-church", name: "Gracefield Community Church", blurb: "Church ceremony, then a small reception." },
  { id: "civic-square", name: "City Registry, Civic Square", blurb: "Simple registry signing with close friends." },
  { id: "unity-community-park", name: "Unity Community Park", blurb: "An outdoor garden ceremony in the open air." },
];

export const ROMANCE_GATE_AT = addDays(START_TIME, ROMANCE_GATE_DAYS);
export function romanceGateOpen(now: string): boolean {
  return Date.parse(now) >= Date.parse(ROMANCE_GATE_AT);
}

interface Profile {
  wish: number;
  askTrust: number;
  askRespect: number;
  askAffection: number;
  yesTrust: number;
  yesRespect: number;
  yesAffection: number;
  minDatingDays: number;
}

const KEMI_PROFILE: Profile = {
  wish: 85,
  askTrust: 46,
  askRespect: 40,
  askAffection: 48,
  yesTrust: 60,
  yesRespect: 50,
  yesAffection: 65,
  minDatingDays: 14,
};
const YETUNDE_PROFILE: Profile = {
  wish: 55,
  askTrust: 50,
  askRespect: 45,
  askAffection: 48,
  yesTrust: 72,
  yesRespect: 65,
  yesAffection: 60,
  minDatingDays: 45,
};
const BISI_PROFILE: Profile = {
  wish: 40,
  askTrust: 50,
  askRespect: 42,
  askAffection: 50,
  yesTrust: 65,
  yesRespect: 55,
  yesAffection: 70,
  minDatingDays: 60,
};
// Other women can date and marry too, but they need longer, steadier advances
// than the three close friends. They must date at least 120 days after the gate.
const OTHER_PROFILE: Profile = {
  wish: 35,
  askTrust: 48,
  askRespect: 45,
  askAffection: 48,
  yesTrust: 70,
  yesRespect: 62,
  yesAffection: 75,
  minDatingDays: 120,
};

export function profileFor(npcId: string): Profile {
  if (npcId === "npc-kemi") return KEMI_PROFILE;
  if (npcId === "npc-friend-yetunde") return YETUNDE_PROFILE;
  if (npcId === "npc-bisi") return BISI_PROFILE;
  return OTHER_PROFILE;
}
export function isOldFriend(npcId: string): boolean {
  return (ROMANCE_FRIENDS as readonly string[]).includes(npcId);
}

/** True when the player is showing off money instead of giving real time. */
export function isMoneyFlaunt(text: string): boolean {
  return /\b(flash(?:ing)?\s+(?:cash|money)|spray(?:ing)?\s+(?:cash|money|naira)|dash(?:ing)?|cash|naira|money|₦|gift|expensive|designer|rich|spoil(?:ing)?)\b/i.test(
    String(text ?? ""),
  );
}

// ---------------------------------------------------------------------------
// Courtship rows
// ---------------------------------------------------------------------------

/** Create missing courtship rows from the saved ties. Old Kemi marriages stay married. */
export function ensureCourtships(playerId: string): void {
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const rows = many(
    `SELECT r.npc_id, r.kind, r.updated_at, n.name, n.gender, n.death_date
     FROM relationships r JOIN npcs n ON n.id = r.npc_id
     WHERE r.player_id = ? AND r.kind IN ('spouse','partner','friend')
       AND NOT EXISTS (SELECT 1 FROM courtships c WHERE c.player_id = r.player_id AND c.npc_id = r.npc_id)`,
    playerId,
  );
  const character = one("SELECT married_at FROM characters WHERE player_id = ?", playerId);
  for (const row of rows) {
    const npcId = String(row.npc_id);
    const kind = String(row.kind ?? "");
    const at = String(row.updated_at ?? now);
    if (kind === "spouse") {
      const marriedAt = character?.married_at ? String(character.married_at) : START_TIME;
      run(
        `INSERT OR IGNORE INTO courtships (id, player_id, npc_id, stage, started_at, engaged_at, married_at, ring_paid, last_interaction_at, created_at, updated_at)
         VALUES (?, ?, ?, 'married', ?, ?, ?, ?, ?, ?, ?)`,
        randomUUID(),
        playerId,
        npcId,
        marriedAt,
        marriedAt,
        marriedAt,
        RING_COST,
        at,
        at,
        at,
      );
      run("UPDATE characters SET marital_status = 'Married', married_at = COALESCE(married_at, ?) WHERE player_id = ?", marriedAt, playerId);
    } else if (kind === "partner") {
      run(
        `INSERT OR IGNORE INTO courtships (id, player_id, npc_id, stage, started_at, last_interaction_at, created_at, updated_at)
         VALUES (?, ?, ?, 'dating', ?, ?, ?, ?)`,
        randomUUID(),
        playerId,
        npcId,
        at,
        at,
        at,
        at,
      );
    } else if (kind === "friend" && isOldFriend(npcId)) {
      run(
        `INSERT OR IGNORE INTO courtships (id, player_id, npc_id, stage, started_at, last_interaction_at, created_at, updated_at)
         VALUES (?, ?, ?, 'friend', ?, ?, ?, ?)`,
        randomUUID(),
        playerId,
        npcId,
        at,
        at,
        at,
        at,
      );
    }
  }
}

function courtshipRow(playerId: string, npcId: string): Row | undefined {
  ensureCourtships(playerId);
  return one("SELECT * FROM courtships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
}
function stageFor(playerId: string, npcId: string): RomanceStage {
  const row = courtshipRow(playerId, npcId);
  const stage = String(row?.stage ?? "friend");
  return stage === "dating" || stage === "engaged" || stage === "married" ? stage : "friend";
}

/** The npc id the player is married to in this save, if any. */
export function spouseNpcId(playerId: string): string | null {
  ensureCourtships(playerId);
  const row =
    one("SELECT npc_id FROM courtships WHERE player_id = ? AND stage = 'married' ORDER BY married_at DESC LIMIT 1", playerId) ??
    one("SELECT npc_id FROM relationships WHERE player_id = ? AND kind = 'spouse' LIMIT 1", playerId);
  return row ? String(row.npc_id) : null;
}

/** Full row for the player's spouse, including the npc name and role. */
export function spouseOf(playerId: string): Row | undefined {
  const id = spouseNpcId(playerId);
  if (!id) return undefined;
  return one(
    `SELECT c.*, n.name, n.role, n.gender, n.age
     FROM courtships c JOIN npcs n ON n.id = c.npc_id
     WHERE c.player_id = ? AND c.npc_id = ?`,
    playerId,
    id,
  );
}

/** Full row for the fiancee, if any. */
export function fianceOf(playerId: string): Row | undefined {
  ensureCourtships(playerId);
  return one(
    `SELECT c.*, n.name, n.role, n.gender, n.age
     FROM courtships c JOIN npcs n ON n.id = c.npc_id
     WHERE c.player_id = ? AND c.stage = 'engaged' ORDER BY engaged_at DESC LIMIT 1`,
    playerId,
  );
}

/** Mark that the player gave this person time today. Stops the missing-you drop. */
export function touchRomance(playerId: string, npcId: string, now: string): void {
  const c = one("SELECT id FROM courtships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  if (c) {
    run(
      "UPDATE courtships SET last_interaction_at = ?, miss_steps = 0, updated_at = ? WHERE id = ?",
      now,
      now,
      c.id,
    );
  }
  run("UPDATE relationships SET last_interaction_at = ? WHERE player_id = ? AND npc_id = ?", now, playerId, npcId);
}

// ---------------------------------------------------------------------------
// Intimacy: one place for flirting, affection and Tango
// ---------------------------------------------------------------------------

export const TANGO_MAX_PER_DAY = 2;
function tangoHash(text: string): string {
  let hash = 2166136261;
  for (const ch of text) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `${hash.toString(16)}-${text.length}`;
}

export function isTangoAction(kind: unknown, label: unknown): boolean {
  const text = `${String(kind ?? "")} ${String(label ?? "")}`.replace(/_/g, " ").toLowerCase();
  return /\btango(?:s|ing)?\b/.test(text) || /\b(?:sex|make love|lovemaking|sleep together)\b/.test(text);
}
export function isIntimateAction(kind: unknown, label: unknown): boolean {
  const text = `${String(kind ?? "")} ${String(label ?? "")}`.replace(/_/g, " ").toLowerCase();
  return (
    isTangoAction(kind, label) ||
    /\b(?:kiss|kisses|kissing|cuddle|cuddles|cuddling|massage|massaging|intimate|intimacy|romance|romantic|bed|bedroom|make out|snuggle|foreplay)\b/.test(text)
  );
}
export function isFlirtAction(kind: unknown, label: unknown): boolean {
  const text = `${String(kind ?? "")} ${String(label ?? "")}`.replace(/_/g, " ").toLowerCase();
  return /\b(?:flirt|flirting|tease|teasing|sweet talk|compliment|wink)\b/.test(text);
}

/** Tango history for one pair: at most twice a day, never two days in a row. */
export function tangoStateFor(playerId: string, npcId: string, now: string) {
  const rows = many(
    "SELECT happened_at FROM tango_memory WHERE player_id = ? AND npc_id = ? ORDER BY happened_at DESC LIMIT 12",
    playerId,
    npcId,
  );
  const today = String(now).slice(0, 10);
  const todayCount = rows.filter((r) => String(r.happened_at).slice(0, 10) === today).length;
  const last = rows[0] ? String(rows[0].happened_at) : null;
  const lastDay = last ? last.slice(0, 10) : null;
  const yesterday = new Date(Date.parse(`${today}T00:00:00.000Z`) - 86_400_000).toISOString().slice(0, 10);
  const allowed = todayCount < TANGO_MAX_PER_DAY && (!lastDay || lastDay !== yesterday);
  return { allowed, todayCount, lastDay, maxPerDay: TANGO_MAX_PER_DAY };
}
export function recordTango(playerId: string, npcId: string, at: string): void {
  run(
    "INSERT OR IGNORE INTO tango_memory (id, player_id, npc_id, day, happened_at) VALUES (?, ?, ?, ?, ?)",
    tangoHash(`${playerId}|${npcId}|${at}`),
    playerId,
    npcId,
    String(at).slice(0, 10),
    at,
  );
}

/** True while this woman is in the last part of pregnancy or in labour. */
export function heavilyPregnant(playerId: string, npcId: string): boolean {
  const own = one(
    "SELECT id FROM family_pregnancies WHERE player_id = ? AND mother_id = ? AND stage IN ('third','labour','delivery') ORDER BY number DESC LIMIT 1",
    playerId,
    npcId,
  );
  if (own) return true;
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const other = one(
    "SELECT id FROM npc_pregnancies WHERE mother_id = ? AND status = 'expecting' AND due_at <= ? AND due_at >= ? LIMIT 1",
    npcId,
    addDays(now, 84),
    now,
  );
  return Boolean(other);
}

/** The player's home location id, where private time can happen. */
function playerHomeLocationId(playerId: string): string | null {
  const row = one(
    "SELECT h.location_id FROM characters c JOIN households h ON h.id = c.household_id WHERE c.player_id = ?",
    playerId,
  );
  return row ? String(row.location_id) : null;
}

export interface IntimacyGate {
  allowed: boolean;
  reason: string | null;
  stage: RomanceStage;
  affection: number;
}

/**
 * The single gate for every romantic or physical action.
 * Friends may flirt only. Dating and above may kiss, cuddle and massage at
 * affection 50 or more. Tango needs dating, affection 60, a private home and
 * its own day limits. The third trimester always pauses it.
 */
export function intimacyCheck(
  playerId: string,
  npcId: string,
  kind: unknown,
  label: unknown,
  now: string,
  locationId?: string | null,
): IntimacyGate {
  const rel = one("SELECT trust, affection, kind FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  const affection = Number(rel?.affection ?? 0);
  const stage = stageFor(playerId, npcId);
  const tango = isTangoAction(kind, label);
  const intimate = isIntimateAction(kind, label);
  const flirt = isFlirtAction(kind, label);
  if (!tango && !intimate && !flirt) return { allowed: true, reason: null, stage, affection };
  const dating = stage === "dating" || stage === "engaged" || stage === "married";
  if (tango) {
    if (!dating) return { allowed: false, reason: "You are only friends. Tango needs dating first.", stage, affection };
    if (affection < 60) return { allowed: false, reason: "She is not ready for Tango yet. Build more affection first.", stage, affection };
    if (heavilyPregnant(playerId, npcId)) return { allowed: false, reason: "She is too far along in pregnancy for Tango.", stage, affection };
    const home = playerHomeLocationId(playerId);
    const place = locationId ? String(locationId) : null;
    if (!home || place !== home) return { allowed: false, reason: "Tango belongs at home, in private.", stage, affection };
    if (!tangoStateFor(playerId, npcId, now).allowed) {
      return { allowed: false, reason: "Tango can happen at most 2 times in one game day and never on two days in a row.", stage, affection };
    }
    return { allowed: true, reason: null, stage, affection };
  }
  if (flirt && !intimate) return { allowed: true, reason: null, stage, affection };
  if (!dating) return { allowed: false, reason: "You are only friends. You can flirt, but not more yet.", stage, affection };
  if (intimate && affection < 50) return { allowed: false, reason: "She is not ready for that yet. Build more affection first.", stage, affection };
  if (intimate && heavilyPregnant(playerId, npcId)) return { allowed: false, reason: "She is too far along in pregnancy for that.", stage, affection };
  return { allowed: true, reason: null, stage, affection };
}

// ---------------------------------------------------------------------------
// Actions: ask out, propose, answer, plan the wedding
// ---------------------------------------------------------------------------

function barsFor(playerId: string, npcId: string) {
  const rel = one("SELECT trust, respect, affection, loyalty FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  return {
    trust: Number(rel?.trust ?? 0),
    respect: Number(rel?.respect ?? 0),
    affection: Number(rel?.affection ?? 0),
    loyalty: Number(rel?.loyalty ?? 0),
  };
}

function askBlock(playerId: string, npcId: string, now: string): string | null {
  const npc = one("SELECT id, name, gender, age, death_date, extra FROM npcs WHERE id = ?", npcId);
  if (!npc) return "Contact not found.";
  if (npc.death_date) return `${firstName(npc.name)} is no longer here.`;
  if (String(npc.gender ?? "") !== "female") return "You can only ask a woman out here.";
  if (Number(npc.age ?? 0) < 21) return "She is too young for courtship.";
  if (Number(npc.extra ?? 0) === 1) return "She is only passing through. Not a person you can date.";
  const rel = one("SELECT kind FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  if (!rel) return "You do not know her yet. Meet her first.";
  if (["family", "mother", "father", "sibling", "daughter", "son"].includes(String(rel.kind ?? ""))) {
    return "That is family. You cannot ask her out.";
  }
  if (spouseNpcId(playerId)) return "You are married.";
  if (fianceOf(playerId)) return "You are engaged. Settle the wedding first.";
  const stage = stageFor(playerId, npcId);
  if (stage !== "friend") return stage === "dating" ? `You are already dating ${firstName(npc.name)}.` : `${firstName(npc.name)} is already past this step with you.`;
  const p = profileFor(npcId);
  const b = barsFor(playerId, npcId);
  if (b.trust < p.askTrust || b.respect < p.askRespect || b.affection < p.askAffection) {
    return `${firstName(npc.name)} is not ready to date you yet. She needs more trust (${p.askTrust}) and affection (${p.askAffection}).`;
  }
  return null;
}

/** Ask a woman out. Dating is hidden: you may see more than one at once. */
export function askOut(playerId: string, rawNpcId: unknown, now?: string): { message: string } {
  return askOutInternal(playerId, rawNpcId, now);
}
function askOutInternal(playerId: string, rawNpcId: unknown, nowArg?: string): { message: string } {
  const npcId = String(rawNpcId ?? "");
  if (!npcId) throw new RuleError("Choose a contact.");
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const block = askBlock(playerId, npcId, now);
  if (block) throw new RuleError(block);
  const npc = one("SELECT name FROM npcs WHERE id = ?", npcId)!;
  run(
    "UPDATE courtships SET stage = 'dating', started_at = ?, last_interaction_at = ?, created_at = COALESCE(created_at, ?), updated_at = ? WHERE player_id = ? AND npc_id = ?",
    now,
    now,
    now,
    now,
    playerId,
    npcId,
  );
  run(
    "UPDATE relationships SET kind = 'partner', phone_shared = 1, summary = ?, updated_at = ?, last_interaction_at = ?, stage = 'close' WHERE player_id = ? AND npc_id = ?",
    `You are dating ${npc.name}.`,
    now,
    now,
    playerId,
    npcId,
  );
  const name = firstName(npc.name);
  // Kemi is open about wanting more. She reacts straight away.
  const extra =
    npcId === "npc-kemi"
      ? " Kemi smiles. \"You took your time. I hope you mean it.\""
      : "";
  gameHooks().recordEvent(playerId, "romance.dating", { npcId }, "player_action");
  return { message: `${name} says yes. You are now dating.${extra}` };
}

function proposalBlock(playerId: string, courtship: Row, now: string): string | null {
  const npcId = String(courtship.npc_id);
  const npc = one("SELECT name, death_date FROM npcs WHERE id = ?", npcId);
  if (!npc || npc.death_date) return "She is no longer here.";
  if (!romanceGateOpen(now)) {
    return `You can propose after three game months, from ${shortDate(ROMANCE_GATE_AT)}.`;
  }
  const p = profileFor(npcId);
  const b = barsFor(playerId, npcId);
  const datingDays = daysBetween(String(courtship.started_at ?? now), now);
  if (datingDays < p.minDatingDays) {
    return `${firstName(npc?.name)} wants at least ${p.minDatingDays} days of dating first. You have dated ${datingDays} day${datingDays === 1 ? "" : "s"}.`;
  }
  if (b.trust < p.yesTrust || b.respect < p.yesRespect || b.affection < p.yesAffection) {
    return `${firstName(npc?.name)} is not ready to say yes. She needs trust ${p.yesTrust}, respect ${p.yesRespect} and affection ${p.yesAffection}.`;
  }
  return null;
}

function engage(playerId: string, npcId: string, now: string, byPlayer: boolean): { message: string } {
  const npc = one("SELECT name FROM npcs WHERE id = ?", npcId)!;
  if (!gameHooks().charge(playerId, RING_COST, "romance", `Engagement ring - ${npc.name}`, now)) {
    throw new RuleError(`A ring costs ${money(RING_COST)}. Your wallet is short.`);
  }
  run(
    `UPDATE courtships SET stage = 'engaged', engaged_at = ?, proposed_at = COALESCE(proposed_at, ?), proposed_by = COALESCE(proposed_by, ?),
       ring_paid = ring_paid + ?, last_interaction_at = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?`,
    now,
    now,
    byPlayer ? "player" : "npc",
    RING_COST,
    now,
    now,
    playerId,
    npcId,
  );
  run(
    "UPDATE relationships SET kind = 'partner', phone_shared = 1, summary = ?, updated_at = ?, last_interaction_at = ? WHERE player_id = ? AND npc_id = ?",
    `You are engaged to ${npc.name}.`,
    now,
    now,
    playerId,
    npcId,
  );
  // An accepted proposal ends every other dating track, in the open.
  const others = many(
    "SELECT c.npc_id, n.name FROM courtships c JOIN npcs n ON n.id = c.npc_id WHERE c.player_id = ? AND c.npc_id != ? AND c.stage IN ('dating','engaged')",
    playerId,
    npcId,
  );
  for (const other of others) {
    const otherId = String(other.npc_id);
    run(
      "UPDATE courtships SET stage = 'friend', proposed_at = NULL, proposed_by = NULL, engaged_at = NULL, wedding_at = NULL, wedding_venue = NULL, updated_at = ? WHERE player_id = ? AND npc_id = ?",
      now,
      playerId,
      otherId,
    );
    run(
      "UPDATE relationships SET kind = 'friend', affection = MAX(20, affection - 8), summary = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?",
      `You chose someone else over ${String(other.name)}.`,
      now,
      playerId,
      otherId,
    );
    run(
      `INSERT INTO memories (id, player_id, npc_id, event_id, memory_type, summary, importance, created_at)
       VALUES (?, ?, ?, NULL, 'romance', ?, 8, ?)`,
      randomUUID(),
      playerId,
      otherId,
      `You heard that the player is engaged to ${String(npc.name)}. The dating stopped.`,
      now,
    );
  }
  // Any planned wedding calendar entry is stale now. A fresh one is added later.
  run(
    "UPDATE calendar_events SET status = 'cancelled', detail = detail || ' (Engagement changed)' WHERE player_id = ? AND source_id = ? AND status = 'scheduled'",
    playerId,
    `romance-wedding-${playerId}`,
  );
  gameHooks().recordEvent(playerId, "romance.engaged", { npcId, ringCost: RING_COST }, "player_action");
  gameHooks().notify(
    playerId,
    "messages",
    `Engaged to ${npc.name}`,
    `She said yes. The ring cost ${money(RING_COST)}. Open Life to plan the wedding. The wedding is free.`,
    null,
    { sender: String(npc.name), action: "/life?focus=family", priority: "high" },
  );
  return {
    message: `${npc.name} said yes. You are engaged. The ring cost ${money(RING_COST)}. Plan the wedding from Life.`,
  };
}

/** Propose to the woman you are dating. Needs the 3-month gate, her bars and the ring cost. */
export function propose(playerId: string, rawNpcId: unknown, nowArg?: string): { message: string } {
  const npcId = String(rawNpcId ?? "");
  if (!npcId) throw new RuleError("Choose your partner.");
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const courtship = courtshipRow(playerId, npcId);
  if (!courtship) throw new RuleError("You do not know her.");
  if (spouseNpcId(playerId)) throw new RuleError("You are already married.");
  if (fianceOf(playerId)) throw new RuleError("You are already engaged.");
  if (String(courtship.stage) !== "dating") {
    throw new RuleError(
      String(courtship.stage) === "friend"
        ? "You are only friends. Ask her out and date first."
        : "You are already past this step with her.",
    );
  }
  const block = proposalBlock(playerId, courtship, now);
  if (block) throw new RuleError(block);
  return engage(playerId, npcId, now, true);
}

/** Answer a proposal she made (Kemi may propose after the gate). */
export function answerProposal(playerId: string, rawNpcId: unknown, accept: unknown, nowArg?: string): { message: string } {
  const npcId = String(rawNpcId ?? "");
  if (!npcId) throw new RuleError("Choose the proposal.");
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const courtship = courtshipRow(playerId, npcId);
  const npc = one("SELECT name FROM npcs WHERE id = ?", npcId);
  if (!courtship || !npc || String(courtship.stage) !== "dating" || !courtship.proposed_at || String(courtship.proposed_by) !== "npc") {
    throw new RuleError("There is no proposal from her to answer.");
  }
  if (!accept) {
    run(
      "UPDATE courtships SET proposed_at = NULL, proposed_by = NULL, last_interaction_at = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?",
      now,
      now,
      playerId,
      npcId,
    );
    run("UPDATE relationships SET affection = MAX(20, affection - 8), updated_at = ? WHERE player_id = ? AND npc_id = ?", now, playerId, npcId);
    run(
      `INSERT INTO memories (id, player_id, npc_id, event_id, memory_type, summary, importance, created_at)
       VALUES (?, ?, ?, NULL, 'romance', ?, 7, ?)`,
      randomUUID(),
      playerId,
      npcId,
      `You proposed to the player and they said not yet.`,
      now,
    );
    gameHooks().recordEvent(playerId, "romance.proposal_declined", { npcId }, "player_action");
    return { message: `You told ${firstName(npc.name)} not yet. She is hurt, but she stays.` };
  }
  if (spouseNpcId(playerId)) throw new RuleError("You are already married.");
  if (fianceOf(playerId)) throw new RuleError("You are already engaged.");
  return engage(playerId, npcId, now, false);
}

/** Plan the wedding for the fiancee. Free, with a Calendar entry and reminders. */
export function planWedding(
  playerId: string,
  rawVenueId: unknown,
  rawDays: unknown,
  nowArg?: string,
): { message: string } {
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const fiance = fianceOf(playerId);
  if (!fiance) throw new RuleError("You are not engaged yet. Propose first.");
  const venue = WEDDING_VENUES.find((v) => v.id === String(rawVenueId ?? "")) ?? WEDDING_VENUES[0];
  const daysRaw = Number(rawDays ?? 7);
  const days = Number.isFinite(daysRaw) ? Math.max(2, Math.min(30, Math.round(daysRaw))) : 7;
  const at = addDays(now, days);
  run(
    "UPDATE courtships SET wedding_at = ?, wedding_venue = ?, last_interaction_at = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?",
    at,
    venue.id,
    now,
    now,
    playerId,
    String(fiance.npc_id),
  );
  const title = `Wedding with ${String(fiance.name)}`;
  const detail = `The wedding ceremony and small reception at ${venue.name}. ${venue.blurb} The wedding is free. Come in good clothes and with your vows ready.`;
  const sourceId = `romance-wedding-${playerId}`;
  const existing = one("SELECT id FROM calendar_events WHERE player_id = ? AND source_id = ?", playerId, sourceId);
  if (existing) {
    run(
      "UPDATE calendar_events SET type = 'booking', title = ?, detail = ?, start_time = ?, deadline = ?, location_id = ?, status = 'scheduled', reminder_flags = '' WHERE id = ?",
      title,
      detail,
      at,
      at,
      venue.id,
      existing.id,
    );
  } else {
    run(
      `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status, source_id, reminder_flags)
       VALUES (?, ?, 'booking', ?, ?, ?, ?, ?, 'scheduled', ?, '')`,
      randomUUID(),
      playerId,
      title,
      detail,
      at,
      at,
      venue.id,
      sourceId,
    );
  }
  gameHooks().recordEvent(playerId, "romance.wedding_planned", { npcId: fiance.npc_id, venue: venue.id, at }, "player_action");
  gameHooks().notify(
    playerId,
    "calendar",
    `Wedding planned - ${String(fiance.name)}`,
    `The wedding is set for ${shortDate(at)} at ${venue.name}. It is in your Calendar with reminders.`,
    null,
    { sender: "Wedding planner", action: "/phone/calendar", priority: "high" },
  );
  return { message: `Wedding set for ${shortDate(at)} at ${venue.name}. It is in your Calendar.` };
}

// ---------------------------------------------------------------------------
// Marriage and daily upkeep
// ---------------------------------------------------------------------------

function marry(playerId: string, courtship: Row, now: string): void {
  const npcId = String(courtship.npc_id);
  const npc = one("SELECT name, gender FROM npcs WHERE id = ?", npcId);
  if (!npc) return;
  const venue = WEDDING_VENUES.find((v) => v.id === String(courtship.wedding_venue ?? "")) ?? WEDDING_VENUES[0];
  run(
    "UPDATE courtships SET stage = 'married', married_at = ?, wedding_at = COALESCE(wedding_at, ?), updated_at = ? WHERE id = ?",
    now,
    now,
    now,
    courtship.id,
  );
  run(
    "UPDATE characters SET marital_status = 'Married', married_at = ? WHERE player_id = ?",
    now,
    playerId,
  );
  run(
    "UPDATE relationships SET kind = 'spouse', stage = 'close', phone_shared = 1, trust = MAX(trust, 75), affection = MAX(affection, 70), summary = ?, updated_at = ?, last_interaction_at = ? WHERE player_id = ? AND npc_id = ?",
    `Your spouse, ${String(npc.name)}.`,
    now,
    now,
    playerId,
    npcId,
  );
  // The spouse account exists for whoever marries.
  run(
    "INSERT OR IGNORE INTO kemi_accounts (player_id, balance, monthly_income, last_paid_period, created_at) VALUES (?, ?, ?, ?, ?)",
    playerId,
    250000,
    180000,
    now.slice(0, 7),
    now,
  );
  run(
    `INSERT INTO memories (id, player_id, npc_id, event_id, memory_type, summary, importance, created_at)
     VALUES (?, ?, ?, NULL, 'romance', ?, 9, ?)`,
    randomUUID(),
    playerId,
    npcId,
    `You married the player at ${venue.name} on ${shortDate(now)}.`,
    now,
  );
  const cal = one("SELECT id, status FROM calendar_events WHERE player_id = ? AND source_id = ?", playerId, `romance-wedding-${playerId}`);
  if (cal && String(cal.status) === "scheduled") {
    run("UPDATE calendar_events SET status = 'completed', detail = detail || ' (Held)' WHERE id = ?", cal.id);
  }
  gameHooks().recordEvent(playerId, "romance.married", { npcId, venue: venue.id }, "simulation");
  gameHooks().notify(
    playerId,
    "messages",
    `You married ${String(npc.name)}`,
    `The wedding took place at ${venue.name}. ${String(npc.name)} is now your wife and shares your home. Open the Hospital app later for family care and the Life page for the family.`,
    null,
    { sender: String(npc.name), action: "/life?focus=family", priority: "high" },
  );
}

// Keep a record of which days already sent a "missing you" nudge per pair.
function missedDays(playerId: string, npcId: string, stage: RomanceStage, sinceIso: string, now: string): { days: number; threshold: number } {
  const days = daysBetween(sinceIso, now);
  if (stage === "married" || stage === "engaged") return { days, threshold: 2 };
  if (stage === "dating") return { days, threshold: 4 };
  return { days, threshold: 7 };
}

/**
 * Run once per game day. Handles wedding days, Kemi's push for marriage and
 * the "missing you" rule: affection drops when a fiancee, spouse or serious
 * friend is ignored for too long.
 */
export function tickRomance(playerId: string, nowArg?: string): void {
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const hook = gameHooks();
  const rows = many(
    "SELECT c.*, n.name, n.gender, n.death_date FROM courtships c JOIN npcs n ON n.id = c.npc_id WHERE c.player_id = ?",
    playerId,
  );

  // 1. A wedding planned for today or earlier happens now.
  for (const row of rows) {
    if (String(row.stage) === "engaged" && row.wedding_at && String(row.wedding_at) <= now) {
      marry(playerId, row, now);
    }
  }

  // 2. Kemi pushes hardest for marriage.
  const kemi = rows.find((r) => String(r.npc_id) === "npc-kemi");
  const taken = Boolean(spouseNpcId(playerId) || fianceOf(playerId));
  if (kemi && !kemi.death_date && !taken) {
    const stage = String(kemi.stage);
    const push = kemi.pushed_at ? String(kemi.pushed_at) : null;
    const sincePush = push ? daysBetween(push, now) : 999;
    if (stage === "dating") {
      if (romanceGateOpen(now)) {
        const block = proposalBlock(playerId, kemi, now);
        if (!block && !kemi.proposed_at) {
          run(
            "UPDATE courtships SET proposed_at = ?, proposed_by = 'npc', pushed_at = ?, updated_at = ? WHERE id = ?",
            now,
            now,
            now,
            kemi.id,
          );
          run(
            `INSERT INTO memories (id, player_id, npc_id, event_id, memory_type, summary, importance, created_at)
             VALUES (?, ?, 'npc-kemi', NULL, 'romance', ?, 9, ?)`,
            randomUUID(),
            playerId,
            `You asked the player to marry you. You are tired of waiting.`,
            now,
          );
          hook.notify(
            playerId,
            "messages",
            "Kemi proposed to you",
            `Kemi says she is done waiting. "Marry me." Open Life to answer. An engagement ring costs ${money(RING_COST)}.`,
            null,
            { sender: "Kemi Okonkwo", action: "/life?focus=family", priority: "high" },
          );
          hook.recordEvent(playerId, "romance.kemi_proposed", { npcId: "npc-kemi" }, "simulation");
        } else if (block && sincePush >= 7) {
          run("UPDATE courtships SET pushed_at = ?, updated_at = ? WHERE id = ?", now, now, kemi.id);
          hook.notify(
            playerId,
            "messages",
            "Kemi wants to know where this is going",
            `Kemi asked again about marriage. ${block}`,
            null,
            { sender: "Kemi Okonkwo", action: "/life?focus=family" },
          );
        }
      } else if (sincePush >= 14) {
        run("UPDATE courtships SET pushed_at = ?, updated_at = ? WHERE id = ?", now, now, kemi.id);
        hook.notify(
          playerId,
          "messages",
          "Kemi asks what you two are",
          `Kemi wants a real answer about the future. You can propose after three game months, from ${shortDate(ROMANCE_GATE_AT)}.`,
          null,
          { sender: "Kemi Okonkwo", action: "/life?focus=family" },
        );
      }
    } else if (stage === "friend" && romanceGateOpen(now) && sincePush >= 10) {
      run("UPDATE courtships SET pushed_at = ?, updated_at = ? WHERE id = ?", now, now, kemi.id);
      hook.notify(
        playerId,
        "messages",
        "Kemi is dropping hints",
        "Kemi says she is ready for more than friendship. Ask her out from Life. She has wanted this for a long time.",
        null,
        { sender: "Kemi Okonkwo", action: "/life?focus=family" },
      );
    }
  }

  // 3. Missing you: ignored fiancee, spouse or serious friend loses affection.
  for (const row of rows) {
    const npcId = String(row.npc_id);
    const stage = String(row.stage) as RomanceStage;
    if (!["friend", "dating", "engaged", "married"].includes(stage)) continue;
    if (row.death_date) continue;
    const rel = one("SELECT trust, affection, kind FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
    if (!rel) continue;
    const seriousFriend = stage === "friend" && isOldFriend(npcId) && Number(rel.trust) >= 60;
    if (stage === "friend" && !seriousFriend) continue;
    const since = String(row.last_interaction_at ?? row.started_at ?? now);
    const { days, threshold } = missedDays(playerId, npcId, stage, since, now);
    if (days < threshold) {
      if (Number(row.miss_steps ?? 0) > 0 && days < 2) {
        run("UPDATE courtships SET miss_steps = 0 WHERE id = ?", row.id);
      }
      continue;
    }
    const over = days - threshold + 1;
    const drop = Math.min(over, stage === "married" || stage === "engaged" ? 2 : 1);
    const before = Number(rel.affection);
    const after = Math.max(15, before - drop);
    if (after === before) continue;
    run(
      "UPDATE relationships SET affection = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?",
      after,
      now,
      playerId,
      npcId,
    );
    const steps = Number(row.miss_steps ?? 0) + 1;
    run("UPDATE courtships SET miss_steps = ?, updated_at = ? WHERE id = ?", steps, now, row.id);
    const name = String(row.name);
    const first = firstName(name);
    if (steps === 1 || steps % 3 === 0) {
      run(
        `INSERT INTO memories (id, player_id, npc_id, event_id, memory_type, summary, importance, created_at)
         VALUES (?, ?, ?, NULL, 'romance', ?, 6, ?)`,
        randomUUID(),
        playerId,
        npcId,
        `You have not heard from the player in ${days} days. You feel ignored and taken for granted. Say so plainly when they return.`,
        now,
      );
      hook.notify(
        playerId,
        "messages",
        `${first} misses you`,
        `${name} has not heard from you in ${days} game days. Affection dropped by ${drop}. Send a message or spend time together.`,
        null,
        { sender: name, action: `/phone/messages`, priority: stage === "married" || stage === "engaged" ? "high" : "normal" },
      );
      hook.recordEvent(playerId, "romance.missed", { npcId, days, drop, affection: after }, "simulation");
    }
  }
}

// ---------------------------------------------------------------------------
// Read view for the Life screen and the AI prompt
// ---------------------------------------------------------------------------

function blockText(block: string | null): string | null {
  return block;
}

export interface RomanceCandidate {
  npc_id: string;
  name: string;
  role: string;
  age: number;
  stage: string;
  kind: string;
  trust: number;
  respect: number;
  affection: number;
  wish: number;
  isFriend: boolean;
  isKemi: boolean;
  canAskOut: boolean;
  askReason: string | null;
  canPropose: boolean;
  proposeReason: string | null;
  proposedByHer: boolean;
  canPlanWedding: boolean;
  weddingAt: string | null;
  weddingVenue: string | null;
  datingDays: number;
  missedDays: number;
}

export function romanceOverview(playerId: string) {
  ensureCourtships(playerId);
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const gateOpen = romanceGateOpen(now);
  const spouse = spouseOf(playerId);
  const fiance = fianceOf(playerId);
  const rows = many(
    `SELECT r.npc_id AS npc_id, c.stage, c.started_at, c.proposed_at, c.proposed_by, c.wedding_at, c.wedding_venue, c.last_interaction_at,
            n.name, n.role, n.age, n.gender, n.death_date, r.trust, r.respect, r.affection, r.kind
     FROM relationships r
     JOIN npcs n ON n.id = r.npc_id
     LEFT JOIN courtships c ON c.player_id = r.player_id AND c.npc_id = r.npc_id
     WHERE r.player_id = ? AND n.gender = 'female' AND n.death_date IS NULL AND n.age >= 21 AND COALESCE(n.extra, 0) = 0
       AND r.kind NOT IN ('family','mother','father','sibling','daughter','son')
       AND (r.kind IN ('friend','partner','spouse') OR n.id IN ('npc-kemi','npc-bisi','npc-friend-yetunde') OR r.trust >= 45)
     ORDER BY CASE COALESCE(c.stage, 'friend')
       WHEN 'engaged' THEN 0 WHEN 'married' THEN 1 WHEN 'dating' THEN 2 ELSE 3 END,
       COALESCE(c.last_interaction_at, r.updated_at) DESC, r.affection DESC
     LIMIT 12`,
    playerId,
  );
  const candidates: RomanceCandidate[] = rows.map((row) => {
    const npcId = String(row.npc_id);
    const stage = String(row.stage ?? "friend");
    const p = profileFor(npcId);
    const askReason = askBlock(playerId, npcId, now);
    const cRow = one("SELECT * FROM courtships WHERE player_id = ? AND npc_id = ?", playerId, npcId) ?? {
      npc_id: npcId,
      stage,
      started_at: row.started_at ?? null,
    };
    const proposeReason = stage === "dating" ? proposalBlock(playerId, cRow, now) : stage === "engaged" ? null : "Ask her out and date first.";
    const since = String(row.last_interaction_at ?? row.started_at ?? now);
    const stageTyped = (["friend", "dating", "engaged", "married"].includes(stage) ? stage : "friend") as RomanceStage;
    const missed = missedDays(playerId, npcId, stageTyped, since, now);
    return {
      npc_id: npcId,
      name: String(row.name),
      role: String(row.role ?? ""),
      age: Number(row.age ?? 0),
      stage,
      kind: String(row.kind ?? "friend"),
      trust: Number(row.trust ?? 0),
      respect: Number(row.respect ?? 0),
      affection: Number(row.affection ?? 0),
      wish: p.wish,
      isFriend: isOldFriend(npcId),
      isKemi: npcId === "npc-kemi",
      canAskOut: askReason === null,
      askReason: blockText(askReason),
      canPropose: stage === "dating" && proposeReason === null && !fiance && !spouse,
      proposeReason: blockText(proposeReason),
      proposedByHer: stage === "dating" && Boolean(row.proposed_at) && String(row.proposed_by) === "npc",
      canPlanWedding: stage === "engaged",
      weddingAt: row.wedding_at ? String(row.wedding_at) : null,
      weddingVenue: row.wedding_venue ? String(row.wedding_venue) : null,
      datingDays: row.started_at ? daysBetween(String(row.started_at), now) : 0,
      missedDays: missed.days >= missed.threshold ? missed.days : 0,
    };
  });
  const spouseCandidate = candidates.find((c) => c.stage === "married") ?? null;
  return {
    now,
    gateOpen,
    gateAt: ROMANCE_GATE_AT,
    gateDaysLeft: gateOpen ? 0 : Math.max(1, daysBetween(now, ROMANCE_GATE_AT) + 1),
    ringCost: RING_COST,
    venues: WEDDING_VENUES,
    married: Boolean(spouse),
    engaged: Boolean(fiance),
    spouse: spouse
      ? {
          id: String(spouse.npc_id),
          name: String(spouse.name),
          role: String(spouse.role ?? ""),
          marriedAt: spouse.married_at ? String(spouse.married_at) : null,
          weddingVenue: spouse.wedding_venue ? String(spouse.wedding_venue) : null,
          missedDays: spouseCandidate?.missedDays ?? 0,
        }
      : null,
    fiance: fiance
      ? {
          id: String(fiance.npc_id),
          name: String(fiance.name),
          role: String(fiance.role ?? ""),
          engagedAt: fiance.engaged_at ? String(fiance.engaged_at) : null,
          weddingAt: fiance.wedding_at ? String(fiance.wedding_at) : null,
          weddingVenue: fiance.wedding_venue ? String(fiance.wedding_venue) : null,
          proposedByHer: Boolean(fiance.proposed_at) && String(fiance.proposed_by) === "npc",
        }
      : null,
    candidates,
  };
}

/** Compact romance facts for the AI prompt. */
export function romanceContextFor(playerId: string, npcId: string, now: string) {
  const courtship = courtshipRow(playerId, npcId);
  const stage = stageFor(playerId, npcId);
  const rel = one("SELECT trust, respect, affection FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  const profile = profileFor(npcId);
  const dating = stage === "dating" || stage === "engaged" || stage === "married";
  const tangoState = tangoStateFor(playerId, npcId, now);
  let tangoBlocked: string | null = null;
  if (!dating) tangoBlocked = "You are only friends, so Tango is not possible yet.";
  else if (Number(rel?.affection ?? 0) < 60) tangoBlocked = "Your affection is below 60, so Tango is not possible yet.";
  else if (!tangoState.allowed) tangoBlocked = "Tango has reached its limit (twice a day, never two days in a row).";
  const since = String(courtship?.last_interaction_at ?? courtship?.started_at ?? now);
  const stageTyped = stage;
  const missed = missedDaysFor(stageTyped, since, now);
  return {
    stage,
    gateOpen: romanceGateOpen(now),
    gateAt: ROMANCE_GATE_AT,
    wish: profile.wish,
    isFriend: isOldFriend(npcId),
    isKemi: npcId === "npc-kemi",
    proposedByHer: Boolean(courtship?.proposed_at) && String(courtship?.proposed_by) === "npc",
    missedDays: missed,
    tangoBlocked,
  };
}

function missedDaysFor(stage: RomanceStage, sinceIso: string, now: string): number {
  const days = daysBetween(sinceIso, now);
  if (stage === "married" || stage === "engaged") return days >= 2 ? days : 0;
  if (stage === "dating") return days >= 4 ? days : 0;
  return days >= 7 ? days : 0;
}
