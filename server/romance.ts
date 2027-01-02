// Romance, courtship, weddings, intimacy and the "missing you" rule.
// One module owns the whole ladder: friend -> dating -> engaged -> married.
// Old saves keep a Kemi marriage: a spouse tie is read as a married courtship.
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { gameHooks, RuleError } from "./hooks.ts";
import { START_TIME } from "./world.ts";
import { sceneVersion } from "./storyScenes.ts";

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
function addMonths(iso: string, months: number): string {
  const date = new Date(iso);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString();
}
function playerAgeFor(playerId: string, now: string): number {
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  const base = Number(character?.age) || 30;
  const startYear = Number(String(START_TIME).slice(0, 4)) || 2026;
  const birth = character?.birth_year ? Number(character.birth_year) : startYear - base;
  const year = new Date(now).getUTCFullYear();
  return Number.isFinite(year) ? year - birth : base;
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
  return String(name ?? "").trim().split(/\s+/)[0] || "They";
}

/** Pronouns that follow the NPC's gender. */
type Pronouns = { sub: string; obj: string; pos: string; Sub: string; Obj: string; Pos: string };
function pronounsFor(gender: unknown): Pronouns {
  const female = String(gender ?? "").trim().toLowerCase() === "female";
  return female
    ? { sub: "she", obj: "her", pos: "her", Sub: "She", Obj: "Her", Pos: "Her" }
    : { sub: "he", obj: "him", pos: "his", Sub: "He", Obj: "Him", Pos: "His" };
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

/** Ring choices. The simple band is the base price; better rings cost more. */
export const RING_TIERS: { id: string; name: string; cost: number; affection: number; blurb: string }[] = [
  { id: "simple", name: "Simple gold band", cost: RING_COST, affection: 0, blurb: "A clean gold band. Small and honest." },
  { id: "classic", name: "Classic solitaire", cost: 250_000, affection: 3, blurb: "One neat stone that catches the light." },
  { id: "royal", name: "Royal diamond set", cost: 400_000, affection: 6, blurb: "A larger set with a matching band." },
];

/** The wedding planner choices. All are free; the wedding itself stays free. */
export const WEDDING_OUTFITS = [
  { id: "classic", name: "Classic suit", line: "in a dark tailored suit" },
  { id: "traditional", name: "Traditional agbada", line: "in a cream agbada and cap" },
  { id: "simple", name: "Simple smart-casual", line: "in a clean, simple outfit" },
];
export const VOW_STYLES = [
  { id: "memories", name: "Vows from your story" },
  { id: "traditional", name: "Classic vows" },
  { id: "funny", name: "Light and funny vows" },
];

/** Honeymoon trips. Optional, booked after the wedding. */
export const HONEYMOONS = [
  { id: "nairobi", name: "Nairobi long weekend", cost: 120_000, days: 3, line: "three days in Nairobi" },
  { id: "cape-town", name: "Cape Town escape", cost: 300_000, days: 5, line: "five days in Cape Town" },
  { id: "paris", name: "Paris dream trip", cost: 900_000, days: 7, line: "a week in Paris" },
];

/** Hangout ideas. A date night is one type of hangout. Small costs, real affection. */
export type DatePlace = {
  id: string;
  name: string;
  cost: number;
  affection: number;
  line: string;
  detail: string;
  kind: "date" | "hangout";
};

export const DATE_PLACES: DatePlace[] = [
  { id: "dinner", name: "Quiet dinner", cost: 20_000, affection: 4, line: "a quiet dinner at a small restaurant", detail: "A table for two at a quiet restaurant.", kind: "date" },
  { id: "cinema", name: "Cinema night", cost: 10_000, affection: 3, line: "a cinema night", detail: "Two tickets, popcorn and a late film.", kind: "date" },
  { id: "picnic", name: "Park picnic", cost: 5_000, affection: 3, line: "a picnic in the park", detail: "A blanket, fruit and an afternoon in the open air.", kind: "date" },
  { id: "safari", name: "Safari trip", cost: 45_000, affection: 6, line: "a trip to the safari park", detail: "A guided drive out to see the animals up close.", kind: "date" },
  { id: "theme-park", name: "Theme park visit", cost: 35_000, affection: 6, line: "a day at the theme park", detail: "Rides, games and sweet treats from morning to dusk.", kind: "date" },
  { id: "beach", name: "Beach day", cost: 15_000, affection: 4, line: "a day at the beach", detail: "Sand, shallow water and cold drinks under an umbrella.", kind: "date" },
  { id: "live-music", name: "Live music night", cost: 25_000, affection: 5, line: "a night of live music", detail: "A small band, good seats and a late finish.", kind: "date" },
  { id: "museum", name: "Museum date", cost: 8_000, affection: 3, line: "an afternoon at the museum", detail: "Old art, quiet halls and a slow walk through the city story.", kind: "date" },
  { id: "boat", name: "Boat ride", cost: 18_000, affection: 5, line: "a boat ride on the lagoon", detail: "A slow cruise with the wind and the city lights.", kind: "hangout" },
  { id: "cooking", name: "Cooking class", cost: 22_000, affection: 5, line: "a cooking class for two", detail: "One pot, two aprons and a meal you cook together.", kind: "date" },
];

/** Label for one hangout idea: a date night or a plain hangout. */
export function datePlaceLabel(place: { kind?: string }): string {
  return place.kind === "hangout" ? "Hangout" : "Date night";
}

/** One distinct scene URL for each hangout place. The URL carries the art version. */
const DATE_SCENE_BASE: Record<string, string> = {
  dinner: "/story-scenes/date-dinner.svg",
  cinema: "/story-scenes/date-cinema.svg",
  picnic: "/story-scenes/date-picnic.svg",
  safari: "/story-scenes/date-safari.svg",
  "theme-park": "/story-scenes/date-theme-park.svg",
  beach: "/story-scenes/date-beach.svg",
  "live-music": "/story-scenes/date-live-music.svg",
  museum: "/story-scenes/date-museum.svg",
  boat: "/story-scenes/date-boat.svg",
  cooking: "/story-scenes/date-cooking.svg",
};
export const DATE_SCENE: Record<string, string> = Object.fromEntries(
  Object.entries(DATE_SCENE_BASE).map(([id, path]) => [id, `${path}?v=${sceneVersion(`date-${id}`)}`]),
);

/** One picture per story: the scene with both people cut into it. */
export function storySceneUrl(scene: string, playerId: string, npcId?: string | null): string {
  const base = `/api/story-scene?scene=${encodeURIComponent(scene)}&player=${encodeURIComponent(playerId)}&v=${encodeURIComponent(sceneVersion(scene))}`;
  return npcId ? `${base}&npc=${encodeURIComponent(npcId)}` : base;
}

/** Rival suitor rules for Kemi when the player stalls after the gate. */
export const RIVAL_DELAY_DAYS = 14;
export const RIVAL_WAIT_DAYS = 21;
/** After a "not yet" answer a woman needs time before she hears another proposal. */
export const REJECTION_COOLDOWN_DAYS = 10;
/** An attached woman who can compromise needs deep trust and affection to say yes to a date. */
export const ATTACHED_MIN_TRUST = 65;
export const ATTACHED_MIN_AFFECTION = 65;
/** She leaves her partner for the player only after this much. */
export const LEAVE_MIN_TRUST = 75;
// Kept under the 79 affection cap for non-childhood friends with margin.
export const LEAVE_MIN_AFFECTION = 70;
export const LEAVE_MIN_DAYS = 45;
export const MAX_WEDDING_GUESTS = 6;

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

/** Code-named women who work the lounges. Business only, never romance. */
export const SEX_WORKERS = ["npc-sw-amber", "npc-sw-crystal", "npc-sw-sapphire"] as const;
export function isSexWorker(npcId: string): boolean {
  return (SEX_WORKERS as readonly string[]).includes(npcId);
}

/** Affection caps. Only a wife can reach 100. */
export const AFFECTION_CAP_OTHER = 79;
export const AFFECTION_CAP_FRIEND = 89;
export const AFFECTION_CAP_WIFE = 100;
/** Below this affection no one shows on the romance chart, not even old friends. */
export const ROMANCE_CHART_MIN = 65;
/** Divorce needs trust and affection at rock bottom, about 20. */
export const DIVORCE_LOW_BARS = 20;
/** A wife suggests divorce only after months of neglect. */
export const DIVORCE_NEGLECT_DAYS = 60;
/** How long a player's first divorce request counts as persistence. */
export const DIVORCE_PERSIST_DAYS = 14;
/** A declined divorce suggestion can return after this many days. */
export const DIVORCE_RETRY_DAYS = 30;
/** A divorced player waits this long before marrying again. */
export const REMARRIAGE_COOLDOWN_DAYS = 14;
/** After a divorce the ex-wife cannot be asked out again for this many days. */
export const EX_DATING_COOLDOWN_DAYS = 35;
/** During that cool-off her affection stays capped here. */
export const EX_WIFE_AFFECTION_CAP = 60;
/** A suitor comes for the ex-wife only after this many calendar months at least. */
export const SUITOR_MIN_MONTHS = 3;
/** The suitor month is worked out from her nature, never fixed to one date. */
export function suitorMonthsFor(npcId: string): number {
  return SUITOR_MIN_MONTHS + (profileFor(npcId).wish % 3);
}

const PRIVATE_NPCS = new Set(["npc-tosin-park"]);

/** True for a woman who likes her privacy and warms up slowly. */
export function likesPrivacy(npcId: string): boolean {
  if (PRIVATE_NPCS.has(npcId)) return true;
  const row = one("SELECT personality, bio FROM npcs WHERE id = ?", npcId);
  if (!row) return false;
  const text = `${String(row.personality ?? "")} ${String(row.bio ?? "")}`;
  return /\b(reserved|guarded|keeps? (?:her|his|their) (?:arrangements )?to (?:her|him|them)sel(?:f|ves)|keeps? (?:her|his) distance|private (?:person|woman|man|by nature|about))\b/i.test(text);
}

/** Days left in the ex-wife dating cool-off. Zero when she is not an ex-wife. */
export function exWifeCooldownLeft(playerId: string, npcId: string, now: string): number {
  const row = one(
    "SELECT divorced_at FROM courtships WHERE player_id = ? AND npc_id = ? AND divorced_at IS NOT NULL",
    playerId,
    npcId,
  );
  if (!row?.divorced_at) return 0;
  const since = daysBetween(String(row.divorced_at), now);
  return since >= EX_DATING_COOLDOWN_DAYS ? 0 : EX_DATING_COOLDOWN_DAYS - since;
}

/** Highest affection this woman can reach with the player right now. */
export function affectionCapFor(playerId: string, npcId: string): number {
  if (isSexWorker(npcId)) return 5;
  if (spouseNpcId(playerId) === npcId) return AFFECTION_CAP_WIFE;
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  if (exWifeCooldownLeft(playerId, npcId, now) > 0) return EX_WIFE_AFFECTION_CAP;
  if (isOldFriend(npcId)) return AFFECTION_CAP_FRIEND;
  return AFFECTION_CAP_OTHER;
}

/**
 * The one writer for affection gains. Consistency across days matters most:
 * each day has a small gain limit, and a streak slowly raises that limit.
 * Affection is always clamped to the woman's cap.
 */
export function applyAffectionChange(playerId: string, npcId: string, rawDelta: number, now: string, opts?: { full?: boolean }): number {
  const row = one(
    "SELECT affection, affection_day, affection_today, affection_streak, affection_days FROM relationships WHERE player_id = ? AND npc_id = ?",
    playerId,
    npcId,
  );
  if (!row) return 0;
  const cap = affectionCapFor(playerId, npcId);
  const current = Number(row.affection ?? 0);
  const delta = Math.trunc(Number(rawDelta) || 0);
  const day = String(now).slice(0, 10);
  const lastDay = row.affection_day ? String(row.affection_day) : null;
  const yesterday = new Date(Date.parse(`${day}T00:00:00.000Z`) - 86_400_000).toISOString().slice(0, 10);
  let today = lastDay === day ? Number(row.affection_today ?? 0) : 0;
  let streak = Number(row.affection_streak ?? 0);
  let days = Number(row.affection_days ?? 0);
  if (delta > 0) {
    if (lastDay !== day) {
      streak = lastDay === yesterday ? streak + 1 : 1;
      days += 1;
    }
    const base = isOldFriend(npcId) ? 3 : likesPrivacy(npcId) ? 1 : 2;
    const dailyLimit = base + Math.min(3, Math.floor(streak / 3));
    const room = opts?.full ? cap : Math.max(0, dailyLimit - today);
    const gain = Math.max(0, Math.min(delta, room));
    const next = Math.min(cap, current + gain);
    today += Math.max(0, next - current);
    run(
      "UPDATE relationships SET affection = ?, affection_day = ?, affection_today = ?, affection_streak = ?, affection_days = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?",
      next,
      day,
      today,
      streak,
      days,
      now,
      playerId,
      npcId,
    );
    return next;
  }
  const next = delta < 0 ? Math.max(0, Math.min(cap, current + delta)) : Math.min(cap, current);
  if (next !== current) {
    run("UPDATE relationships SET affection = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?", next, now, playerId, npcId);
  }
  return next;
}

/** Pull any over-cap affection down to the current cap. */
export function enforceAffectionCaps(playerId: string): void {
  const spouse = spouseNpcId(playerId);
  const rows = many("SELECT npc_id, affection FROM relationships WHERE player_id = ?", playerId);
  for (const row of rows) {
    const id = String(row.npc_id);
    const cap = isSexWorker(id) ? 5 : id === spouse ? AFFECTION_CAP_WIFE : isOldFriend(id) ? AFFECTION_CAP_FRIEND : AFFECTION_CAP_OTHER;
    if (Number(row.affection ?? 0) > cap) {
      run("UPDATE relationships SET affection = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?", cap, String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME), playerId, id);
    }
  }
}

// ---------------------------------------------------------------------------
// Not every woman is single. Some are married or engaged and will not look at
// anyone else. A few can compromise, and later choose the player over their
// partner. The status is per player: leaving a partner is saved on the
// courtship row, never on the shared NPC row.
// ---------------------------------------------------------------------------

type CommitmentStatus = "married" | "engaged" | "dating" | "separated";
export interface Commitment {
  partner: string;
  status: CommitmentStatus;
  compromise: boolean;
}

// Named relationships for the women the player can meet.
const COMMITTED_WOMEN: Record<string, Commitment> = {
  "npc-zainab": { partner: "Tunde Bakare", status: "engaged", compromise: false },
  "npc-ifeoma": { partner: "Chuka Eze", status: "married", compromise: false },
  "npc-teacher-amaka": { partner: "Emeka Okafor", status: "married", compromise: false },
  "npc-adaeze": { partner: "Chinedu Nwosu", status: "separated", compromise: true },
  "npc-ngozi": { partner: "Femi Balogun", status: "dating", compromise: true },
};

/** A woman's existing tie, from the named list or a seeded NPC spouse. */
export function commitmentFor(npcId: string): Commitment | null {
  const known = COMMITTED_WOMEN[npcId];
  if (known) return known;
  const row = one(
    "SELECT s.name AS name FROM npcs n JOIN npcs s ON s.id = n.spouse_id WHERE n.id = ? AND n.spouse_id IS NOT NULL AND n.spouse_id != '' AND s.death_date IS NULL",
    npcId,
  );
  if (row) return { partner: String(row.name), status: "married", compromise: false };
  return null;
}

function commitLine(c: Commitment): string {
  if (c.status === "separated") return `married but separated from ${c.partner}`;
  if (c.status === "engaged") return `engaged to ${c.partner}`;
  if (c.status === "dating") return `in a relationship with ${c.partner}`;
  return `married to ${c.partner}`;
}

export type Availability = "single" | "attached-open" | "attached-closed" | "chosen" | "taken";
export interface AvailabilityInfo {
  availability: Availability;
  partner: string | null;
  status: string | null;
  canCompromise: boolean;
}

/** Who this woman is to the player right now: single, attached, or already chosen. */
export function availabilityFor(playerId: string, npcId: string): AvailabilityInfo {
  const c = courtshipRow(playerId, npcId);
  if (c?.rival_accepted_at) {
    return { availability: "taken", partner: c.rival_name ? String(c.rival_name) : "another man", status: "engaged", canCompromise: false };
  }
  const commit = commitmentFor(npcId);
  if (!commit) return { availability: "single", partner: null, status: null, canCompromise: false };
  if (c?.partner_left_at) return { availability: "chosen", partner: null, status: "chose you", canCompromise: false };
  return {
    availability: commit.compromise ? "attached-open" : "attached-closed",
    partner: commit.partner,
    status: commit.status,
    canCompromise: commit.compromise,
  };
}

const RIVAL_NAMES = ["Thomas Adeyemi", "Chuka Nwosu", "Ibrahim Salami", "Segun Ojo"];
function rivalNameFor(playerId: string): string {
  let hash = 0;
  for (const ch of playerId) hash = (hash * 31 + ch.charCodeAt(0)) % 1000003;
  return RIVAL_NAMES[hash % RIVAL_NAMES.length];
}

function ringFor(ringId: unknown) {
  return RING_TIERS.find((r) => r.id === String(ringId ?? "")) ?? RING_TIERS[0];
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
export function resetRomance(playerId: string): void {
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  // Reset every non-married courtship back to a clean friend state. Marriages stay.
  const rows = many("SELECT id, npc_id, stage FROM courtships WHERE player_id = ?", playerId);
  for (const row of rows) {
    if (String(row.stage) === "married") continue;
    run(
      `UPDATE courtships SET stage = 'friend', started_at = NULL, engaged_at = NULL, proposed_at = NULL, proposed_by = NULL,
         ring_paid = 0, ring_id = NULL, rejected_at = NULL, rival_at = NULL, rival_name = NULL, rival_accepted_at = NULL,
         partner_left_at = NULL, last_interaction_at = ?, updated_at = ? WHERE id = ?`,
      now,
      now,
      row.id,
    );
    run(
      "UPDATE relationships SET kind = 'friend', phone_shared = 0, summary = NULL, updated_at = ?, last_interaction_at = ? WHERE player_id = ? AND npc_id = ?",
      now,
      now,
      playerId,
      row.npc_id,
    );
  }
  // Clear intimacy history and suspicion clues.
  run("DELETE FROM tango_memory WHERE player_id = ?", playerId);
  run("DELETE FROM memories WHERE player_id = ? AND memory_type = 'suspicion'", playerId);
  // Strangers and distant contacts stop below a real romance.
  const rels = many("SELECT npc_id FROM relationships WHERE player_id = ?", playerId);
  for (const r of rels) {
    const nid = String(r.npc_id);
    if (isOldFriend(nid)) continue;
    const rel = one("SELECT affection FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, nid);
    const capped = Math.min(Number(rel?.affection ?? 0), AFFECTION_CAP_OTHER);
    run("UPDATE relationships SET affection = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?", capped, now, playerId, nid);
  }
  run("UPDATE characters SET romance_reset_v2 = 1 WHERE player_id = ?", playerId);
}

export function ensureCourtships(playerId: string): void {
  // One-time romance reset after the rework: wipe test dating state, keep marriages.
  const flag = one("SELECT romance_reset_v2 FROM characters WHERE player_id = ?", playerId);
  if (Number(flag?.romance_reset_v2 ?? 0) !== 1) {
    try {
      resetRomance(playerId);
    } catch {
      // ignore
    }
    run("UPDATE characters SET romance_reset_v2 = 1 WHERE player_id = ?", playerId);
  }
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
  celebrateAnniversary(playerId, npcId, now);
}

/** Time spent together on the anniversary day makes it a happy one. */
function celebrateAnniversary(playerId: string, npcId: string, now: string): void {
  if (spouseNpcId(playerId) !== npcId) return;
  const today = String(now).slice(0, 10);
  const row = one(
    "SELECT id, at FROM romance_schedule WHERE player_id = ? AND kind = 'anniversary' AND npc_id = ? AND status = 'due' ORDER BY at DESC LIMIT 1",
    playerId,
    npcId,
  );
  if (!row || String(row.at).slice(0, 10) !== today) return;
  run("UPDATE romance_schedule SET status = 'celebrated', updated_at = ? WHERE id = ?", now, row.id);
  applyAffectionChange(playerId, npcId, 4, now);
  run(
    "UPDATE relationships SET trust = MIN(100, trust + 1), updated_at = ? WHERE player_id = ? AND npc_id = ?",
    now,
    playerId,
    npcId,
  );
  const npc = one("SELECT name FROM npcs WHERE id = ?", npcId);
  const name = String(npc?.name ?? "They");
  const first = firstName(name);
  remember(playerId, npcId, `You celebrated your anniversary with the player. It was a happy day.`, 7, now);
  gameHooks().notify(
    playerId,
    "messages",
    "Anniversary celebrated",
    `You and ${first} celebrated your anniversary. Affection rose.`,
    null,
    { sender: name, action: "/life?focus=family" },
  );
  gameHooks().recordEvent(playerId, "romance.anniversary_celebrated", { npcId }, "player_action");
}

/** One shared writer for romance memories. */
function remember(playerId: string, npcId: string, summary: string, importance: number, now: string, type = "romance"): void {
  run(
    `INSERT INTO memories (id, player_id, npc_id, event_id, memory_type, summary, importance, created_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?, ?)`,
    randomUUID(),
    playerId,
    npcId,
    type,
    summary,
    importance,
    now,
  );
}

interface DateStory {
  lines: string[];
  reactions: string[];
  summary: string;
  memory: string;
}

/** A detailed date write-up. The beats depend on the place, the NPC and the bars. */
function buildDateStory(
  place: (typeof DATE_PLACES)[number],
  npc: { name?: unknown; gender?: unknown; personality?: unknown },
  bars: { trust: number; respect: number; affection: number; loyalty: number },
  at: string,
): DateStory {
  const first = firstName(npc.name);
  const P = pronounsFor(npc.gender);
  const person = String(npc.personality ?? "").toLowerCase();
  const privatePerson = /reserved|private|guarded|quiet|shy/.test(person);
  const playful = /bubbly|chatty|bright|warm|funny|optimistic|street-smart|cheerful/.test(person);
  const sharp = /sharp|direct|blunt|focused|competitive|practical|brisk/.test(person);
  const close = bars.affection >= 70;
  const steady = bars.trust >= 60;
  const fill = (text: string) =>
    text
      .replace(/\{name\}/g, first)
      .replace(/\{sub\}/g, P.sub)
      .replace(/\{obj\}/g, P.obj)
      .replace(/\{pos\}/g, P.pos);

  const beats: Record<string, { arrive: string; middle: string; snag: string; quote: string; close: string }> = {
    dinner: {
      arrive: "The table was small and the light was low. {name} arrived a few minutes early and chose the seat by the window.",
      middle: "You shared pepper soup and grilled fish. {name} told a story about work and leaned in so you could hear it over the room.",
      snag: "The kitchen was slow, so the first dish came late.",
      quote: "I am glad you chose this place. It feels quiet.",
      close: "You walked {obj} to the gate and waited until {sub} was safely inside.",
    },
    cinema: {
      arrive: "You bought two tickets and a box of popcorn. {name} argued about the row and won.",
      middle: "Halfway through the film, {name} gasped at a twist and reached for your arm without looking.",
      snag: "The projector flickered twice and the sound dipped.",
      quote: "I did not see that ending coming. Did you?",
      close: "You stayed to read the credits together while the lights came up.",
    },
    picnic: {
      arrive: "You spread a blanket under a shade tree in the park. {name} brought fruit and a small flask of juice.",
      middle: "A group of children ran past chasing a ball. {name} laughed and passed you the last mango slice.",
      snag: "A light breeze blew dust over the blanket.",
      quote: "This is simple, but I like it more than a loud party.",
      close: "You packed the basket together and walked slowly to the park gate.",
    },
    safari: {
      arrive: "The guide drove you out at first light. {name} took the window seat and held the rail tight.",
      middle: "A herd of elephants crossed the track. {name} went quiet, then whispered that it was worth the early start.",
      snag: "The track was dusty and the first viewing point was crowded.",
      quote: "I have lived here all my life and never seen anything like this.",
      close: "On the drive back, {name} kept checking the photos and smiling.",
    },
    "theme-park": {
      arrive: "You reached the gate early. {name} picked the biggest ride first and pulled you toward the queue.",
      middle: "On the tall ride, {name} shouted louder than anyone. Afterward you shared sweet treats on a bench.",
      snag: "One ride closed for repairs and the queue for another was long.",
      quote: "Let us do that again before we leave. I am not scared.",
      close: "You left at dusk with tired feet and a small prize {name} won at a game.",
    },
    beach: {
      arrive: "You found a spot under an umbrella. {name} kicked off sandals and walked toward the water.",
      middle: "You waded in to your knees and raced small waves back to the sand. Cold drinks tasted better after.",
      snag: "Salt spray got into the bag and the towels were damp.",
      quote: "I needed a day like this. Work has been too loud.",
      close: "You watched the sun drop and shook the sand from your shoes together.",
    },
    "live-music": {
      arrive: "A small band was tuning up on a low stage. {name} found seats near the front.",
      middle: "The drummer started a fast rhythm and {name} tapped the beat on the table, laughing when you missed it.",
      snag: "The first song was too loud for the room and the speaker buzzed.",
      quote: "That second song is going to stay in my head all week.",
      close: "You stayed for the last set and left when the band packed up.",
    },
    museum: {
      arrive: "The halls were cool and quiet. {name} read every small label and stopped at the old city maps.",
      middle: "You found a painted drum and a photo of Lekota before the towers. {name} told you which street was still the same.",
      snag: "One gallery was closed for cleaning.",
      quote: "I like seeing how the city used to look. It makes all this feel new.",
      close: "You walked out through the gift shop, and {name} bought a small postcard.",
    },
    boat: {
      arrive: "The boat rocked gently at the jetty. {name} took a seat near the rail and watched the water.",
      middle: "You passed under the bridge as the city lights came on. {name} pointed at the buildings and named the ones {sub} liked.",
      snag: "The engine sputtered once before the captain restarted it.",
      quote: "The city looks kinder from the water, does it not?",
      close: "At the jetty, {name} held your arm for balance and did not let go at once.",
    },
    cooking: {
      arrive: "You tied on two aprons. {name} read the recipe aloud and put you in charge of the chopping.",
      middle: "The pot bubbled while you argued about salt. {name} tasted the stew and gave a slow, pleased nod.",
      snag: "A little spice fell in by mistake, so the dish turned out hotter than planned.",
      quote: "We should cook like this at home. I will not do the dishes though.",
      close: "You ate what you cooked at a small table, both a little proud of it.",
    },
  };
  const b = beats[place.id] ?? beats.dinner;
  const personalityLine = privatePerson
    ? `At first ${first} kept ${P.pos} guard up and answered in short lines.`
    : playful
      ? `${first} kept the talk light and teased you about small things.`
      : sharp
        ? `${first} noticed every detail and asked you straight questions.`
        : `${first} was easy company and talked freely about ${P.pos} day.`;
  const repair = steady
    ? `You both laughed it off, and the mood settled again. ${first} seemed glad you did not let it spoil the evening.`
    : `For a moment the mood dipped. You kept calm, and ${first} let it pass.`;
  const warm = close
    ? `When the evening slowed, ${first} stayed close and said ${P.sub} did not want the night to end.`
    : `By the end ${first} smiled more easily and said ${P.sub} was glad ${P.sub} came.`;
  const lines = [
    `You met ${first} for ${place.name.toLowerCase()} on ${shortDate(at)}. ${place.detail}`,
    fill(b.arrive),
    personalityLine,
    fill(b.middle),
    `A small snag: ${fill(b.snag)} ${repair}`,
    warm,
    `"${fill(b.quote)}" ${first} said.`,
    fill(b.close),
  ];
  const reactions = [
    `${first}'s affection rose by ${place.affection}.`,
    steady ? `${first} trusts you a little more now.` : `${first} is still learning how steady you are.`,
    close ? `${first} felt close to you and would go again.` : `${first} enjoyed the night and would go again.`,
  ];
  const summary = `You had ${place.line} with the player at ${place.name}. ${fill(b.middle)} ${close ? "You felt close to the player." : "You enjoyed it and felt more at ease."}`;
  const memory = `You went on ${place.name.toLowerCase()} with the player on ${shortDate(at)} (${place.line}). ${fill(b.arrive)} ${fill(b.middle)} ${close ? "You felt warm and close to the player." : "You felt happy and more at ease with the player."}`;
  return { lines, reactions, summary, memory };
}

/** Apply small, bounded relationship bar changes from a story event. */
function bumpBars(
  playerId: string,
  npcId: string,
  d: { trust?: number; respect?: number; loyalty?: number; affection?: number },
  now: string,
): void {
  run(
    `UPDATE relationships SET trust = MAX(0, MIN(100, trust + ?)), respect = MAX(0, MIN(100, respect + ?)),
       loyalty = MAX(0, MIN(100, loyalty + ?)), affection = MAX(0, MIN(100, affection + ?)), updated_at = ?
     WHERE player_id = ? AND npc_id = ?`,
    d.trust ?? 0,
    d.respect ?? 0,
    d.loyalty ?? 0,
    d.affection ?? 0,
    now,
    playerId,
    npcId,
  );
}

// ---------------------------------------------------------------------------
// Intimacy: one place for flirting, affection and Tango
// ---------------------------------------------------------------------------

export const TANGO_MAX_PER_DAY = 2;
/** Flexible weekly rhythm: about twice a week, up to four times in seven days. */
export const TANGO_MAX_PER_WEEK = 4;
export const TANGO_WEEKLY_TARGET = 2;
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
  return /\b(?:tango|intimacy)(?:s|ing)?\b/.test(text) || /\b(?:sex|make love|lovemaking|sleep together)\b/.test(text);
}
export function isIntimateAction(kind: unknown, label: unknown): boolean {
  const text = `${String(kind ?? "")} ${String(label ?? "")}`.replace(/_/g, " ").toLowerCase();
  return (
    isTangoAction(kind, label) ||
    /\b(?:kiss|kisses|kissing|hug|hugs|hugging|cuddle|cuddles|cuddling|massage|massaging|intimate|intimacy|romance|romantic|bed|bedroom|make out|snuggle|foreplay)\b/.test(text)
  );
}
export function isFlirtAction(kind: unknown, label: unknown): boolean {
  const text = `${String(kind ?? "")} ${String(label ?? "")}`.replace(/_/g, " ").toLowerCase();
  return /\b(?:flirt|flirting|tease|teasing|sweet talk|compliment|wink)\b/.test(text);
}

/**
 * Tango history for one pair: a flexible weekly rhythm. About twice a week is
 * the normal pace, with room for up to four times in any seven days and at
 * most twice in one day. Consecutive days are fine.
 */
export function tangoStateFor(playerId: string, npcId: string, now: string) {
  const rows = many(
    "SELECT happened_at FROM tango_memory WHERE player_id = ? AND npc_id = ? ORDER BY happened_at DESC LIMIT 16",
    playerId,
    npcId,
  );
  const today = String(now).slice(0, 10);
  const nowMs = Date.parse(now);
  const weekMs = 7 * 86_400_000;
  const todayCount = rows.filter((r) => String(r.happened_at).slice(0, 10) === today).length;
  const weekCount = rows.filter((r) => {
    const at = Date.parse(String(r.happened_at));
    return Number.isFinite(at) && Number.isFinite(nowMs) && at <= nowMs && nowMs - at < weekMs;
  }).length;
  const last = rows[0] ? String(rows[0].happened_at) : null;
  const lastDay = last ? last.slice(0, 10) : null;
  const allowed = todayCount < TANGO_MAX_PER_DAY && weekCount < TANGO_MAX_PER_WEEK;
  return {
    allowed,
    todayCount,
    weekCount,
    lastDay,
    maxPerDay: TANGO_MAX_PER_DAY,
    maxPerWeek: TANGO_MAX_PER_WEEK,
    weeklyTarget: TANGO_WEEKLY_TARGET,
  };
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
  const npcRow = one("SELECT name, gender FROM npcs WHERE id = ?", npcId);
  const P = pronounsFor(npcRow?.gender);
  const affection = Number(rel?.affection ?? 0);
  const stage = stageFor(playerId, npcId);
  const tango = isTangoAction(kind, label);
  const intimate = isIntimateAction(kind, label);
  const flirt = isFlirtAction(kind, label);
  if (!tango && !intimate && !flirt) return { allowed: true, reason: null, stage, affection };
  // Lounge workers take paid clients at the Ivory Lounge at night. They skip the
  // dating and affection path. Intimacy still has its own daily limits.
  if (isSexWorker(npcId)) {
    const place = locationId ? String(locationId) : null;
    if (flirt && !intimate) {
      return { allowed: false, reason: `${P.Sub} is business only. ${P.Sub} does not take love talk.`, stage, affection };
    }
    if (place !== "ivory-lounge") {
      return { allowed: false, reason: `${P.Sub} only takes clients at the Ivory Lounge at night.`, stage, affection };
    }
    const hour = new Date(now).getUTCHours();
    if (hour < 19 || hour >= 24) {
      return { allowed: false, reason: `${P.Sub} only works at the Ivory Lounge from 19:00 to 24:00.`, stage, affection };
    }
    if (tango && !tangoStateFor(playerId, npcId, now).allowed) {
      return { allowed: false, reason: "Intimacy can happen up to 4 times in 7 game days (about twice a week) and at most 2 times in one day.", stage, affection };
    }
    return { allowed: true, reason: null, stage, affection };
  }
  const dating = stage === "dating" || stage === "engaged" || stage === "married";
  const privatePerson = likesPrivacy(npcId);
  if (tango) {
    if (!dating) return { allowed: false, reason: "You are only friends. Tango needs dating first.", stage, affection };
    const tangoMin = privatePerson ? 75 : 70;
    if (affection < tangoMin) return { allowed: false, reason: `${P.Sub} is not ready for intimacy yet. Build more affection first.`, stage, affection };
    if (heavilyPregnant(playerId, npcId)) return { allowed: false, reason: `${P.Sub} is too far along in pregnancy for Tango.`, stage, affection };
    const home = playerHomeLocationId(playerId);
    const place = locationId ? String(locationId) : null;
    if (!home || place !== home) return { allowed: false, reason: "Intimacy belongs at home, in private.", stage, affection };
    if (!tangoStateFor(playerId, npcId, now).allowed) {
      return { allowed: false, reason: "Intimacy can happen up to 4 times in 7 game days (about twice a week) and at most 2 times in one day.", stage, affection };
    }
    return { allowed: true, reason: null, stage, affection };
  }
  if (flirt && !intimate) {
    // Only the three old friends take love talk for free. Everyone else needs
    // real affection before she lets it in.
    if (!isOldFriend(npcId) && affection < 50) {
      return { allowed: false, reason: `${P.Sub} is not open to that talk yet. Build affection first.`, stage, affection };
    }
    return { allowed: true, reason: null, stage, affection };
  }
  if (!dating) return { allowed: false, reason: "You are only friends. You can flirt, but not more yet.", stage, affection };
  const intimateMin = privatePerson ? 70 : 60;
  if (intimate && affection < intimateMin) return { allowed: false, reason: `${P.Sub} is not ready for that yet. Build more affection first.`, stage, affection };
  if (intimate && privatePerson) {
    const home = playerHomeLocationId(playerId);
    const place = locationId ? String(locationId) : null;
    if (!home || place !== home) {
      return { allowed: false, reason: `${P.Sub} likes ${P.pos} privacy. ${P.Sub} will not be that close in public.`, stage, affection };
    }
  }
  if (intimate && heavilyPregnant(playerId, npcId)) return { allowed: false, reason: `${P.Sub} is too far along in pregnancy for that.`, stage, affection };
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
  const P = pronounsFor(npc.gender);
  const first = firstName(npc.name);
  if (npc.death_date) return `${first} is no longer here.`;
  if (String(npc.gender ?? "") !== "female") return "You can only ask a woman out here.";
  if (Number(npc.age ?? 0) < 21) return `${first} is too young for courtship.`;
  if (Number(npc.extra ?? 0) === 1) return `${first} is only passing through. Not a person you can date.`;
  const rel = one("SELECT kind FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  if (!rel) return `You do not know ${first} yet. Meet ${P.obj} first.`;
  if (["family", "mother", "father", "sibling", "daughter", "son"].includes(String(rel.kind ?? ""))) {
    return `That is family. You cannot ask ${first} out.`;
  }
  // An ex-wife cannot be dated at once. She needs the full cool-off first.
  const coolLeft = exWifeCooldownLeft(playerId, npcId, now);
  if (coolLeft > 0) {
    return `You divorced ${first}. The cool-off is ${EX_DATING_COOLDOWN_DAYS} days. You can ask ${P.obj} out again in ${coolLeft} game day${coolLeft === 1 ? "" : "s"}.`;
  }
  if (spouseNpcId(playerId)) return "You are married.";
  if (fianceOf(playerId)) return "You are engaged. Settle the wedding first.";
  const avail = availabilityFor(playerId, npcId);
  if (avail.availability === "taken") return `${first} is engaged to ${avail.partner}. ${P.Sub} will not date you.`;
  if (avail.availability === "attached-closed") {
    const commit = commitmentFor(npcId)!;
    return `${first} is ${commitLine(commit)}. ${P.Sub} will not date anyone else.`;
  }
  const stage = stageFor(playerId, npcId);
  if (stage !== "friend") return stage === "dating" ? `You are already dating ${firstName(npc.name)}.` : `${firstName(npc.name)} is already past this step with you.`;
  const p = profileFor(npcId);
  const b = barsFor(playerId, npcId);
  if (avail.availability === "attached-open") {
    const commit = commitmentFor(npcId)!;
    if (b.trust < ATTACHED_MIN_TRUST || b.affection < ATTACHED_MIN_AFFECTION) {
      return `${first} is ${commitLine(commit)}. ${P.Sub} can compromise, but only for someone ${P.sub} trusts deeply. ${P.Sub} needs trust ${ATTACHED_MIN_TRUST} and affection ${ATTACHED_MIN_AFFECTION}.`;
    }
  }
  const privatePerson = likesPrivacy(npcId);
  const herAge = Number(npc.age ?? 0);
  const myAge = playerAgeFor(playerId, now);
  const olderBy = herAge > myAge ? herAge - myAge : 0;
  // In Lekota men are usually older. An older woman takes longer to agree.
  const ageTrust = Math.min(10, olderBy * 2);
  const ageAffection = Math.min(12, olderBy * 3);
  const needTrust = p.askTrust + (privatePerson ? 5 : 0) + ageTrust;
  const needAffection = p.askAffection + (privatePerson ? 10 : 0) + ageAffection;
  if (b.trust < needTrust || b.respect < p.askRespect || b.affection < needAffection) {
    return `${first} is not ready to date you yet. ${P.Sub} needs more trust (${needTrust}) and affection (${needAffection}).${privatePerson ? ` ${P.Sub} likes ${P.pos} privacy and warms up slowly.` : ""}${olderBy > 0 ? ` ${P.Sub} is ${olderBy} year${olderBy === 1 ? "" : "s"} older than you, and ${P.sub} is careful about age.` : ""}`;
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
  const quiet = courtshipRow(playerId, npcId);
  const extra =
    npcId === "npc-kemi"
      ? " Kemi smiles. \"You took your time. I hope you mean it.\""
      : quiet && quiet.started_at === now && commitmentFor(npcId)
        ? ` ${name} says yes, but asks you to keep it quiet for now.`
        : "";
  gameHooks().recordEvent(playerId, "romance.dating", { npcId }, "player_action");
  return { message: `${name} says yes. You are now dating.${extra}` };
}

function proposalBlock(playerId: string, courtship: Row, now: string): string | null {
  const npcId = String(courtship.npc_id);
  const npc = one("SELECT name, gender, death_date FROM npcs WHERE id = ?", npcId);
  const P = pronounsFor(npc?.gender);
  if (!npc || npc.death_date) return `${firstName(npc?.name)} is no longer here.`;
  if (!romanceGateOpen(now)) {
    return `You can propose after three game months, from ${shortDate(ROMANCE_GATE_AT)}.`;
  }
  if (courtship.divorced_at) {
    const sinceDivorce = daysBetween(String(courtship.divorced_at), now);
    if (sinceDivorce < REMARRIAGE_COOLDOWN_DAYS) {
      const left = REMARRIAGE_COOLDOWN_DAYS - sinceDivorce;
      return `You are still in the ${REMARRIAGE_COOLDOWN_DAYS}-day remarriage cool-off after your divorce. You can marry again in ${left} game day${left === 1 ? "" : "s"}.`;
    }
  }
  const p = profileFor(npcId);
  const b = barsFor(playerId, npcId);
  const first = firstName(npc?.name);
  const datingDays = daysBetween(String(courtship.started_at ?? now), now);
  if (courtship.rejected_at) {
    const sinceNo = daysBetween(String(courtship.rejected_at), now);
    if (sinceNo < REJECTION_COOLDOWN_DAYS) {
      const left = REJECTION_COOLDOWN_DAYS - sinceNo;
      return `${first} needs time after you said not yet. Try again in ${left} game day${left === 1 ? "" : "s"}.`;
    }
  }
  if (courtship.rival_accepted_at) return `${first} is engaged to someone else now.`;
  const commit = commitmentFor(npcId);
  if (commit && !courtship.partner_left_at) {
    if (!commit.compromise) return `${first} is ${commitLine(commit)}. ${P.Sub} will not marry you.`;
    const ready = b.trust >= LEAVE_MIN_TRUST && b.affection >= LEAVE_MIN_AFFECTION && datingDays >= LEAVE_MIN_DAYS;
    if (!ready) {
      return `${first} is ${commitLine(commit)}. ${P.Sub} will not marry you while that is true. ${P.Sub} needs trust ${LEAVE_MIN_TRUST}, affection ${LEAVE_MIN_AFFECTION} and ${LEAVE_MIN_DAYS} days of dating to choose you.`;
    }
  }
  if (datingDays < p.minDatingDays) {
    return `${first} wants at least ${p.minDatingDays} days of dating first. You have dated ${datingDays} day${datingDays === 1 ? "" : "s"}.`;
  }
  if (b.trust < p.yesTrust || b.respect < p.yesRespect || b.affection < p.yesAffection) {
    return `${first} is not ready to say yes. ${P.Sub} needs trust ${p.yesTrust}, respect ${p.yesRespect} and affection ${p.yesAffection}.`;
  }
  return null;
}

/** True when an attached woman who can compromise is ready to leave her partner. */
function canChoosePlayer(playerId: string, courtship: Row, now: string): boolean {
  const commit = commitmentFor(String(courtship.npc_id));
  if (!commit || !commit.compromise) return false;
  if (courtship.partner_left_at || courtship.rival_accepted_at) return false;
  if (String(courtship.stage) !== "dating") return false;
  const b = barsFor(playerId, String(courtship.npc_id));
  const datingDays = daysBetween(String(courtship.started_at ?? now), now);
  return b.trust >= LEAVE_MIN_TRUST && b.affection >= LEAVE_MIN_AFFECTION && datingDays >= LEAVE_MIN_DAYS;
}

/** An attached woman who can compromise ends her own relationship for the player. */
function maybeChoosePlayer(playerId: string, npcId: string, now: string): boolean {
  const row = courtshipRow(playerId, npcId);
  if (!row || !canChoosePlayer(playerId, row, now)) return false;
  const commit = commitmentFor(npcId)!;
  run("UPDATE courtships SET partner_left_at = ?, updated_at = ? WHERE id = ?", now, now, row.id);
  const npc = one("SELECT name, gender FROM npcs WHERE id = ?", npcId);
  const P = pronounsFor(npc?.gender);
  const name = String(npc?.name ?? "They");
  const first = firstName(name);
  remember(playerId, npcId, `You ended things with ${commit.partner} for the player. You chose the player.`, 8, now);
  gameHooks().notify(
    playerId,
    "messages",
    `${first} chose you`,
    `${first} ended things with ${commit.partner}. ${P.Sub} is free to build a life with you.`,
    null,
    { sender: name, action: "/life?focus=family", priority: "high" },
  );
  gameHooks().recordEvent(playerId, "romance.partner_left", { npcId, partner: commit.partner }, "simulation");
  return true;
}

function engage(playerId: string, npcId: string, now: string, byPlayer: boolean, rawRingId?: unknown): { message: string } {
  const npc = one("SELECT name, gender, death_date FROM npcs WHERE id = ?", npcId);
  if (!npc || npc.death_date) throw new RuleError(`${firstName(npc?.name)} is no longer here.`);
  const P = pronounsFor(npc.gender);
  const ring = ringFor(rawRingId);
  if (!gameHooks().charge(playerId, ring.cost, "romance", `Engagement ring - ${npc.name}`, now)) {
    throw new RuleError(`A ring costs ${money(ring.cost)}. Your wallet is short.`);
  }
  run(
    `UPDATE courtships SET stage = 'engaged', engaged_at = ?, proposed_at = COALESCE(proposed_at, ?), proposed_by = COALESCE(proposed_by, ?),
       ring_paid = ring_paid + ?, ring_id = ?, rejected_at = NULL, rival_at = NULL, rival_name = NULL, rival_accepted_at = NULL,
       prenup_signed_at = COALESCE(prenup_signed_at, ?), last_interaction_at = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?`,
    now,
    now,
    byPlayer ? "player" : "npc",
    ring.cost,
    ring.id,
    now,
    now,
    now,
    playerId,
    npcId,
  );
  if (ring.affection > 0) {
    applyAffectionChange(playerId, npcId, ring.affection, now);
  }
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
    `${P.Sub} said yes. The ${ring.name} cost ${money(ring.cost)}. Open Life to plan the wedding. The wedding is free.`,
    null,
    { sender: String(npc.name), action: "/life?focus=family", priority: "high" },
  );
  return {
    message: `${npc.name} said yes. You are engaged. The ring cost ${money(ring.cost)}. Plan the wedding from Life.`,
  };
}

/** Propose to the woman you are dating. Needs the 3-month gate, her bars and the ring cost. */
export function propose(playerId: string, rawNpcId: unknown, nowArg?: string, rawRingId?: unknown): { message: string } {
  const npcId = String(rawNpcId ?? "");
  if (!npcId) throw new RuleError("Choose your partner.");
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const courtship = courtshipRow(playerId, npcId);
  const partner = one("SELECT name, gender FROM npcs WHERE id = ?", npcId);
  const P = pronounsFor(partner?.gender);
  const partnerFirst = firstName(partner?.name);
  if (!courtship) throw new RuleError(`You do not know ${partnerFirst}.`);
  if (spouseNpcId(playerId)) throw new RuleError("You are already married.");
  if (fianceOf(playerId)) throw new RuleError("You are already engaged.");
  if (String(courtship.stage) !== "dating") {
    throw new RuleError(
      String(courtship.stage) === "friend"
        ? `You are only friends. Ask ${partnerFirst} out and date first.`
        : `You are already past this step with ${partnerFirst}.`,
    );
  }
  // An attached woman who can compromise may leave her partner now.
  maybeChoosePlayer(playerId, npcId, now);
  const fresh = courtshipRow(playerId, npcId) ?? courtship;
  const block = proposalBlock(playerId, fresh, now);
  if (block) throw new RuleError(block);
  return engage(playerId, npcId, now, true, rawRingId);
}

/** Answer a proposal she made (Kemi may propose after the gate). */
export function answerProposal(playerId: string, rawNpcId: unknown, accept: unknown, nowArg?: string, rawRingId?: unknown): { message: string } {
  const npcId = String(rawNpcId ?? "");
  if (!npcId) throw new RuleError("Choose the proposal.");
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const courtship = courtshipRow(playerId, npcId);
  const npc = one("SELECT name, gender FROM npcs WHERE id = ?", npcId);
  const P = pronounsFor(npc?.gender);
  if (!courtship || !npc || String(courtship.stage) !== "dating" || !courtship.proposed_at || String(courtship.proposed_by) !== "npc") {
    throw new RuleError(`There is no proposal from ${firstName(npc?.name)} to answer.`);
  }
  if (!accept) {
    run(
      "UPDATE courtships SET proposed_at = NULL, proposed_by = NULL, rejected_at = ?, last_interaction_at = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?",
      now,
      now,
      now,
      playerId,
      npcId,
    );
    run("UPDATE relationships SET affection = MAX(20, affection - 8), updated_at = ? WHERE player_id = ? AND npc_id = ?", now, playerId, npcId);
    remember(playerId, npcId, `You proposed to the player and they said not yet.`, 7, now);
    if (npcId === "npc-kemi") {
      const rival = rivalNameFor(playerId);
      run(
        "UPDATE courtships SET rival_at = COALESCE(rival_at, ?), rival_name = COALESCE(rival_name, ?), updated_at = ? WHERE player_id = ? AND npc_id = ?",
        now,
        rival,
        now,
        playerId,
        npcId,
      );
      remember(playerId, npcId, `${rival} has asked you out. You told the player not yet. You will not wait forever.`, 8, now);
    }
    gameHooks().recordEvent(playerId, "romance.proposal_declined", { npcId }, "player_action");
    return {
      message: `You told ${firstName(npc.name)} not yet. ${P.Sub} is hurt, but ${P.sub} stays.${npcId === "npc-kemi" ? ` ${P.Sub} will not wait forever.` : ""}`,
    };
  }
  if (spouseNpcId(playerId)) throw new RuleError("You are already married.");
  if (fianceOf(playerId)) throw new RuleError("You are already engaged.");
  return engage(playerId, npcId, now, false, rawRingId);
}

// ---------------------------------------------------------------------------
// Wedding planner helpers
// ---------------------------------------------------------------------------

function planRowFor(playerId: string): Row | undefined {
  return one("SELECT * FROM wedding_plans WHERE player_id = ?", playerId);
}
function ensurePlanRow(playerId: string, now: string): void {
  run("INSERT OR IGNORE INTO wedding_plans (player_id, created_at, updated_at) VALUES (?, ?, ?)", playerId, now, now);
}
function parseJson<T>(text: unknown, fallback: T): T {
  try {
    return text ? (JSON.parse(String(text)) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Create or move one Calendar booking and restart its reminders. */
function putCalendar(playerId: string, sourceId: string, title: string, detail: string, at: string, locationId: string | null): string {
  const existing = one("SELECT id FROM calendar_events WHERE player_id = ? AND source_id = ?", playerId, sourceId);
  if (existing) {
    run(
      "UPDATE calendar_events SET type = 'booking', title = ?, detail = ?, start_time = ?, deadline = ?, location_id = ?, status = 'scheduled', reminder_flags = '' WHERE id = ?",
      title,
      detail,
      at,
      at,
      locationId,
      existing.id,
    );
    return String(existing.id);
  }
  const id = randomUUID();
  run(
    `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status, source_id, reminder_flags)
     VALUES (?, ?, 'booking', ?, ?, ?, ?, ?, 'scheduled', ?, '')`,
    id,
    playerId,
    title,
    detail,
    at,
    at,
    locationId,
    sourceId,
  );
  return id;
}
function finishCalendar(playerId: string, sourceId: string, note: string): void {
  run(
    "UPDATE calendar_events SET status = 'completed', detail = detail || ? WHERE player_id = ? AND source_id = ? AND status = 'scheduled'",
    note,
    playerId,
    sourceId,
  );
}
function cancelCalendar(playerId: string, sourceId: string, note: string): void {
  run(
    "UPDATE calendar_events SET status = 'cancelled', detail = detail || ? WHERE player_id = ? AND source_id = ? AND status = 'scheduled'",
    note,
    playerId,
    sourceId,
  );
}

/** Keep only real contacts, not the bride or family, and at most six. */
function parseGuestIds(raw: unknown, playerId: string, brideNpcId: string): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const id = String(item ?? "");
    if (!id || id === brideNpcId || out.includes(id) || out.length >= MAX_WEDDING_GUESTS) continue;
    const npc = one("SELECT id, death_date FROM npcs WHERE id = ?", id);
    if (!npc || npc.death_date) continue;
    const rel = one("SELECT id, kind FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, id);
    if (!rel || ["family", "mother", "father", "sibling", "daughter", "son"].includes(String(rel.kind ?? ""))) continue;
    out.push(id);
  }
  return out;
}

/** A guest's answer. Kemi does not come to a wedding where she is not the bride. */
function rsvpFor(playerId: string, npcId: string, brideNpcId: string): string {
  if (npcId === brideNpcId) return "yes";
  if (npcId === "npc-kemi" && brideNpcId !== "npc-kemi") return "no";
  const rel = one("SELECT trust, kind FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  if (!rel) return "maybe";
  if (Number(rel.trust) < 45 && !isOldFriend(npcId)) return "maybe";
  return "yes";
}

export interface WeddingDetailsInput {
  outfit?: unknown;
  vowStyle?: unknown;
  guests?: unknown;
  toastNpcId?: unknown;
}

/** Plan the wedding: venue, day, outfit, vows, guest list, RSVPs and toast. Free. */
export function planWedding(
  playerId: string,
  rawVenueId: unknown,
  rawDays: unknown,
  nowArg?: string,
  details?: WeddingDetailsInput,
): { message: string } {
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const fiance = fianceOf(playerId);
  if (!fiance) throw new RuleError("You are not engaged yet. Propose first.");
  const brideNpcId = String(fiance.npc_id);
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
    brideNpcId,
  );
  ensurePlanRow(playerId, now);
  const plan = planRowFor(playerId)!;
  const outfit =
    details?.outfit !== undefined
      ? (WEDDING_OUTFITS.find((o) => o.id === String(details.outfit))?.id ?? String(plan.outfit ?? "classic"))
      : String(plan.outfit ?? "classic");
  const vowStyle =
    details?.vowStyle !== undefined
      ? (VOW_STYLES.find((v) => v.id === String(details.vowStyle))?.id ?? String(plan.vow_style ?? "memories"))
      : String(plan.vow_style ?? "memories");
  const guestIds =
    details?.guests !== undefined
      ? parseGuestIds(details.guests, playerId, brideNpcId)
      : parseJson<string[]>(plan.guest_ids, []).filter((id) => id !== brideNpcId);
  const rsvps: Record<string, string> = {};
  for (const id of guestIds) rsvps[id] = rsvpFor(playerId, id, brideNpcId);
  let toastNpcId: string | null = plan.toast_npc_id ? String(plan.toast_npc_id) : null;
  if (details?.toastNpcId !== undefined) toastNpcId = details.toastNpcId ? String(details.toastNpcId) : null;
  if (toastNpcId && !guestIds.includes(toastNpcId)) toastNpcId = null;
  if (!toastNpcId) toastNpcId = guestIds.find((id) => rsvps[id] === "yes") ?? null;
  run(
    "UPDATE wedding_plans SET outfit = ?, vow_style = ?, guest_ids = ?, rsvps = ?, toast_npc_id = ?, updated_at = ? WHERE player_id = ?",
    outfit,
    vowStyle,
    JSON.stringify(guestIds),
    JSON.stringify(rsvps),
    toastNpcId,
    now,
    playerId,
  );
  const title = `Wedding with ${String(fiance.name)}`;
  const detail = `The wedding ceremony and small reception at ${venue.name}. ${venue.blurb} The wedding is free. Come in your chosen outfit with your vows ready.`;
  putCalendar(playerId, `romance-wedding-${playerId}`, title, detail, at, venue.id);
  gameHooks().recordEvent(playerId, "romance.wedding_planned", { npcId: brideNpcId, venue: venue.id, at, guests: guestIds.length }, "player_action");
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

/** Book the honeymoon after the wedding. The trip is optional and not free. */
export function bookHoneymoon(playerId: string, rawDestinationId: unknown, nowArg?: string): { message: string } {
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const spouse = spouseOf(playerId);
  if (!spouse) throw new RuleError("Book a honeymoon after the wedding.");
  const dest = HONEYMOONS.find((h) => h.id === String(rawDestinationId ?? ""));
  if (!dest) throw new RuleError("Choose a honeymoon destination.");
  const plan = planRowFor(playerId);
  if (plan?.honeymoon_at && !plan.honeymoon_done_at && String(plan.honeymoon_at) > now) {
    throw new RuleError("You already have a honeymoon booked.");
  }
  if (!gameHooks().charge(playerId, dest.cost, "romance", `Honeymoon - ${dest.name}`, now)) {
    throw new RuleError(`A honeymoon to ${dest.name} costs ${money(dest.cost)}. Your wallet is short.`);
  }
  ensurePlanRow(playerId, now);
  const at = addDays(now, 2);
  run(
    "UPDATE wedding_plans SET honeymoon_id = ?, honeymoon_at = ?, honeymoon_done_at = NULL, updated_at = ? WHERE player_id = ?",
    dest.id,
    at,
    now,
    playerId,
  );
  const first = firstName(spouse.name);
  putCalendar(
    playerId,
    `romance-honeymoon-${playerId}`,
    `Honeymoon with ${first} - ${dest.name}`,
    `Your honeymoon with ${first}: ${dest.line}. The trip starts on ${shortDate(at)}.`,
    at,
    null,
  );
  gameHooks().recordEvent(playerId, "romance.honeymoon_booked", { npcId: spouse.npc_id, destination: dest.id, at }, "player_action");
  gameHooks().notify(
    playerId,
    "calendar",
    `Honeymoon booked - ${dest.name}`,
    `Your honeymoon with ${first} is booked: ${dest.line}, starting ${shortDate(at)}. It is in your Calendar.`,
    null,
    { sender: "Travel desk", action: "/phone/calendar", priority: "high" },
  );
  return { message: `Honeymoon to ${dest.name} booked for ${shortDate(at)}. It is in your Calendar.` };
}

/** Plan a date night with a partner or spouse. It lands in the Calendar and comes due. */
export function planDateNight(playerId: string, rawNpcId: unknown, rawPlaceId?: unknown, rawDays?: unknown, nowArg?: string): { message: string } {
  const npcId = String(rawNpcId ?? "");
  if (!npcId) throw new RuleError("Choose who to take out.");
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const npc = one("SELECT name, gender, death_date FROM npcs WHERE id = ?", npcId);
  const P = pronounsFor(npc?.gender);
  if (!npc || npc.death_date) throw new RuleError(`${firstName(npc?.name)} is no longer here.`);
  const stage = stageFor(playerId, npcId);
  if (!["dating", "engaged", "married"].includes(stage)) throw new RuleError(`Ask ${P.obj} out before a date night.`);
  const spouseId = spouseNpcId(playerId);
  if (spouseId && spouseId !== npcId) throw new RuleError("You are married. Take your spouse on a date.");
  const place = DATE_PLACES.find((p) => p.id === String(rawPlaceId ?? "")) ?? DATE_PLACES[0];
  const label = datePlaceLabel(place);
  const daysRaw = Number(rawDays ?? 2);
  const days = Number.isFinite(daysRaw) ? Math.max(1, Math.min(14, Math.round(daysRaw))) : 2;
  if (!gameHooks().charge(playerId, place.cost, "romance", `${label} - ${npc.name}`, now)) {
    throw new RuleError(`This ${label.toLowerCase()} costs ${money(place.cost)}. Your wallet is short.`);
  }
  const at = addDays(now, days);
  const first = firstName(npc.name);
  putCalendar(playerId, `romance-date-${playerId}-${npcId}`, `${label} with ${first}`, `${place.name}: ${place.detail}`, at, null);
  run(
    "UPDATE romance_schedule SET status = 'cancelled', updated_at = ? WHERE player_id = ? AND kind = 'date_night' AND npc_id = ? AND status = 'scheduled'",
    now,
    playerId,
    npcId,
  );
  run(
    `INSERT INTO romance_schedule (id, player_id, npc_id, kind, title, detail, ref, at, status, created_at, updated_at)
     VALUES (?, ?, ?, 'date_night', ?, ?, ?, ?, 'scheduled', ?, ?)`,
    randomUUID(),
    playerId,
    npcId,
    `${label} with ${first}`,
    place.detail,
    place.id,
    at,
    now,
    now,
  );
  gameHooks().recordEvent(playerId, "romance.date_planned", { npcId, place: place.id, at }, "player_action");
  return { message: `${place.name} with ${first} is booked for ${shortDate(at)}. It is in your Calendar.` };
}

// ---------------------------------------------------------------------------
// Marriage and daily upkeep
// ---------------------------------------------------------------------------

/** The honeymoon write-up, kept like the wedding day and shown in Life. */
function honeymoonStoryFor(
  playerId: string,
  spouse: Row,
  dest: { id: string; name: string; cost: number; days: number; line: string },
  now: string,
) {
  const first = firstName(spouse.name);
  const P = pronounsFor(spouse.gender);
  const spouseId = String(spouse.npc_id);
  const back = addDays(now, dest.days);
  const scenes: Record<string, string[]> = {
    nairobi: [
      "You landed in Nairobi in the morning and checked into a quiet hotel above the city.",
      "You spent a day in Nairobi National Park, then ate nyama choma at a small grill while " + first + " laughed at your jokes.",
      "On the last evening you walked the city centre hand in hand, and " + first + " said " + P.sub + " wanted more trips like this.",
    ],
    "cape-town": [
      "You flew to Cape Town and took the cableway up Table Mountain on your first clear morning.",
      "You drove the coast road, ate seafood at a small harbour cafe and watched the sun go down over the Atlantic with " + first + "",
      "On the last day you walked through the Company's Garden and " + first + " bought a small gift for the flat.",
    ],
    paris: [
      "You flew to Paris and walked from the hotel to the river on your first evening.",
      "You climbed the Eiffel Tower, ate warm pastries in the morning and let " + first + " choose the museums.",
      "On the last night you had dinner by candlelight, and " + first + " said " + P.sub + " would remember this week for the rest of " + P.pos + " life.",
    ],
  };
  const picked = scenes[dest.id] ?? scenes.paris;
  const lines = [
    `You and ${first} left on ${shortDate(now)} for ${dest.line}.`,
    ...picked,
    `You came home on ${shortDate(back)}. The flat felt warmer, and ${first} pinned a photo to the fridge.`,
  ];
  const reactions: string[] = [];
  const oldFriends = [
    { id: "npc-kemi", name: "Kemi" },
    { id: "npc-bisi", name: "Bisi" },
    { id: "npc-friend-yetunde", name: "Yetunde" },
  ];
  for (const f of oldFriends) {
    if (f.id === spouseId) {
      remember(playerId, f.id, `You went on your honeymoon with the player: ${dest.name} (${dest.line}). ${picked[0]} ${picked[1]} It brought you closer.`, 9, now);
      reactions.push(`${f.name} came home glowing. ${P.Sub} told everyone it was the best week of ${P.pos} life.`);
    } else if (f.id === "npc-bisi") {
      remember(playerId, f.id, `You demanded every photo from the player's honeymoon: ${dest.line}.`, 6, now);
      reactions.push("Bisi demanded every photo and rated them out of ten.");
    } else if (f.id === "npc-kemi") {
      remember(playerId, f.id, `You saw the player's honeymoon photos. You liked the post and said little.`, 7, now);
      reactions.push("Kemi liked the photos and said little.");
    } else {
      remember(playerId, f.id, `You heard about the player's honeymoon: ${dest.line}. You were happy for them.`, 6, now);
      reactions.push("Yetunde said the break was good for both of them.");
    }
  }
  return { at: now, destinationId: dest.id, name: dest.name, days: dest.days, backAt: back, lines, reactions };
}

/** The wedding day itself: outfit, vows, rings, guests, toast and reactions. */
function ceremonyFor(playerId: string, courtship: Row, npc: Row, now: string) {
  const plan = planRowFor(playerId);
  const venue = WEDDING_VENUES.find((v) => v.id === String(courtship.wedding_venue ?? "")) ?? WEDDING_VENUES[0];
  const brideNpcId = String(courtship.npc_id);
  const brideFirst = firstName(npc.name);
  const P = pronounsFor(npc.gender);
  const outfit = WEDDING_OUTFITS.find((o) => o.id === String(plan?.outfit ?? "classic")) ?? WEDDING_OUTFITS[0];
  const vowStyle = String(plan?.vow_style ?? "memories");
  const ring = ringFor(courtship.ring_id);
  const character = one("SELECT first_name, surname FROM characters WHERE player_id = ?", playerId);
  const surname = String(character?.surname ?? "");
  const playerName = String(character?.first_name ?? "the player");
  const best = one(
    "SELECT summary FROM memories WHERE player_id = ? AND npc_id = ? AND memory_type NOT IN ('suspicion') ORDER BY importance DESC, created_at DESC LIMIT 1",
    playerId,
    brideNpcId,
  );
  const shared = best ? String(best.summary).replace(/\s+/g, " ").trim() : "";
  const vow =
    vowStyle === "traditional"
      ? `You said: "I take you as my wife, to have and to hold, for better or worse, for all our days."`
      : vowStyle === "funny"
        ? `You said with a grin: "You are stubborn, you are too neat, and I am still marrying you. I promise to keep laughing with you."`
        : shared
          ? `You said: "I still remember this: ${shared.replace(/^You\s+/i, "")} I promise to keep making memories like that with you."`
          : `You said: "You have been my favourite person for a long time. I still choose you, and I will keep choosing you."`;
  const guests = parseJson<string[]>(plan?.guest_ids, []);
  const rsvps = parseJson<Record<string, string>>(plan?.rsvps, {});
  const witnesses: string[] = [];
  const absent: { name: string; rsvp: string }[] = [];
  for (const id of guests) {
    const row = one("SELECT name FROM npcs WHERE id = ?", id);
    const name = String(row?.name ?? id);
    if (rsvps[id] === "yes") witnesses.push(name);
    else absent.push({ name, rsvp: rsvps[id] ?? "maybe" });
  }
  let toastBy: Row | undefined;
  if (plan?.toast_npc_id) toastBy = one("SELECT id, name FROM npcs WHERE id = ?", String(plan.toast_npc_id));
  if (!toastBy) {
    const fallbackId =
      rsvps["npc-bisi"] === "yes" && brideNpcId !== "npc-bisi"
        ? "npc-bisi"
        : (guests.find((id) => rsvps[id] === "yes") ?? (brideNpcId !== "npc-bisi" ? "npc-bisi" : "npc-friend-yetunde"));
    toastBy = one("SELECT id, name FROM npcs WHERE id = ?", fallbackId);
  }
  const toastFirst = toastBy ? firstName(toastBy.name) : null;
  const toastLine = toastFirst
    ? `${toastFirst} raised a glass: "To ${brideFirst} and ${playerName} - may your home always be full and your love never grow quiet."`
    : null;
  const witnessesLine = witnesses.length
    ? `${witnesses.join(", ")} stood with you as witnesses.`
    : "Your closest friends filled the small hall.";
  const absentLine = absent.length
    ? `Not there: ${absent.map((a) => `${a.name} (${a.rsvp === "no" ? "declined" : "could not make it"})`).join(", ")}.`
    : "";
  const outfitLine = `${brideFirst} wore white. You stood ${outfit.line}.`;
  const ringLine = `You exchanged rings: ${brideFirst} placed the ${ring.name} on your finger, and you placed a plain band on ${P.pos} finger.`;
  const kissLine = "You kissed. The room cheered.";
  const signLine = `You both signed the marriage register${surname ? ` as Mr and Mrs ${surname}` : ""}.`;
  const receptionLine = "The reception was small and warm: jollof, music and dancing until late.";
  const movedLine = `${brideFirst} moved ${P.pos} things into your flat that night.`;
  const lines = [outfitLine, vow, ringLine, witnessesLine, absentLine, kissLine, signLine, toastLine ? `Toast: ${toastLine}` : "", receptionLine, movedLine].filter(Boolean);

  // The people in the story keep a detailed memory, and their bars respond to
  // how the day went for them.
  const dateLabel = shortDate(now);
  const witnessText = witnesses.length ? `${witnesses.join(", ")} stood as witnesses.` : "Close friends filled the small hall.";
  const toastText = toastLine ? `Toast: ${toastLine}` : "";
  const weddingDetail = `${brideFirst} wore white and the player stood ${outfit.line} at ${venue.name}. ${witnessText} ${toastText} They exchanged rings and kissed; the reception had jollof, music and dancing until late.`;
  remember(
    playerId,
    brideNpcId,
    `You married the player at ${venue.name} on ${dateLabel}. ${brideFirst} wore white and the player stood ${outfit.line}. You heard the player's vow: ${vow.replace(/^You said(?: with a grin)?: /, "")} ${ringLine} ${witnessText} ${toastText} ${kissLine} ${receptionLine} You moved into the player's flat that night. It was the happiest day of your life.`,
    10,
    now,
  );
  bumpBars(playerId, brideNpcId, { trust: 1, respect: 2, loyalty: 5 }, now);
  const reactions: string[] = [];
  const oldFriends = [
    { id: "npc-kemi", name: "Kemi" },
    { id: "npc-bisi", name: "Bisi" },
    { id: "npc-friend-yetunde", name: "Yetunde" },
  ];
  for (const f of oldFriends) {
    if (f.id === brideNpcId) continue;
    if (f.id === "npc-kemi") {
      remember(
        playerId,
        f.id,
        `You did not go to the player's wedding to ${String(npc.name)} at ${venue.name} on ${dateLabel}. You heard ${brideFirst} wore white and the player stood ${outfit.line}. You sent a short 'congratulations' and stayed home. Your heart was cold.`,
        9,
        now,
      );
      bumpBars(playerId, f.id, { trust: -2, loyalty: -2, affection: -3 }, now);
      reactions.push("Kemi did not come. She sent a short 'congratulations' and stayed home. Her heart was cold.");
    } else if (f.id === "npc-bisi") {
      remember(
        playerId,
        f.id,
        `You went to the player's wedding to ${String(npc.name)} at ${venue.name} on ${dateLabel}. ${weddingDetail} You cheered loudly, teased the player and danced the most.`,
        8,
        now,
      );
      bumpBars(playerId, f.id, { trust: 2, loyalty: 3, affection: 1 }, now);
      reactions.push("Bisi cheered the loudest and danced the most.");
    } else {
      remember(
        playerId,
        f.id,
        `You watched the player marry ${String(npc.name)} at ${venue.name} on ${dateLabel}. ${weddingDetail} You were happy for them, and a little sad for old times.`,
        8,
        now,
      );
      bumpBars(playerId, f.id, { trust: 2, loyalty: 2, affection: 1 }, now);
      reactions.push("Yetunde smiled through the whole ceremony, a little sad for old times.");
    }
  }
  for (const id of guests) {
    if (oldFriends.some((f) => f.id === id) || id === brideNpcId) continue;
    const row = one("SELECT name FROM npcs WHERE id = ?", id);
    if (!row) continue;
    if (rsvps[id] === "yes") {
      remember(playerId, id, `You attended the wedding of the player and ${String(npc.name)} at ${venue.name} on ${dateLabel}. ${weddingDetail} You were glad to be there.`, 7, now);
      bumpBars(playerId, id, { trust: 2, loyalty: 2, affection: 1 }, now);
    } else {
      remember(playerId, id, `You could not attend the wedding of the player and ${String(npc.name)} at ${venue.name} on ${dateLabel}. ${weddingDetail} You sent your wishes from a distance.`, 6, now);
      if (rsvps[id] === "no") bumpBars(playerId, id, { loyalty: -1 }, now);
    }
  }
  if (toastBy && !oldFriends.some((f) => f.id === String(toastBy!.id)) && String(toastBy.id) !== brideNpcId) {
    remember(playerId, String(toastBy.id), `You gave the toast at the wedding of the player and ${String(npc.name)} at ${venue.name} on ${dateLabel}. ${weddingDetail} ${toastLine ?? ""} Everyone raised a glass.`, 8, now);
    if (rsvps[String(toastBy.id)] === "yes") bumpBars(playerId, String(toastBy.id), { respect: 1, loyalty: 1 }, now);
  }
  return {
    at: now,
    venueId: venue.id,
    venueName: venue.name,
    bride: String(npc.name),
    outfit: outfit.name,
    vows: vow,
    ring: ring.name,
    witnesses,
    absent,
    toast: toastLine ? { by: toastBy ? String(toastBy.name) : null, line: toastLine } : null,
    lines,
    reactions,
  };
}

function marry(playerId: string, courtship: Row, now: string): void {
  const npcId = String(courtship.npc_id);
  const npc = one("SELECT name, gender FROM npcs WHERE id = ?", npcId);
  if (!npc) return;
  const venue = WEDDING_VENUES.find((v) => v.id === String(courtship.wedding_venue ?? "")) ?? WEDDING_VENUES[0];
  const ring = ringFor(courtship.ring_id);
  run(
    "UPDATE courtships SET stage = 'married', married_at = ?, wedding_at = COALESCE(wedding_at, ?), ring_id = COALESCE(ring_id, ?), prenup_signed_at = COALESCE(prenup_signed_at, ?), last_interaction_at = ?, updated_at = ? WHERE id = ?",
    now,
    now,
    ring.id,
    now,
    now,
    now,
    courtship.id,
  );
  run("UPDATE characters SET marital_status = 'Married', married_at = ? WHERE player_id = ?", now, playerId);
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
  // Build the wedding day and keep it for the Life screen.
  ensurePlanRow(playerId, now);
  const ceremony = ceremonyFor(playerId, { ...courtship, ring_id: ring.id }, npc, now);
  run(
    "UPDATE wedding_plans SET ceremony_at = ?, ceremony = ?, updated_at = ? WHERE player_id = ?",
    now,
    JSON.stringify(ceremony),
    now,
    playerId,
  );
  finishCalendar(playerId, `romance-wedding-${playerId}`, " (Held)");
  gameHooks().recordEvent(playerId, "romance.married", { npcId, venue: venue.id, ring: ring.name, witnesses: ceremony.witnesses.length }, "simulation");
  gameHooks().notify(
    playerId,
    "messages",
    `You married ${String(npc.name)}`,
    `The wedding took place at ${venue.name}. ${String(npc.name)} is now your wife and shares your home. Open Life for the wedding day, or book a honeymoon. The Hospital app covers family care.`,
    null,
    { sender: String(npc.name), action: "/life?focus=family", priority: "high" },
  );
  if (npcId !== "npc-kemi") {
    gameHooks().notify(
      playerId,
      "messages",
      "Kemi kept her distance",
      "Kemi did not come to your wedding. She sent a short message and stayed home. This hurt her. Give her time.",
      null,
      { sender: "Kemi Okonkwo", action: "/life?focus=family" },
    );
  }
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
  enforceAffectionCaps(playerId);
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

  // 2. An attached woman who can compromise may end her own tie for the player.
  for (const row of rows) {
    const npcId = String(row.npc_id);
    if (String(row.stage) === "dating" && !row.rival_accepted_at) maybeChoosePlayer(playerId, npcId, now);
  }

  // 3. Kemi pushes hardest for marriage. A rival appears if the player stalls.
  const kemi = rows.find((r) => String(r.npc_id) === "npc-kemi");
  const taken = Boolean(spouseNpcId(playerId) || fianceOf(playerId));
  if (kemi && !kemi.death_date && !kemi.rival_accepted_at && String(kemi.stage) === "dating" && !taken && romanceGateOpen(now)) {
    if (!kemi.rival_at) {
      const gateMs = Date.parse(ROMANCE_GATE_AT);
      const startedMs = Date.parse(String(kemi.started_at ?? now));
      const stallFrom = startedMs > gateMs ? String(kemi.started_at) : ROMANCE_GATE_AT;
      const stalled = daysBetween(stallFrom, now);
      const pendingFor = kemi.proposed_at ? daysBetween(String(kemi.proposed_at), now) : 0;
      if (stalled >= RIVAL_DELAY_DAYS || pendingFor >= RIVAL_DELAY_DAYS) {
        const rival = rivalNameFor(playerId);
        run("UPDATE courtships SET rival_at = ?, rival_name = ?, pushed_at = ?, updated_at = ? WHERE id = ?", now, rival, now, now, kemi.id);
        kemi.rival_at = now;
        kemi.rival_name = rival;
        remember(
          playerId,
          "npc-kemi",
          `${rival} has asked you out more than once. You are tired of waiting for the player. If the player does not propose within ${RIVAL_WAIT_DAYS} game days, you will say yes to ${rival}.`,
          8,
          now,
        );
        hook.notify(
          playerId,
          "messages",
          "Another man is asking about Kemi",
          `${rival} has been asking Kemi out. She has not said yes yet, but she is tired of waiting. Propose within ${RIVAL_WAIT_DAYS} game days or she may move on.`,
          null,
          { sender: "Kemi Okonkwo", action: "/life?focus=family", priority: "high" },
        );
        hook.recordEvent(playerId, "romance.rival", { npcId: "npc-kemi", rival }, "simulation");
      }
    } else if (now >= addDays(String(kemi.rival_at), RIVAL_WAIT_DAYS)) {
      const rival = String(kemi.rival_name ?? "another man");
      run(
        "UPDATE courtships SET rival_accepted_at = ?, stage = 'friend', proposed_at = NULL, proposed_by = NULL, engaged_at = NULL, wedding_at = NULL, wedding_venue = NULL, rejected_at = NULL, updated_at = ? WHERE id = ?",
        now,
        now,
        kemi.id,
      );
      run(
        "UPDATE relationships SET kind = 'friend', affection = MAX(20, affection - 20), summary = ?, updated_at = ? WHERE player_id = ? AND npc_id = 'npc-kemi'",
        `She chose ${rival} over you.`,
        now,
        playerId,
      );
      remember(playerId, "npc-kemi", `You accepted ${rival}'s proposal. You are engaged to ${rival}. The player waited too long.`, 9, now);
      hook.notify(
        playerId,
        "messages",
        "Kemi moved on",
        `Kemi accepted ${rival}'s proposal. She is engaged to him now and will not date you.`,
        null,
        { sender: "Kemi Okonkwo", action: "/life?focus=family", priority: "high" },
      );
      hook.recordEvent(playerId, "romance.rival_accepted", { npcId: "npc-kemi", rival }, "simulation");
      kemi.rival_accepted_at = now;
      kemi.stage = "friend";
    }
  }
  // 3b. A suitor comes for an ex-wife only after the minimum months.
  for (const row of rows) {
    const npcId = String(row.npc_id);
    if (!row.divorced_at || row.death_date || row.rival_accepted_at) continue;
    if (["dating", "engaged", "married"].includes(String(row.stage))) continue;
    const exName = String(row.name ?? "They");
    const exFirst = firstName(exName);
    const exP = pronounsFor(row.gender);
    if (row.rival_at) {
      if (now >= addDays(String(row.rival_at), RIVAL_WAIT_DAYS)) {
        const rival = String(row.rival_name ?? "another man");
        run(
          "UPDATE courtships SET rival_accepted_at = ?, updated_at = ? WHERE id = ?",
          now,
          now,
          row.id,
        );
        run(
          "UPDATE relationships SET affection = MAX(15, MIN(affection, 40)), summary = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?",
          `${exP.Sub} is engaged to ${rival} now.`,
          now,
          playerId,
          npcId,
        );
        hook.notify(
          playerId,
          "messages",
          `${exFirst} is engaged to someone else`,
          `${exName} accepted ${rival}'s proposal. ${exP.Sub} will not date you now.`,
          null,
          { sender: exName, action: "/life?focus=romance", priority: "high" },
        );
        hook.recordEvent(playerId, "romance.ex_suitor_accepted", { npcId, rival }, "simulation");
      }
      continue;
    }
    const suitorAt = addMonths(String(row.divorced_at), suitorMonthsFor(npcId));
    if (now < suitorAt) continue;
    const rival = rivalNameFor(playerId);
    run(
      "UPDATE courtships SET rival_at = ?, rival_name = ?, updated_at = ? WHERE id = ?",
      now,
      rival,
      now,
      row.id,
    );
    hook.notify(
      playerId,
      "messages",
      `A suitor is asking about ${exFirst}`,
      `${rival} has been asking ${exName} out. ${exP.Sub} has not said yes yet, but ${exP.sub} will not wait forever.`,
      null,
      { sender: exName, action: "/life?focus=romance", priority: "high" },
    );
    hook.recordEvent(playerId, "romance.ex_suitor", { npcId, rival }, "simulation");
  }
  if (kemi && !kemi.death_date && !taken && !kemi.rival_accepted_at) {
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

  // 4. Missing you: ignored fiancee, spouse or serious friend loses affection.
  for (const row of rows) {
    const npcId = String(row.npc_id);
    const stage = String(row.stage) as RomanceStage;
    if (!["friend", "dating", "engaged", "married"].includes(stage)) continue;
    if (row.death_date || row.rival_accepted_at) continue;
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
      "UPDATE relationships SET affection = ?, affection_day = NULL, affection_today = 0, affection_streak = 0, updated_at = ? WHERE player_id = ? AND npc_id = ?",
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

  // 4b. A wife suggests divorce after months of neglect, when trust and
  // affection are both at rock bottom. The 50:50 prenup is already signed.
  const marriedRow = rows.find((r) => String(r.stage) === "married" && !r.death_date);
  if (marriedRow) {
    const wifeId = String(marriedRow.npc_id);
    const wifeRel = one("SELECT trust, affection, last_interaction_at FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, wifeId);
    if (wifeRel) {
      const trust = Number(wifeRel.trust ?? 0);
      const affection = Number(wifeRel.affection ?? 0);
      const lastTouch = String(marriedRow.last_interaction_at ?? wifeRel.last_interaction_at ?? marriedRow.married_at ?? now);
      const neglectedDays = daysBetween(lastTouch, now);
      const suggested = Boolean(marriedRow.divorce_suggested_at);
      const declinedAt = marriedRow.divorce_declined_at ? String(marriedRow.divorce_declined_at) : null;
      const cooledDown = !declinedAt || daysBetween(declinedAt, now) >= DIVORCE_RETRY_DAYS;
      if (trust <= DIVORCE_LOW_BARS && affection <= DIVORCE_LOW_BARS && neglectedDays >= DIVORCE_NEGLECT_DAYS && !suggested && cooledDown) {
        const wifeName = String(marriedRow.name);
        const wifeFirst = firstName(wifeName);
        const wifeP = pronounsFor(marriedRow.gender);
        const playerFirst = String(one("SELECT first_name FROM characters WHERE player_id = ?", playerId)?.first_name ?? "You");
        run(
          "UPDATE courtships SET divorce_suggested_at = ?, divorce_talk = ?, updated_at = ? WHERE id = ?",
          now,
          divorceTalkRecord(wifeName, playerFirst, "wife", "suggested", now, marriedRow.gender),
          now,
          marriedRow.id,
        );
        remember(playerId, wifeId, `You asked the player for a divorce after ${neglectedDays} days of neglect. You signed a 50:50 prenup during courtship.`, 9, now);
        hook.notify(
          playerId,
          "messages",
          `${wifeFirst} wants a divorce`,
          `${wifeName} says the marriage has gone cold after ${neglectedDays} days of neglect. ${wifeP.Sub} wants a divorce. The 50:50 prenup you signed during courtship applies. Open Life to answer.`,
          null,
          { sender: wifeName, action: "/life?focus=family", priority: "high" },
        );
        hook.recordEvent(playerId, "romance.divorce_suggested", { npcId: wifeId, neglectedDays }, "simulation");
      }
    }
  }

  const spouse = spouseOf(playerId);

  // 5. A booked honeymoon starts and brings the couple closer.
  const plan = planRowFor(playerId);
  if (plan?.honeymoon_id && plan.honeymoon_at && !plan.honeymoon_done_at && String(plan.honeymoon_at) <= now) {
    const dest = HONEYMOONS.find((h) => h.id === String(plan.honeymoon_id));
    if (dest && spouse) {
      const story = honeymoonStoryFor(playerId, spouse, dest, now);
      run(
        "UPDATE wedding_plans SET honeymoon_done_at = ?, honeymoon_story = ?, updated_at = ? WHERE player_id = ?",
        now,
        JSON.stringify(story),
        now,
        playerId,
      );
      const spouseId = String(spouse.npc_id);
      run("UPDATE courtships SET last_interaction_at = ?, miss_steps = 0, updated_at = ? WHERE player_id = ? AND npc_id = ?", now, now, playerId, spouseId);
      run("UPDATE relationships SET last_interaction_at = ? WHERE player_id = ? AND npc_id = ?", now, playerId, spouseId);
      applyAffectionChange(playerId, spouseId, 6, now, { full: true });
      run(
        "UPDATE relationships SET trust = MIN(100, trust + 2), updated_at = ? WHERE player_id = ? AND npc_id = ?",
        now,
        playerId,
        spouseId,
      );
      const first = firstName(spouse.name);
      finishCalendar(playerId, `romance-honeymoon-${playerId}`, " (Taken)");
      hook.notify(
        playerId,
        "messages",
        `Honeymoon - ${dest.name}`,
        `You and ${first} went on your honeymoon: ${dest.line}. The trip brought you closer. Affection and trust rose. Open Life to read the honeymoon story.`,
        null,
        { sender: String(spouse.name), action: "/life?focus=family", priority: "high" },
      );
      hook.recordEvent(playerId, "romance.honeymoon", { npcId: spouseId, destination: dest.id }, "simulation");
    }
  }

  // 6. Date nights come due. A cancelled romance cancels its date.
  const dates = many("SELECT * FROM romance_schedule WHERE player_id = ? AND kind = 'date_night' AND status = 'scheduled' ORDER BY at ASC", playerId);
  for (const row of dates) {
    const dateNpcId = String(row.npc_id ?? "");
    const stage = stageFor(playerId, dateNpcId);
    if (!["dating", "engaged", "married"].includes(stage)) {
      run("UPDATE romance_schedule SET status = 'cancelled', updated_at = ? WHERE id = ?", now, row.id);
      cancelCalendar(playerId, `romance-date-${playerId}-${dateNpcId}`, " (Date ended)");
      continue;
    }
    if (String(row.at) > now) continue;
    const place = DATE_PLACES.find((p) => p.id === String(row.ref ?? "")) ?? DATE_PLACES[0];
    const dateLabel = datePlaceLabel(place);
    const dateNpc = one("SELECT name, gender, personality, death_date FROM npcs WHERE id = ?", dateNpcId);
    if (!dateNpc || dateNpc.death_date) continue;
    const dateBars = barsFor(playerId, dateNpcId);
    const dateStory = buildDateStory(place, dateNpc, dateBars, now);
    run("UPDATE romance_schedule SET status = 'done', story = ?, updated_at = ? WHERE id = ?", JSON.stringify(dateStory), now, row.id);
    applyAffectionChange(playerId, dateNpcId, place.affection, now);
    run(
      "UPDATE relationships SET trust = MIN(100, trust + 1), respect = MIN(100, respect + ?), updated_at = ? WHERE player_id = ? AND npc_id = ?",
      place.affection >= 5 ? 1 : 0,
      now,
      playerId,
      dateNpcId,
    );
    run(
      "UPDATE relationships SET summary = ? WHERE player_id = ? AND npc_id = ?",
      dateStory.summary,
      playerId,
      dateNpcId,
    );
    run("UPDATE courtships SET last_interaction_at = ?, miss_steps = 0, updated_at = ? WHERE player_id = ? AND npc_id = ?", now, now, playerId, dateNpcId);
    const dateFirst = firstName(dateNpc.name);
    remember(playerId, dateNpcId, dateStory.memory, 7, now);
    finishCalendar(playerId, `romance-date-${playerId}-${dateNpcId}`, " (Kept)");
    hook.notify(
      playerId,
      "messages",
      `${dateLabel} with ${dateFirst}`,
      `${dateFirst} texted: "I really enjoyed ${place.line}. ${dateBars.affection >= 70 ? "I felt close to you" : "I felt happy with you"} and I am glad we went. Affection rose."`,
      null,
      { sender: String(dateNpc.name), action: "/life?focus=family" },
    );
    hook.recordEvent(playerId, "romance.date_night", { npcId: dateNpcId, place: place.id }, "simulation");
  }

  // 7. Monthly anniversaries: remind ahead, celebrate when you show up, and
  // let a forgotten one sting.
  if (spouse && spouse.married_at) {
    const marriedAt = String(spouse.married_at);
    const annSpouseId = String(spouse.npc_id);
    const annSpouseName = String(spouse.name);
    const annSpouseFirst = firstName(annSpouseName);
    const annP = pronounsFor(spouse.gender);
    const annRows = many("SELECT * FROM romance_schedule WHERE player_id = ? AND kind = 'anniversary' ORDER BY at DESC LIMIT 3", playerId);
    for (const row of annRows) {
      const atDay = String(row.at).slice(0, 10);
      const nowDay = now.slice(0, 10);
      if (String(row.status) === "scheduled" && atDay <= nowDay) {
        run("UPDATE romance_schedule SET status = 'due', updated_at = ? WHERE id = ?", now, row.id);
        hook.notify(
          playerId,
          "messages",
          "Anniversary today",
          `Today is your anniversary with ${annSpouseFirst}. Spend time together, send ${annP.obj} a message or take ${annP.obj} on a date night.`,
          null,
          { sender: annSpouseName, action: "/life?focus=family", priority: "high" },
        );
        hook.recordEvent(playerId, "romance.anniversary_due", { npcId: annSpouseId, at: String(row.at) }, "simulation");
      } else if (String(row.status) === "due" && atDay < nowDay) {
        run("UPDATE romance_schedule SET status = 'missed', updated_at = ? WHERE id = ?", now, row.id);
        run("UPDATE relationships SET affection = MAX(15, affection - 3), updated_at = ? WHERE player_id = ? AND npc_id = ?", now, playerId, annSpouseId);
        remember(playerId, annSpouseId, "You waited all day on your anniversary and the player forgot.", 7, now);
        hook.notify(
          playerId,
          "messages",
          "You missed your anniversary",
          `${annSpouseFirst} waited all day. You forgot your anniversary. Affection dropped.`,
          null,
          { sender: annSpouseName, action: "/life?focus=family", priority: "high" },
        );
        hook.recordEvent(playerId, "romance.anniversary_missed", { npcId: annSpouseId }, "simulation");
      }
    }
    const nextMonth = Math.floor(daysBetween(marriedAt, now) / 30) + 1;
    const nextAt = addDays(marriedAt, nextMonth * 30);
    const annExists = one("SELECT id FROM romance_schedule WHERE player_id = ? AND kind = 'anniversary' AND at = ?", playerId, nextAt);
    if (!annExists && daysBetween(now, nextAt) <= 3) {
      const title = `${nextMonth} month anniversary with ${annSpouseFirst}`;
      run(
        `INSERT INTO romance_schedule (id, player_id, npc_id, kind, title, detail, ref, at, status, created_at, updated_at)
         VALUES (?, ?, ?, 'anniversary', ?, ?, NULL, ?, 'scheduled', ?, ?)`,
        randomUUID(),
        playerId,
        annSpouseId,
        title,
        `Your ${nextMonth} month anniversary with ${annSpouseName}.`,
        nextAt,
        now,
        now,
      );
      putCalendar(
        playerId,
        `romance-anniversary-${playerId}`,
        title,
        `Your ${nextMonth} month anniversary with ${annSpouseName}. Plan a small surprise, a meal or a date night.`,
        nextAt,
        null,
      );
    }
  }

  // 8. Pregnancy reveal: the couple tells friends and family, and her mother
  // plans a visit.
  if (spouse) {
    const pregSpouseId = String(spouse.npc_id);
    const pregnancy = one(
      "SELECT * FROM family_pregnancies WHERE player_id = ? AND mother_id = ? AND reveal_at IS NULL AND stage IN ('confirmed','first','second','third') ORDER BY number DESC LIMIT 1",
      playerId,
      pregSpouseId,
    );
    if (pregnancy) {
      run("UPDATE family_pregnancies SET reveal_at = ? WHERE id = ?", now, pregnancy.id);
      const pregSpouseName = String(spouse.name);
      const pregSpouseFirst = firstName(pregSpouseName);
      const kemiIsSpouse = pregSpouseId === "npc-kemi";
      remember(playerId, pregSpouseId, "You told the player you are pregnant. You are both expecting a baby.", 8, now);
      if (!kemiIsSpouse) remember(playerId, "npc-kemi", `The player told you ${pregSpouseFirst} is pregnant. You said congratulations, but the news stung.`, 7, now);
      remember(playerId, "npc-bisi", `The player told you ${pregSpouseFirst} is pregnant. You screamed and started planning a baby shower.`, 6, now);
      remember(playerId, "npc-friend-yetunde", `The player told you ${pregSpouseFirst} is pregnant. You gave them practical advice and a hug.`, 6, now);
      const friendLine = kemiIsSpouse ? "Kemi is overjoyed." : "Kemi kept it short.";
      hook.notify(
        playerId,
        "messages",
        "We are having a baby",
        `${pregSpouseFirst} confirmed the pregnancy. You both told your friends and family. Bisi screamed. Yetunde gave advice. ${friendLine}`,
        null,
        { sender: pregSpouseName, action: "/life?focus=family", priority: "high" },
      );
      const inlawSurname = pregSpouseName.trim().split(/\s+/).pop() || "the family";
      const visitAt = addDays(now, 5);
      run(
        `INSERT INTO romance_schedule (id, player_id, npc_id, kind, title, detail, ref, at, status, created_at, updated_at)
         VALUES (?, ?, ?, 'inlaw_visit', ?, ?, ?, ?, 'scheduled', ?, ?)`,
        randomUUID(),
        playerId,
        pregSpouseId,
        `In-law visit - Mama and Papa ${inlawSurname}`,
        `Mama and Papa ${inlawSurname} are coming to see you and ${pregSpouseFirst}. Be home and welcoming.`,
        inlawSurname,
        visitAt,
        now,
        now,
      );
      putCalendar(
        playerId,
        `romance-inlaw-${playerId}`,
        `In-law visit - Mama and Papa ${inlawSurname}`,
        `Mama and Papa ${inlawSurname} are coming to see you and ${pregSpouseFirst}. Be home and welcoming.`,
        visitAt,
        null,
      );
      hook.recordEvent(playerId, "romance.pregnancy_reveal", { npcId: pregSpouseId, number: pregnancy.number }, "simulation");
    }
  }

  // 9. In-law visits come due. Distance hurts; care warms the room.
  const visits = many("SELECT * FROM romance_schedule WHERE player_id = ? AND kind = 'inlaw_visit' AND status = 'scheduled' AND at <= ?", playerId, now);
  for (const row of visits) {
    const bride = spouseOf(playerId);
    if (!bride) {
      run("UPDATE romance_schedule SET status = 'cancelled', updated_at = ? WHERE id = ?", now, row.id);
      continue;
    }
    run("UPDATE romance_schedule SET status = 'done', updated_at = ? WHERE id = ?", now, row.id);
    const visitSpouseId = String(bride.npc_id);
    const visitSpouseName = String(bride.name);
    const visitSpouseFirst = firstName(visitSpouseName);
    const visitSurname = String(row.ref ?? visitSpouseName.trim().split(/\s+/).pop() ?? "");
    const since = String(bride.last_interaction_at ?? bride.started_at ?? now);
    const distant = daysBetween(since, now) >= 2;
    finishCalendar(playerId, `romance-inlaw-${playerId}`, " (Visited)");
    if (distant) {
      run("UPDATE relationships SET affection = MAX(15, affection - 2), updated_at = ? WHERE player_id = ? AND npc_id = ?", now, playerId, visitSpouseId);
      remember(playerId, visitSpouseId, "Your parents visited. The player had been distant, and the visit was tense.", 6, now);
      hook.notify(
        playerId,
        "messages",
        "A tense in-law visit",
        `Mama and Papa ${visitSurname} came to visit ${visitSpouseFirst}. They noticed you had been distant, and they left early. ${visitSpouseFirst} was embarrassed.`,
        null,
        { sender: visitSpouseName, action: "/life?focus=family" },
      );
      hook.recordEvent(playerId, "romance.inlaw_visit", { npcId: visitSpouseId, tone: "tense" }, "simulation");
    } else {
      applyAffectionChange(playerId, visitSpouseId, 3, now);
      run(
        "UPDATE relationships SET trust = MIN(100, trust + 1), updated_at = ? WHERE player_id = ? AND npc_id = ?",
        now,
        playerId,
        visitSpouseId,
      );
      remember(playerId, visitSpouseId, "Your parents visited you and the player. It was warm, and they approve of him.", 6, now);
      hook.notify(
        playerId,
        "messages",
        "A warm in-law visit",
        `Mama and Papa ${visitSurname} visited you and ${visitSpouseFirst}. The visit went well. ${visitSpouseFirst} beamed.`,
        null,
        { sender: visitSpouseName, action: "/life?focus=family" },
      );
      hook.recordEvent(playerId, "romance.inlaw_visit", { npcId: visitSpouseId, tone: "warm" }, "simulation");
    }
  }
}

// ---------------------------------------------------------------------------
// Divorce: the 50:50 prenup, the split of cash and shares, and remarriage
// ---------------------------------------------------------------------------

function cashOfAccount(playerId: string, accountId: string): number {
  return Number(
    one(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE player_id = ? AND account_id = ? AND status = 'posted'",
      playerId,
      accountId,
    )?.total ?? 0,
  );
}

/** Split cash and company shares 50:50. The wife keeps her half. */
function splitAssetsOnDivorce(playerId: string, wifeNpcId: string, now: string) {
  const wifeRow = one("SELECT name, gender FROM npcs WHERE id = ?", wifeNpcId);
  const wifeName = String(wifeRow?.name ?? "They");
  const wifeP = pronounsFor(wifeRow?.gender);
  // Cash: all personal and bank accounts, plus her own spouse account.
  const accounts = many("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind IN ('personal','bank')", playerId);
  let playerCash = 0;
  for (const a of accounts) playerCash += Math.max(0, cashOfAccount(playerId, String(a.id)));
  const wifeAccount = one("SELECT balance FROM kemi_accounts WHERE player_id = ?", playerId);
  const wifeCash = Math.max(0, Number(wifeAccount?.balance ?? 0));
  const combined = playerCash + wifeCash;
  const targetWife = Math.round(combined / 2);
  let toTake = Math.max(0, Math.min(Math.round(playerCash), targetWife - wifeCash));
  let cashTaken = 0;
  for (const a of accounts) {
    if (toTake <= 0) break;
    const id = String(a.id);
    const balance = Math.max(0, cashOfAccount(playerId, id));
    const take = Math.min(balance, toTake);
    if (take <= 0) continue;
    if (gameHooks().post(playerId, id, -take, "divorce", `Divorce settlement - ${wifeName}`, now)) {
      toTake -= take;
      cashTaken += take;
    }
  }
  // Company shares: she gets half of every holding the player has.
  const holdings = many("SELECT * FROM shareholdings WHERE shareholder_id = ?", playerId);
  const shares: { companyId: string; quantity: number }[] = [];
  for (const h of holdings) {
    const quantity = Number(h.quantity ?? 0);
    const halfQty = Math.floor(quantity / 2);
    if (halfQty <= 0) continue;
    const halfPct = Number(h.pct ?? 0) / 2;
    const halfVoting = Math.floor(Number(h.voting_rights ?? 0) / 2);
    run(
      "UPDATE shareholdings SET quantity = quantity - ?, pct = MAX(0, pct - ?), voting_rights = MAX(0, voting_rights - ?) WHERE id = ?",
      halfQty,
      halfPct,
      halfVoting,
      h.id,
    );
    const existing = one(
      "SELECT id FROM shareholdings WHERE company_id = ? AND shareholder_id = ? AND share_class = ?",
      h.company_id,
      wifeNpcId,
      h.share_class,
    );
    if (existing) {
      run(
        "UPDATE shareholdings SET quantity = quantity + ?, pct = pct + ?, voting_rights = voting_rights + ? WHERE id = ?",
        halfQty,
        halfPct,
        halfVoting,
        existing.id,
      );
    } else {
      run(
        "INSERT INTO shareholdings (id, company_id, shareholder_id, share_class, quantity, pct, voting_rights) VALUES (?, ?, ?, ?, ?, ?, ?)",
        randomUUID(),
        h.company_id,
        wifeNpcId,
        h.share_class,
        halfQty,
        halfPct,
        halfVoting,
      );
    }
    shares.push({ companyId: String(h.company_id), quantity: halfQty });
  }
  // Owned property: every owned asset is split 50:50 in value. Her half is paid
  // into her account and the player keeps the asset at half value.
  const assets = many(
    "SELECT id, name, value, divorce_half_paid, note FROM player_assets WHERE player_id = ? AND status = 'owned'",
    playerId,
  );
  const properties: { assetId: string; name: string; halfValue: number }[] = [];
  let propertyTaken = 0;
  for (const asset of assets) {
    const value = Math.max(0, Number(asset.value ?? 0));
    const half = Math.floor(value / 2);
    if (half <= 0) continue;
    run(
      "UPDATE player_assets SET value = value - ?, divorce_half_paid = divorce_half_paid + ?, note = COALESCE(note, '') || ? WHERE id = ?",
      half,
      half,
      ` Divorce settlement: half value (₦${half.toLocaleString("en-NG")}) paid to ${wifeName}.`,
      asset.id,
    );
    propertyTaken += half;
    properties.push({ assetId: String(asset.id), name: String(asset.name), halfValue: half });
  }
  const totalToWife = cashTaken + propertyTaken;
  if (totalToWife > 0) {
    run(
      `INSERT INTO kemi_accounts (player_id, balance, monthly_income, last_paid_period, created_at)
       VALUES (?, ?, 0, ?, ?)
       ON CONFLICT(player_id) DO UPDATE SET balance = balance + excluded.balance`,
      playerId,
      totalToWife,
      now.slice(0, 7),
      now,
    );
  }
  run("UPDATE kemi_accounts SET monthly_income = 0 WHERE player_id = ?", playerId);
  return { cashTaken, shares, propertyTaken, properties };
}

/** The words of a divorce talk, kept for the Life screen like a small scene. */
function divorceTalkRecord(
  wifeName: string,
  playerName: string,
  by: "wife" | "player",
  outcome: "suggested" | "challenged" | "divorced" | "stayed",
  at: string,
  gender?: unknown,
): string {
  const wifeFirst = firstName(wifeName);
  const P = pronounsFor(gender);
  const lines =
    outcome === "suggested"
      ? [
          `${wifeFirst}: "I cannot keep doing this. The marriage has gone cold. I want a divorce."`,
          `${playerName}: "...You are serious?"`,
          `${wifeFirst}: "I am tired of being alone in this marriage. The 50:50 prenup is signed. I am sorry."`,
          "You sat across the table from each other in silence.",
        ]
      : outcome === "challenged"
        ? [
            `${playerName}: "I want a divorce."`,
            `${wifeFirst}: "You do not mean that. We can fix this."`,
            `${P.Sub} held your hand and asked you to think again. ${P.Pos} eyes were wet.`,
          ]
        : outcome === "stayed"
          ? [
              `${wifeFirst}: "I want a divorce."`,
              `${playerName}: "Please stay. Let us try again."`,
              `${wifeFirst}: "I still love you. We can try, but things must change."`,
              "You held each other in the kitchen. Nothing was solved, but nobody left.",
            ]
          : [
              by === "wife" ? `${wifeFirst}: "I want a divorce."` : `${playerName}: "I want a divorce."`,
              by === "wife"
                ? `${playerName}: "Then we end it properly, under the prenup."`
                : `${wifeFirst}: "So that is it, then. After everything."`,
              "You sat at the table and went through the 50:50 prenup line by line.",
              `You signed the papers. ${wifeFirst} packed ${P.pos} things and left the flat.`,
            ];
  return JSON.stringify({ at, by, outcome, wife: wifeName, lines });
}

function finalizeDivorce(
  playerId: string,
  courtship: Row,
  now: string,
  extraTrustDrop = 0,
  initiator: "player" | "wife" = "player",
): {
  message: string;
  cashTaken: number;
  propertyTaken: number;
  shares: { companyId: string; quantity: number }[];
  properties: { assetId: string; name: string; halfValue: number }[];
} {
  const wifeId = String(courtship.npc_id);
  const npc = one("SELECT name, gender FROM npcs WHERE id = ?", wifeId);
  const wifeName = String(npc?.name ?? "They");
  const P = pronounsFor(npc?.gender);
  const first = firstName(wifeName);
  const playerFirst = String(one("SELECT first_name FROM characters WHERE player_id = ?", playerId)?.first_name ?? "You");
  const { cashTaken, shares, propertyTaken, properties } = splitAssetsOnDivorce(playerId, wifeId, now);
  const talk = divorceTalkRecord(wifeName, playerFirst, initiator, "divorced", now, npc?.gender);
  run(
    `UPDATE courtships SET stage = 'friend', started_at = NULL, engaged_at = NULL, married_at = NULL, wedding_at = NULL, wedding_venue = NULL,
       proposed_at = NULL, proposed_by = NULL, ring_id = NULL, partner_left_at = NULL, rejected_at = NULL, rival_at = NULL, rival_name = NULL,
       rival_accepted_at = NULL, divorce_suggested_at = NULL, divorce_declined_at = NULL, divorce_attempt_at = NULL, divorced_at = ?, divorce_talk = ?, updated_at = ?
     WHERE id = ?`,
    now,
    talk,
    now,
    courtship.id,
  );
  run(
    `UPDATE relationships SET kind = 'friend', phone_shared = 1, summary = ?, trust = MAX(10, trust - ?),
       affection = MIN(${EX_WIFE_AFFECTION_CAP}, MAX(15, affection - 10)),
       affection_day = NULL, affection_today = 0, affection_streak = 0, updated_at = ? WHERE player_id = ? AND npc_id = ?`,
    `You divorced ${wifeName}. ${P.Sub} took half of your shared assets and property under the 50:50 prenup. You need time before you can date again.`,
    10 + extraTrustDrop,
    now,
    playerId,
    wifeId,
  );
  run("UPDATE characters SET marital_status = 'Single', married_at = NULL WHERE player_id = ?", playerId);
  run("UPDATE romance_schedule SET status = 'cancelled', updated_at = ? WHERE player_id = ? AND npc_id = ? AND kind IN ('anniversary','inlaw_visit') AND status = 'scheduled'", now, playerId, wifeId);
  // A new marriage starts with a fresh honeymoon plan and write-up.
  run(
    "UPDATE wedding_plans SET honeymoon_id = NULL, honeymoon_at = NULL, honeymoon_done_at = NULL, honeymoon_story = NULL, updated_at = ? WHERE player_id = ?",
    now,
    playerId,
  );
  remember(playerId, wifeId, `You divorced the player. The 50:50 prenup was used. You took half of the shared assets, including company shares and half of the property value.`, 9, now);
  const shareText = shares.length ? ` ${P.Sub} now holds ${shares.map((s) => `${s.quantity} shares`).join(", ")} in your company.` : "";
  const cashText = cashTaken > 0 ? ` ${P.Sub} took ₦${cashTaken.toLocaleString("en-NG")} in cash.` : "";
  const propertyText = propertyTaken > 0 ? ` ${P.Sub} took half the value of your property (₦${propertyTaken.toLocaleString("en-NG")}).` : "";
  gameHooks().notify(
    playerId,
    "messages",
    `Divorce finalised - ${wifeName}`,
    `You and ${wifeName} are divorced under the 50:50 prenup.${cashText}${propertyText}${shareText} You are single and free to marry again.`,
    null,
    { sender: wifeName, action: "/life?focus=family", priority: "high" },
  );
  gameHooks().recordEvent(
    playerId,
    "romance.divorced",
    { npcId: wifeId, cashTaken, propertyTaken, properties: properties.length, shares: shares.length },
    "simulation",
  );
  return {
    message: `You and ${first} are divorced.${cashText}${propertyText}${shareText} You are single and free to marry again.`,
    cashTaken,
    propertyTaken,
    shares,
    properties,
  };
}

/** The player asks for a divorce. She may challenge the first request, or agree. */
export function requestDivorce(playerId: string, nowArg?: string): { message: string; challenged?: boolean } {
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const spouse = spouseOf(playerId);
  if (!spouse) throw new RuleError("You are not married.");
  const wifeId = String(spouse.npc_id);
  const wifeName = String(spouse.name);
  const first = firstName(wifeName);
  const P = pronounsFor(spouse.gender);
  const rel = one("SELECT trust, affection FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, wifeId);
  const low = Number(rel?.trust ?? 0) <= DIVORCE_LOW_BARS && Number(rel?.affection ?? 0) <= DIVORCE_LOW_BARS;
  const suggested = Boolean(spouse.divorce_suggested_at);
  const prior = spouse.divorce_attempt_at ? String(spouse.divorce_attempt_at) : null;
  const persisted = Boolean(prior && daysBetween(prior, now) <= DIVORCE_PERSIST_DAYS);
  if (suggested || low) {
    const done = finalizeDivorce(playerId, spouse, now, suggested ? 0 : 5, suggested ? "wife" : "player");
    return { message: done.message };
  }
  if (persisted) {
    const done = finalizeDivorce(playerId, spouse, now, 5, "player");
    return { message: `${first} is hurt, but ${P.sub} agrees. ${done.message}` };
  }
  const playerFirst = String(one("SELECT first_name FROM characters WHERE player_id = ?", playerId)?.first_name ?? "You");
  run(
    "UPDATE courtships SET divorce_attempt_at = ?, divorce_talk = ?, updated_at = ? WHERE id = ?",
    now,
    divorceTalkRecord(wifeName, playerFirst, "player", "challenged", now, spouse.gender),
    now,
    spouse.id,
  );
  run("UPDATE relationships SET trust = MAX(0, trust - 8), affection = MAX(0, affection - 3), updated_at = ? WHERE player_id = ? AND npc_id = ?", now, playerId, wifeId);
  remember(playerId, wifeId, `The player said he wanted a divorce. You were hurt and asked him to think again.`, 8, now);
  gameHooks().notify(
    playerId,
    "messages",
    `${first} asks you to think again`,
    `${first} held your hand and asked you to stay. "We can fix this." ${P.Sub} is hurt that you said you want a divorce. If you still mean it, tell ${P.obj} again.`,
    null,
    { sender: wifeName, action: "/life?focus=family", priority: "high" },
  );
  gameHooks().recordEvent(playerId, "romance.divorce_challenged", { npcId: wifeId }, "player_action");
  return {
    message: `${first} looks hurt. "You do not mean that. We can fix this." ${P.Sub} asks you to think again. Tell ${P.obj} again if you still want a divorce.`,
    challenged: true,
  };
}

/** Answer the wife's divorce suggestion. */
export function answerDivorce(playerId: string, accept: unknown, nowArg?: string): { message: string } {
  ensureCourtships(playerId);
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const spouse = spouseOf(playerId);
  if (!spouse) throw new RuleError("You are not married.");
  if (!spouse.divorce_suggested_at) throw new RuleError(`${first} has not asked for a divorce.`);
  const wifeId = String(spouse.npc_id);
  const first = firstName(spouse.name);
  const P = pronounsFor(spouse.gender);
  if (accept === true) {
    return finalizeDivorce(playerId, spouse, now, 0, "wife");
  }
  const playerFirst = String(one("SELECT first_name FROM characters WHERE player_id = ?", playerId)?.first_name ?? "You");
  run(
    "UPDATE courtships SET divorce_suggested_at = NULL, divorce_declined_at = ?, divorce_attempt_at = NULL, divorce_talk = ?, updated_at = ? WHERE id = ?",
    now,
    divorceTalkRecord(String(spouse.name), playerFirst, "wife", "stayed", now, spouse.gender),
    now,
    spouse.id,
  );
  remember(playerId, wifeId, `You asked the player for a divorce. The player asked you to stay, so you agreed to try again.`, 7, now);
  gameHooks().notify(
    playerId,
    "messages",
    `You asked ${first} to stay`,
    `${first} agreed to try again. ${P.Sub} still wants the marriage to work. Spend time with ${P.obj} and rebuild trust and affection.`,
    null,
    { sender: String(spouse.name), action: "/life?focus=family" },
  );
  gameHooks().recordEvent(playerId, "romance.divorce_declined", { npcId: wifeId }, "player_action");
  return { message: `You asked ${first} to stay. ${P.Sub} agreed to try again.` };
}

function divorceHalfPaid(asset: Row): number {
  const stored = Math.round(Number(asset.divorce_half_paid ?? 0));
  if (stored > 0) return stored;
  // Older splits only have the note. Read the paid half from it.
  const match = String(asset.note ?? "").match(/half value \(₦([\d,]+)\) paid/);
  return match ? Number(match[1].replace(/,/g, "")) : 0;
}

/** Take money from the wallet and bank together. False when the total is short. */
function debitPlayerCash(playerId: string, amount: number, type: string, description: string, now: string): boolean {
  const accounts = many("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind IN ('personal','bank')", playerId);
  let available = 0;
  for (const a of accounts) available += Math.max(0, Number(gameHooks().balance(playerId, String(a.id))));
  if (available < amount) return false;
  let remaining = amount;
  for (const a of accounts) {
    if (remaining <= 0) break;
    const id = String(a.id);
    const balance = Math.max(0, Number(gameHooks().balance(playerId, id)));
    const take = Math.min(balance, remaining);
    if (take <= 0) continue;
    if (gameHooks().post(playerId, id, -take, type, description, now)) remaining -= take;
  }
  return remaining <= 0;
}

/** Buy back the ex-wife's half of one owned asset after a divorce. */
export function buyOutDivorcedShare(playerId: string, rawAssetId: unknown, nowArg?: string): { message: string; cost: number } {
  const now = nowArg ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const asset = one("SELECT * FROM player_assets WHERE id = ? AND player_id = ?", String(rawAssetId ?? ""), playerId);
  if (!asset) throw new RuleError("That property was not found.");
  if (String(asset.status) !== "owned") throw new RuleError("You do not own that property.");
  const cost = divorceHalfPaid(asset);
  if (cost <= 0) throw new RuleError("There is no ex-wife share to buy out on this property.");
  if (!debitPlayerCash(playerId, cost, "romance", `Buy out ex-wife share - ${String(asset.name)}`, now)) {
    throw new RuleError(`Buying out her half of ${String(asset.name)} costs ${money(cost)}. Your wallet and bank are short.`);
  }
  run(
    "UPDATE player_assets SET value = value + ?, divorce_half_paid = 0, note = COALESCE(note, '') || ? WHERE id = ?",
    cost,
    ` Bought back her half for ₦${cost.toLocaleString("en-NG")} on ${shortDate(now)}.`,
    asset.id,
  );
  run(
    `INSERT INTO kemi_accounts (player_id, balance, monthly_income, last_paid_period, created_at)
     VALUES (?, ?, 0, ?, ?)
     ON CONFLICT(player_id) DO UPDATE SET balance = balance + excluded.balance`,
    playerId,
    cost,
    now.slice(0, 7),
    now,
  );
  gameHooks().notify(
    playerId,
    "messages",
    `Bought back her half - ${String(asset.name)}`,
    `You paid your ex-wife ${money(cost)} for her half of ${String(asset.name)}. The full value is yours again.`,
    null,
    { sender: "Property desk", action: "/phone/property" },
  );
  gameHooks().recordEvent(playerId, "romance.property_buyout", { assetId: String(asset.id), cost }, "player_action");
  return { message: `You bought back her half of ${String(asset.name)} for ${money(cost)}. The full value is yours again.`, cost };
}

/** A short closure conversation after a divorce. It changes trust and affection. */
function closureTalkRecord(
  wifeName: string,
  playerName: string,
  at: string,
): string {
  const wifeFirst = firstName(wifeName);
  const lines = [
    `${playerName}: "I wanted to talk. Not to fix anything. Just to say I am sorry."`,
    `${wifeFirst}: "I hear you. I am not ready to be friends yet, but I am listening."`,
    "You both sat with the silence for a while. Some things were said that needed saying.",
    `${wifeFirst}: "Take care of yourself. We will talk again when the dust settles."`,
  ];
  return JSON.stringify({ at, outcome: "closure", wife: wifeName, lines });
}

/** Talk through a divorce after it is final. Works with the ex (or Kemi) and moves trust and affection. */
export function closureTalk(
  playerId: string,
  rawNpcIdOrNow?: unknown,
  nowArg?: string,
): { message: string; trust: number; affection: number } {
  ensureCourtships(playerId);
  let npcId: string | null = null;
  let now = nowArg;
  if (typeof rawNpcIdOrNow === "string") {
    if (rawNpcIdOrNow.includes("T") || rawNpcIdOrNow.includes(":") || rawNpcIdOrNow.includes("-") && rawNpcIdOrNow.length > 12) {
      now = rawNpcIdOrNow;
    } else {
      npcId = rawNpcIdOrNow;
    }
  }
  if (!now) now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  // Default to the most recent ex-spouse when no npc is given.
  if (!npcId) {
    const row = one(
      "SELECT npc_id FROM courtships WHERE player_id = ? AND divorced_at IS NOT NULL ORDER BY divorced_at DESC LIMIT 1",
      playerId,
    );
    npcId = row ? String(row.npc_id) : "npc-kemi";
  }
  const rel = one("SELECT trust, affection FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  const npc = one("SELECT name, gender FROM npcs WHERE id = ?", npcId);
  const P = pronounsFor(npc?.gender);
  const name = String(npc?.name ?? "They");
  const first = firstName(name);
  if (!rel) throw new RuleError(`${first} is not in your contacts.`);
  const playerFirst = String(one("SELECT first_name FROM characters WHERE player_id = ?", playerId)?.first_name ?? "You");
  // Only allow after a divorce, unless it is Kemi (a close friend).
  const courtship = one("SELECT id, divorced_at FROM courtships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  const divorced = Boolean(courtship?.divorced_at);
  const anyDivorce = one("SELECT id FROM courtships WHERE player_id = ? AND divorced_at IS NOT NULL LIMIT 1", playerId);
  if (!divorced && !(npcId === "npc-kemi" && anyDivorce)) {
    throw new RuleError("There is no divorce to talk through yet.");
  }
  const trustBefore = Number(rel.trust ?? 0);
  const affectionBefore = Number(rel.affection ?? 0);
  const trustAfter = Math.min(100, trustBefore + 6);
  const affectionAfter = Math.min(100, affectionBefore + 8);
  run(
    "UPDATE relationships SET trust = ?, affection = ?, updated_at = ? WHERE player_id = ? AND npc_id = ?",
    trustAfter,
    affectionAfter,
    now,
    playerId,
    npcId,
  );
  if (courtship?.id) {
    run(
      "UPDATE courtships SET closure_talk = ?, updated_at = ? WHERE id = ?",
      closureTalkRecord(name, playerFirst, now),
      now,
      courtship.id,
    );
  }
  remember(playerId, npcId, `You had a closure talk with the player after the divorce on ${shortDate(now)}. ${first} listened, said what needed saying, and the talk helped a little. Trust is now ${trustAfter}, affection ${affectionAfter}.`, 8, now);
  gameHooks().notify(
    playerId,
    "messages",
    `Closure talk with ${first}`,
    `You and ${first} talked it through after the divorce. Trust is now ${trustAfter}, affection ${affectionAfter}.`,
    null,
    { sender: name, action: "/life?focus=family", priority: "normal" },
  );
  gameHooks().recordEvent(playerId, "romance.closure_talk", { npcId, trustAfter, affectionAfter }, "player_action");
  return { message: `You and ${first} had a closure talk. Trust ${trustAfter}, affection ${affectionAfter}.`, trust: trustAfter, affection: affectionAfter };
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
  availability: string;
  partnerName: string | null;
  partnerStatus: string | null;
  canCompromise: boolean;
  rivalName: string | null;
  rivalDaysLeft: number;
  leftPartner: boolean;
  recentlyRejected: boolean;
  exWife: boolean;
  exDaysLeft: number;
}

export function romanceOverview(playerId: string) {
  ensureCourtships(playerId);
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? START_TIME);
  const gateOpen = romanceGateOpen(now);
  const spouse = spouseOf(playerId);
  const fiance = fianceOf(playerId);
  const rows = many(
    `SELECT r.npc_id AS npc_id, c.stage, c.started_at, c.proposed_at, c.proposed_by, c.wedding_at, c.wedding_venue, c.last_interaction_at,
            c.rival_at, c.rival_name, c.rival_accepted_at, c.partner_left_at, c.rejected_at, c.divorced_at,
            n.name, n.role, n.age, n.gender, n.death_date, r.trust, r.respect, r.affection, r.kind
     FROM relationships r
     JOIN npcs n ON n.id = r.npc_id
     LEFT JOIN courtships c ON c.player_id = r.player_id AND c.npc_id = r.npc_id
     WHERE r.player_id = ? AND n.gender = 'female' AND n.death_date IS NULL AND n.age >= 21 AND COALESCE(n.extra, 0) = 0
       AND r.kind NOT IN ('family','mother','father','sibling','daughter','son')
       AND (r.affection >= 65 OR COALESCE(c.stage, 'friend') IN ('engaged','married')
            OR (c.divorced_at IS NOT NULL AND c.divorced_at >= ?))
     ORDER BY CASE COALESCE(c.stage, 'friend')
       WHEN 'engaged' THEN 0 WHEN 'married' THEN 1 WHEN 'dating' THEN 2 ELSE 3 END,
       COALESCE(c.last_interaction_at, r.updated_at) DESC, r.affection DESC`,
    playerId,
    new Date(Date.parse(now) - EX_DATING_COOLDOWN_DAYS * 86400000).toISOString(),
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
    const proposeReason = stage === "dating" ? proposalBlock(playerId, cRow, now) : stage === "engaged" ? null : `Ask ${firstName(row.name)} out and date first.`;
    const since = String(row.last_interaction_at ?? row.started_at ?? now);
    const stageTyped = (["friend", "dating", "engaged", "married"].includes(stage) ? stage : "friend") as RomanceStage;
    const missed = missedDays(playerId, npcId, stageTyped, since, now);
    const avail = availabilityFor(playerId, npcId);
    const rivalAt = row.rival_at ? String(row.rival_at) : null;
    const rivalDaysLeft =
      rivalAt && avail.availability !== "taken" ? Math.max(0, RIVAL_WAIT_DAYS - daysBetween(rivalAt, now)) : 0;
    const recentlyRejected = cRow.rejected_at ? daysBetween(String(cRow.rejected_at), now) < REJECTION_COOLDOWN_DAYS : false;
    const exDaysLeft = cRow.divorced_at ? Math.max(0, EX_DATING_COOLDOWN_DAYS - daysBetween(String(cRow.divorced_at), now)) : 0;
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
      availability: avail.availability,
      partnerName: avail.partner,
      partnerStatus: avail.status,
      canCompromise: avail.canCompromise,
      rivalName: row.rival_name ? String(row.rival_name) : null,
      rivalDaysLeft,
      leftPartner: Boolean(row.partner_left_at),
      recentlyRejected,
      exWife: Boolean(cRow.divorced_at),
      exDaysLeft,
    };
  });
  const spouseCandidate = candidates.find((c) => c.stage === "married") ?? null;
  const plan = planRowFor(playerId);
  const savedGuests = parseJson<string[]>(plan?.guest_ids, []);
  const savedRsvps = parseJson<Record<string, string>>(plan?.rsvps, {});
  const planGuests = savedGuests.map((id) => {
    const npcRow = one("SELECT name FROM npcs WHERE id = ?", id);
    return { npc_id: id, name: String(npcRow?.name ?? id), rsvp: savedRsvps[id] ?? "maybe" };
  });
  const ceremony = parseJson<Record<string, unknown> | null>(plan?.ceremony, null);
  const honeymoonDest = plan?.honeymoon_id ? HONEYMOONS.find((h) => h.id === String(plan.honeymoon_id)) : undefined;
  const honeymoonStory = parseJson<Record<string, unknown> | null>(plan?.honeymoon_story, null);
  const honeymoon = plan?.honeymoon_id
    ? {
        id: String(plan.honeymoon_id),
        name: honeymoonDest?.name ?? String(plan.honeymoon_id),
        cost: honeymoonDest?.cost ?? 0,
        at: plan.honeymoon_at ? String(plan.honeymoon_at) : null,
        doneAt: plan.honeymoon_done_at ? String(plan.honeymoon_done_at) : null,
        story: honeymoonStory,
      }
    : null;
  const buyoutRows = many(
    "SELECT id, name, kind, value, divorce_half_paid, note FROM player_assets WHERE player_id = ? AND status = 'owned' AND (divorce_half_paid > 0 OR COALESCE(note, '') LIKE '%Divorce settlement%')",
    playerId,
  );
  const buyouts = buyoutRows
    .map((a) => {
      const cost = divorceHalfPaid(a);
      return { assetId: String(a.id), name: String(a.name), kind: String(a.kind), currentValue: Number(a.value ?? 0), cost };
    })
    .filter((b) => b.cost > 0);
  const talkRow = one(
    "SELECT npc_id, divorce_talk FROM courtships WHERE player_id = ? AND divorce_talk IS NOT NULL ORDER BY updated_at DESC LIMIT 1",
    playerId,
  );
  const talkRaw = talkRow ? parseJson<Record<string, unknown> | null>(talkRow.divorce_talk, null) : null;
  const talkNpc = talkRow ? one("SELECT name FROM npcs WHERE id = ?", String(talkRow.npc_id)) : undefined;
  const divorceTalk = talkRaw ? { ...talkRaw, npcName: String(talkNpc?.name ?? "") } : null;
  const closureRow = one(
    "SELECT npc_id, closure_talk FROM courtships WHERE player_id = ? AND closure_talk IS NOT NULL ORDER BY updated_at DESC LIMIT 1",
    playerId,
  );
  const closureRaw = closureRow ? parseJson<Record<string, unknown> | null>(closureRow.closure_talk, null) : null;
  const closureNpc = closureRow ? one("SELECT name FROM npcs WHERE id = ?", String(closureRow.npc_id)) : undefined;
  const closureTalk = closureRaw ? { ...closureRaw, npcName: String(closureNpc?.name ?? "") } : null;

  // Recent life stories (last 3 months). Older ones drop out.
  const threeMonthsMs = 90 * 86_400_000;
  const cutoffMs = Date.parse(now) - threeMonthsMs;
  const stories: { id: string; kind: string; title: string; at: string; lines: string[]; reactions?: string[] }[] = [];
  const inWindow = (iso: string | null | undefined) => {
    if (!iso) return false;
    const t = Date.parse(String(iso));
    return Number.isFinite(t) && t >= cutoffMs;
  };
  if (inWindow(START_TIME) && daysBetween(START_TIME, now) <= 90) {
    stories.push({
      id: "day1",
      kind: "day1",
      title: "Day 1 in Lekota",
      at: START_TIME,
      lines: [
        "You arrived in Lekota with a small savings and a LinkedWork profile.",
        "The city is loud, the rent is due, and the first job interview matters.",
      ],
      images: [storySceneUrl("day1", playerId)],
    });
  }
  // The wedding and honeymoon stories stay forever. Hangout stories flush after 3 months.
  const ceremonyRaw = parseJson<Record<string, unknown> | null>(plan?.ceremony, null);
  if (ceremonyRaw) {
    const spouseId = spouseNpcId(playerId);
    const weddingVenueId = WEDDING_VENUES.some((v) => v.id === String(ceremonyRaw.venueId ?? ""))
      ? String(ceremonyRaw.venueId)
      : WEDDING_VENUES[0].id;
    stories.push({
      id: "wedding",
      kind: "wedding",
      title: `Wedding story · ${shortDate(String(ceremonyRaw.at))}`,
      at: String(ceremonyRaw.at),
      lines: [
        `${String(ceremonyRaw.venueName ?? "")} · ${String(ceremonyRaw.outfit ?? "")} · ${String(ceremonyRaw.ring ?? "")}`,
        ...((ceremonyRaw.lines as string[]) ?? []),
      ],
      reactions: (ceremonyRaw.reactions as string[]) ?? [],
      images: [storySceneUrl(`wedding-${weddingVenueId}`, playerId, spouseId)],
    });
  }
  if (honeymoonStory) {
    const spouseId = spouseNpcId(playerId);
    const tripId = HONEYMOONS.some((h) => h.id === String(honeymoonStory.destinationId ?? ""))
      ? String(honeymoonStory.destinationId)
      : HONEYMOONS[0].id;
    stories.push({
      id: "honeymoon",
      kind: "honeymoon",
      title: `Honeymoon story · ${shortDate(String(honeymoonStory.at))}`,
      at: String(honeymoonStory.at),
      lines: (honeymoonStory.lines as string[]) ?? [],
      reactions: (honeymoonStory.reactions as string[]) ?? [],
      images: [storySceneUrl(`honeymoon-${tripId}`, playerId, spouseId)],
    });
  }
  if (divorceTalk && inWindow(String(divorceTalk.at ?? ""))) {
    const divorceNpcId = talkRow?.npc_id ? String(talkRow.npc_id) : null;
    stories.push({
      id: "divorce-talk",
      kind: "divorce",
      title: `Divorce talk · ${shortDate(String(divorceTalk.at))}${divorceTalk.npcName ? ` · ${divorceTalk.npcName}` : ""}`,
      at: String(divorceTalk.at),
      lines: divorceTalk.lines,
      images: [storySceneUrl("divorce-talk", playerId, divorceNpcId)],
    });
  }
  if (closureTalk && inWindow(String(closureTalk.at ?? ""))) {
    const closureNpcId = closureRow?.npc_id ? String(closureRow.npc_id) : null;
    stories.push({
      id: "closure-talk",
      kind: "closure",
      title: `Closure talk · ${shortDate(String(closureTalk.at))}${closureTalk.npcName ? ` · ${closureTalk.npcName}` : ""}`,
      at: String(closureTalk.at),
      lines: closureTalk.lines,
      images: [storySceneUrl("closure-talk", playerId, closureNpcId)],
    });
  }
  // Date night stories from done schedule rows.
  const doneDates = many(
    "SELECT * FROM romance_schedule WHERE player_id = ? AND kind = 'date_night' AND status = 'done' ORDER BY updated_at DESC",
    playerId,
  );
  for (const row of doneDates) {
    const at = String(row.updated_at ?? row.at ?? "");
    if (!inWindow(at)) continue;
    const dateNpcId = String(row.npc_id ?? "");
    const npc = one("SELECT name, gender, personality FROM npcs WHERE id = ?", dateNpcId);
    const first = firstName(npc?.name);
    const place = DATE_PLACES.find((p) => p.id === String(row.ref ?? ""));
    if (!place) console.warn(`[romance] Unknown date place "${String(row.ref ?? "")}". Check DATE_PLACES and DATE_SCENE.`);
    const datePlace = place ?? DATE_PLACES[0];
    const savedStory = parseJson<Partial<DateStory> | null>(row.story, null);
    const dateStory =
      savedStory && Array.isArray(savedStory.lines) && savedStory.lines.length > 0
        ? (savedStory as DateStory)
        : buildDateStory(datePlace, npc ?? { name: first }, barsFor(playerId, dateNpcId), at);
    stories.push({
      id: `date-${String(row.id)}`,
      kind: "date",
      title: `${datePlaceLabel(datePlace)} · ${datePlace.name} with ${first}`,
      at,
      lines: dateStory.lines,
      reactions: dateStory.reactions,
      images: [storySceneUrl(`date-${datePlace.id}`, playerId, dateNpcId)],
    });
  }
  // Interview stories from applications.
  const apps = many(
    "SELECT a.*, v.title AS vacancy_title, c.name AS company_name FROM applications a JOIN vacancies v ON v.id = a.vacancy_id JOIN companies c ON c.id = a.company_id WHERE a.player_id = ? AND a.interview_at IS NOT NULL ORDER BY a.updated_at DESC",
    playerId,
  );
  for (const a of apps) {
    const at = String(a.updated_at ?? a.interview_at ?? "");
    if (!inWindow(at)) continue;
    const passed = Number(a.fit_score ?? 0) >= 45;
    stories.push({
      id: `interview-${String(a.id)}`,
      kind: "interview",
      title: `Interview · ${String(a.vacancy_title)} at ${String(a.company_name)}`,
      at,
      lines: [
        passed
          ? `You interviewed for ${String(a.vacancy_title)} at ${String(a.company_name)}. Fit score ${a.fit_score}.`
          : `You interviewed for ${String(a.vacancy_title)} at ${String(a.company_name)}. Not selected.`,
        String(a.note ?? ""),
      ].filter(Boolean),
      images: [storySceneUrl("interview", playerId)],
    });
  }
  stories.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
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
          prenupSignedAt: spouse.prenup_signed_at ? String(spouse.prenup_signed_at) : null,
          divorceSuggested: Boolean(spouse.divorce_suggested_at),
          divorceAttemptPending: Boolean(
            spouse.divorce_attempt_at && daysBetween(String(spouse.divorce_attempt_at), now) <= DIVORCE_PERSIST_DAYS,
          ),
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
    rings: RING_TIERS,
    outfits: WEDDING_OUTFITS,
    vowStyles: VOW_STYLES,
    honeymoons: HONEYMOONS,
    datePlaces: DATE_PLACES,
    buyouts,
    divorceTalk,
    closureTalk,
    stories,
    wedding: {
      outfit: String(plan?.outfit ?? "classic"),
      vowStyle: String(plan?.vow_style ?? "memories"),
      guests: planGuests,
      toastNpcId: plan?.toast_npc_id ? String(plan.toast_npc_id) : null,
      ceremony: ceremony as unknown,
      honeymoon,
    },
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
  if (!dating) tangoBlocked = "You are only friends, so intimacy is not possible yet.";
  else if (Number(rel?.affection ?? 0) < 70) tangoBlocked = "Your affection is below 70, so intimacy is not possible yet.";
  else if (!tangoState.allowed) tangoBlocked = "Intimacy has reached its limit for now (about twice a week, up to 4 times in 7 game days).";
  const since = String(courtship?.last_interaction_at ?? courtship?.started_at ?? now);
  const stageTyped = stage;
  const missed = missedDaysFor(stageTyped, since, now);
  const avail = availabilityFor(playerId, npcId);
  const rivalAt = courtship?.rival_at ? String(courtship.rival_at) : null;
  const rivalDaysLeft = rivalAt && !courtship?.rival_accepted_at ? Math.max(0, RIVAL_WAIT_DAYS - daysBetween(rivalAt, now)) : 0;
  const recentlyRejected = Boolean(courtship?.rejected_at) && daysBetween(String(courtship?.rejected_at), now) < REJECTION_COOLDOWN_DAYS;
  const myAge = playerAgeFor(playerId, now);
  const ageRow = one("SELECT age, gender FROM npcs WHERE id = ?", npcId);
  const ageP = pronounsFor(ageRow?.gender);
  const herAge = Number(ageRow?.age ?? 0);
  const ageGap = herAge - myAge;
  const ageNote =
    ageGap > 0
      ? `${ageP.Sub} is ${ageGap} year${ageGap === 1 ? "" : "s"} older than the player. In Lekota men are usually older, so ${ageP.sub} is careful and takes longer to agree.`
      : ageGap < 0
        ? `The player is ${-ageGap} year${ageGap === -1 ? "" : "s"} older than ${ageP.obj}.`
        : "They are the same age.";
  return {
    stage,
    gateOpen: romanceGateOpen(now),
    gateAt: ROMANCE_GATE_AT,
    wish: profile.wish,
    playerAge: myAge,
    herAge,
    ageGap,
    ageNote,
    exWifeCoolOffDaysLeft: exWifeCooldownLeft(playerId, npcId, now),
    isFriend: isOldFriend(npcId),
    isKemi: npcId === "npc-kemi",
    likesPrivacy: likesPrivacy(npcId),
    affectionCap: affectionCapFor(playerId, npcId),
    proposedByHer: Boolean(courtship?.proposed_at) && String(courtship?.proposed_by) === "npc",
    missedDays: missed,
    tangoBlocked,
    availability: avail.availability,
    partnerName: avail.partner,
    partnerStatus: avail.status,
    leftPartner: Boolean(courtship?.partner_left_at),
    rivalName: rivalAt ? String(courtship?.rival_name ?? "another man") : null,
    rivalDaysLeft,
    recentlyRejected,
  };
}

function missedDaysFor(stage: RomanceStage, sinceIso: string, now: string): number {
  const days = daysBetween(sinceIso, now);
  if (stage === "married" || stage === "engaged") return days >= 2 ? days : 0;
  if (stage === "dating") return days >= 4 ? days : 0;
  return days >= 7 ? days : 0;
}
