import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { newPlayerPassword } from "./account.ts";
import { monthlySpendingFromRows, weeklySummaryFor } from "./weekly.ts";
import { decideNoticeAction, isLifeEventNotification, noticeTitle } from "./noticeRules.ts";
import { storyBeat, storyEffect, storyEffectLine, storyYear } from "./storyline.ts";
import { locationCrowdAt } from "./crowd.ts";
import { detectRecordKind, type RecordKind } from "./recordKind.ts";

export { detectRecordKind };
import {
  buildInterviewQuestions,
  negotiationSucceeds,
  offerSalary,
  publicQuestions,
  screenApplication,
  scoreInterview,
  type InterviewQuestion,
  type VacancyInfo,
} from "./careers.ts";
import {
  aiEnabled,
  continuesSameAction,
  generateMailReplySuggestions,
  generateNpcReply,
  relationshipAllTimeLow,
  scriptedReply,
  takeAiBudget,
  type AgreementUpdate,
  type AiContext,
  type NewAgreement,
  type ProposedAction,
  type RelationshipDelta,
} from "./ai.ts";
import {
  ALLOCATION_POINTS,
  ATTRIBUTE_KEYS,
  BACKGROUNDS,
  BASE_ATTRIBUTE,
  BUSINESSES,
  COMPANIES,
  DISTRICTS,
  districtTravelMinutes,
  communityOf,
  visitMinutes,
  HOME_LOCATION as DEFAULT_HOME,
  HOME_RECIPES,
  HOTEL_FEE,
  HOTEL_IDS,
  HOTEL_MEALS,
  RESIDENTIAL_LOCATION_IDS,
  RESTAURANT_MEALS,
  type MealDef,
  LOCATIONS,
  NEIGHBOURHOODS,
  NPCS,
  EXTRA_NPCS,
  NPC_ROUTINES,
  type NpcRoutineKind,
  SCHOOLS,
  HEALTH_FACILITIES,
  RELIGIOUS_INSTITUTIONS,
  SPORT_FACILITIES,
  CIVIC_INSTITUTIONS,
  CORPORATE_LOCATIONS,
  PERSONALITIES,
  PROPERTY_CATALOGUE,
  START_TIME,
  VACANCIES,
  WORLD_ID,
  locationOpenAt,
  locationHoursAt,
  pathById,
  type AttributeKey,
} from "./world.ts";
import { SIM, businessCategory } from "./sim.ts";
import { DEFAULT_WORK_TYPE, WORK_TYPES, workTypeById, type WorkTypeDef } from "./workTypes.ts";
import { setGameHooks, type NotificationExtra } from "./hooks.ts";
import { advanceFitness, cancelMembership, gymOverview, gymTrain, joinGym, payMembership } from "./fitness.ts";
import { advanceHousing, buyHome, ensureListings, ensureStarterTenancy, homeBills, housingOverview, moveInHome, rentHome } from "./housing.ts";
import { adoptConsent, adoptionOverview, advanceAdoption, clearFinishedAdoptions, ensureOrphans, pickAdoptionChild, startAdoption, withdrawAdoption } from "./adoption.ts";
import { ensureShopStaff, ensureStaffContacts } from "./staff.ts";
import {
  boughtBusinessesOverview,
  businessOverview,
  committedCompanyStaff,
  ensureSecretaryDepartment,
  ensureSectorDepartments,
  runBoughtBusinessCycle,
  runBusinessCycle,
  seedFounderBusiness,
  seedSectorDepartments,
  startBusiness,
} from "./business.ts";
import { boardroomOverview, ensureBoardMeetings } from "./boardroom.ts";
import { facilityAudit } from "./facilities.ts";
import {
  advanceFamily,
  ensureMarriage,
  familyOverview,
  hospitalOverview,
  kemiRoutine,
  kemiMaternity,
  nameChild,
  completeBirthRegistration,
  payMedicalBill,
  settleMedicalBills,
  childBills,
  schoolBills,
} from "./family.ts";
import {
  applyAffectionChange,
  ensureCourtships,
  intimacyCheck,
  isIntimateAction,
  isMoneyFlaunt,
  isOldFriend,
  isSexWorker,
  isTangoAction,
  recordTango,
  romanceContextFor,
  romanceOverview,
  spouseNpcId,
  tangoStateFor,
  tickRomance,
  touchRomance,
} from "./romance.ts";
import { genderForNpc, genderForNpcRecord } from "./npcGender.ts";
import {
  advanceLifeCycle,
  assignHouseholds,
  auditGendersAtStartup,
  backfillBirthDates,
  backfillGenders,
  backfillPlayerGenders,
  disperseResidents,
  ensureBisiDistance,
  ensureHouseholds,
  ensurePlayerHome,
  lifeStageFor,
  npcHistory,
  npcLife,
  populationSummary,
  yearsBetween,
} from "./lifecycle.ts";

const ALL_NPCS = [...NPCS, ...EXTRA_NPCS];
// Social regulars at the mall and parks. Existing saves get their contact rows once.
const SOCIAL_NPC_IDS = ["npc-chinelo-galleria", "npc-bimpe-galleria", "npc-ify-park", "npc-tosin-park"];
// Close friends every player has: the womanizer, the footballer always on his
// phone, and two women who give grounded advice.
const FRIEND_NPC_IDS = ["npc-friend-dapo", "npc-friend-nnamdi", "npc-friend-yetunde", "npc-friend-amara"];

const ARCHIVE_COLUMNS =
  "id, player_id, npc_id, sender, body, created_at, meta, channel, deliver_at, answered_at, archived_at";

/** Copy old in-person messages to the archive before removing them from the live thread. */
export function pruneInPersonMessages(playerId: string, now: string) {
  const cutoffMs = Date.parse(now) - 24 * 3600_000;
  if (!Number.isFinite(cutoffMs)) return;
  const cutoff = new Date(cutoffMs).toISOString();
  run(
    `INSERT OR IGNORE INTO messages_archive (${ARCHIVE_COLUMNS})
     SELECT id, player_id, npc_id, sender, body, created_at, meta, channel, deliver_at, answered_at, ?
     FROM messages WHERE player_id = ? AND channel = 'face_to_face' AND created_at < ?`,
    nowIso(),
    playerId,
    cutoff,
  );
  run("DELETE FROM messages WHERE player_id = ? AND channel = 'face_to_face' AND created_at < ?", playerId, cutoff);
}

/** Each thread keeps its newest 50 messages. Older messages move to the archive. */
export const THREAD_MESSAGE_LIMIT = 50;
export function trimThreadMessages(playerId: string, now: string = nowIso()) {
  run(
    `INSERT OR IGNORE INTO messages_archive (${ARCHIVE_COLUMNS})
     SELECT id, player_id, npc_id, sender, body, created_at, meta, channel, deliver_at, answered_at, ?
     FROM (
       SELECT *, ROW_NUMBER() OVER (PARTITION BY npc_id, COALESCE(channel, 'phone') ORDER BY created_at DESC, rowid DESC) AS rn
       FROM messages WHERE player_id = ?
     ) WHERE rn > ?`,
    now,
    playerId,
    THREAD_MESSAGE_LIMIT,
  );
  run(
    `DELETE FROM messages WHERE player_id = ? AND id IN (
       SELECT id FROM (
         SELECT id, ROW_NUMBER() OVER (PARTITION BY npc_id, COALESCE(channel, 'phone') ORDER BY created_at DESC, rowid DESC) AS rn
         FROM messages WHERE player_id = ?
       ) WHERE rn > ?
     )`,
    playerId,
    playerId,
    THREAD_MESSAGE_LIMIT,
  );
}

function chatChannel(raw: unknown): "phone" | "face_to_face" {
  return raw === "face_to_face" ? "face_to_face" : "phone";
}

/** Older messages for one thread, oldest first. */
export function threadArchive(playerId: string, rawNpcId: unknown, rawChannel: unknown) {
  if (typeof rawNpcId !== "string" || rawNpcId.length < 2) throw new GameError("Choose a contact.");
  const channel = chatChannel(rawChannel);
  return many(
    `SELECT id, npc_id, sender, body, created_at, channel, meta, archived_at FROM messages_archive
     WHERE player_id = ? AND npc_id = ? AND COALESCE(channel, 'phone') = ?
     ORDER BY created_at ASC, rowid ASC LIMIT 300`,
    playerId,
    rawNpcId,
    channel,
  );
}

/** Clear one chat for the player. The messages move to the archive, not the bin. */
export function clearChat(playerId: string, rawNpcId: unknown, rawChannel: unknown) {
  if (typeof rawNpcId !== "string" || rawNpcId.length < 2) throw new GameError("Choose a contact.");
  tickPlayerTime(playerId);
  const relationship = one("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, rawNpcId);
  if (!relationship) throw new GameError("Contact not found.", 404);
  const channel = chatChannel(rawChannel);
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? nowIso());
  const count = Number(
    one(
      "SELECT COUNT(*) AS n FROM messages WHERE player_id = ? AND npc_id = ? AND COALESCE(channel, 'phone') = ?",
      playerId,
      rawNpcId,
      channel,
    )?.n ?? 0,
  );
  run(
    `INSERT OR IGNORE INTO messages_archive (${ARCHIVE_COLUMNS})
     SELECT id, player_id, npc_id, sender, body, created_at, meta, channel, deliver_at, answered_at, ?
     FROM messages WHERE player_id = ? AND npc_id = ? AND COALESCE(channel, 'phone') = ?`,
    now,
    playerId,
    rawNpcId,
    channel,
  );
  run(
    "DELETE FROM messages WHERE player_id = ? AND npc_id = ? AND COALESCE(channel, 'phone') = ?",
    playerId,
    rawNpcId,
    channel,
  );
  run(
    "DELETE FROM pending_replies WHERE player_id = ? AND npc_id = ? AND COALESCE(channel, 'phone') = ?",
    playerId,
    rawNpcId,
    channel,
  );
  run(
    "UPDATE npc_actions SET status = 'expired' WHERE player_id = ? AND npc_id = ? AND COALESCE(channel, 'phone') = ? AND status = 'proposed'",
    playerId,
    rawNpcId,
    channel,
  );
  return { cleared: count, state: getState(playerId) };
}

export function abandonStaleInPersonTalks(playerId: string) {
  const rows = many(
    "SELECT id, npc_id, body, created_at FROM pending_replies WHERE player_id = ? AND channel = 'face_to_face' AND real_created_at IS NOT NULL",
    playerId,
  );
  const fiveMin = 5 * 60 * 1000;
  const nowMs = Date.now();
  for (const r of rows) {
    const pr = one("SELECT real_created_at FROM pending_replies WHERE id = ?", r.id);
    const realMs = Date.parse(String(pr?.real_created_at ?? ""));
    if (!Number.isFinite(realMs) || nowMs - realMs < fiveMin) continue;
    // Remove the unanswered player message and the pending reply.
    run(
      "DELETE FROM messages WHERE player_id = ? AND npc_id = ? AND channel = 'face_to_face' AND sender = 'player' AND body = ? AND created_at = ?",
      playerId,
      r.npc_id,
      r.body,
      r.created_at,
    );
    run("DELETE FROM pending_replies WHERE id = ?", r.id);
  }
}

export class GameError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const nowIso = () => new Date().toISOString();
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v)));
function computeRelationshipStage(trust: number, affection: number, loyalty: number, fear: number, kind?: string | null) {
  const k = String(kind ?? "").toLowerCase();
  if (k === "spouse" || k === "wife" || k === "husband" || k === "partner" || k === "family" || k === "mother" || k === "father" || k === "sibling" || k === "friend") {
    return trust >= 30 ? "close" : "familiar";
  }
  if (trust >= 60 && (affection >= 40 || loyalty >= 40) && fear < 30) return "close";
  if (trust >= 40) return "familiar";
  if (trust >= 20) return "acquaintance";
  return "stranger";
}
const addHours = (iso: string, hours: number) =>
  new Date(Date.parse(iso) + hours * 3600_000).toISOString();
const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function periodOfDay(hour: number): string {
  if (hour < 5) return "late night";
  if (hour < 9) return "early morning";
  if (hour < 12) return "late morning";
  if (hour < 14) return "midday";
  if (hour < 17) return "afternoon";
  if (hour < 20) return "evening";
  return "night";
}

function locationName(id: unknown): string {
  return LOCATIONS.find((l) => l.id === id)?.name ?? "the city";
}

// ---------------------------------------------------------------------------
// Standing, phone numbers and contacts
// ---------------------------------------------------------------------------

/** Job level from the role title. Used for who will speak to whom. */
export function npcRank(role: unknown): number {
  const r = String(role ?? "").toLowerCase();
  if (/chief executive|managing director|\bceo\b|chair(man|person)?|founder|owner/.test(r)) return 10;
  if (/head of|^director|director of|general manager|principal\b|partner\b/.test(r)) return 8;
  if (/senior manager|manager|supervisor|team lead|^lead\b|chief /.test(r)) return 6;
  if (/senior|officer|analyst|engineer|accountant|nurse|teacher|doctor|architect|controller|specialist|consultant|coordinator/.test(r)) return 4;
  if (/junior|assistant|trainee|intern|clerk|apprentice|attendant|driver|cleaner|janitor|security|guard|vendor|porter|cook|waiter/.test(r)) return 2;
  return 3;
}

/** The player's level from their current role, or 1 when out of work. */
export function playerRank(playerId: string): number {
  const employment = one(
    `SELECT role FROM employments WHERE person_id = ? AND person_kind = 'player' AND status IN ('probation','active')
     ORDER BY start_date DESC LIMIT 1`,
    playerId,
  );
  return employment ? npcRank(employment.role) : 1;
}

/** An 8-digit phone number that stays tied to the NPC id. */
export function phoneForNpc(npcId: string): string {
  let hash = 2166136261;
  for (const ch of npcId) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return String(10_000_000 + (hash % 90_000_000));
}

export function formatPhone(digits: string): string {
  return `${digits.slice(0, 4)} ${digits.slice(4)}`;
}

/** A stable 10-digit bank account number for a person or an account. */
export function accountNumberFor(seed: string): string {
  let hash = 5381;
  for (const ch of `acct:${seed}`) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 33) >>> 0;
  }
  return String(2_000_000_000 + (hash % 7_999_999_999));
}

export function formatAccount(number: unknown): string {
  const digits = String(number ?? "").replace(/\D/g, "");
  return digits.length === 10 ? `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}` : digits;
}

/** Age in the current game year. The character grows one year with each story year. */
export function characterAge(character: Row, iso: string): number {
  const startYear = Number(String(START_TIME).slice(0, 4)) || 2026;
  const base = Number(character.age) || 30;
  const birth = character.birth_year ? Number(character.birth_year) : startYear - base;
  const year = new Date(iso).getUTCFullYear();
  return Number.isFinite(year) ? year - birth : base;
}

/** Make sure a real NPC has a relationship row for this player. */
function ensureNpcRelationship(playerId: string, npcId: string): Row | undefined {
  const existing = one("SELECT * FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  if (existing) return existing;
  const rawNpc = one("SELECT * FROM npcs WHERE id = ?", npcId);
  if (!rawNpc) return undefined;
  const seed = NPCS.find((n) => n.id === npcId);
  const base = seed?.base ?? { trust: 6, respect: 18, loyalty: 0, affection: 4, fear: 0, rivalry: 0, influence: 10 };
  run(
    `INSERT INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 'stranger', 'stranger', 0)`,
    randomUUID(),
    playerId,
    npcId,
    base.trust,
    base.respect,
    base.loyalty,
    base.affection,
    base.fear,
    base.rivalry,
    base.influence,
    nowIso(),
  );
  return one("SELECT * FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
}

/** Ask a person, face to face, for their number. Senior people refuse. */
export function askForNumber(playerId: string, npcId: unknown) {
  if (typeof npcId !== "string") throw new GameError("Choose a person.");
  tickPlayerTime(playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  const rawNpc = one("SELECT * FROM npcs WHERE id = ?", npcId);
  const relationship = rawNpc ? ensureNpcRelationship(playerId, npcId) : undefined;
  if (!rawNpc || !relationship) throw new GameError("Person not found.", 404);
  const npc = npcForPlayer(rawNpc, playerId);
  const character = one("SELECT location_id FROM characters WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  if (npcLocationAt(npc, now) !== character.location_id) {
    throw new GameError(`${npc.name} is not here. You can only ask in person.`);
  }

  // Background people never hand out a number. They do not want the call.
  if (Number(npc.extra ?? 0) === 1) {
    const lines = ["No. I do not give my number to strangers.", "Why would I give you my number?", "Not happening. Ask around."];
    const line = lines[npcSeed(String(npc.id)) % lines.length];
    run(
      `INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, channel) VALUES (?, ?, ?, 'npc', ?, ?, 'face_to_face')`,
      randomUUID(),
      playerId,
      npcId,
      line,
      now,
    );
    return { given: false, phone: null, line };
  }

  const mine = playerRank(playerId);
  const theirs = npcRank(npc.role);
  // The social regulars at the mall and parks give their number easily.
  if (!SOCIAL_NPC_IDS.includes(String(npc.id)) && (theirs >= 9 || theirs > mine)) {
    const line = "I keep this line for people I answer to. Ask me again when your role carries more weight.";
    run(
      `INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, channel) VALUES (?, ?, ?, 'npc', ?, ?, 'face_to_face')`,
      randomUUID(),
      playerId,
      npcId,
      line,
      now,
    );
    return { given: false, phone: null, line };
  }

  run("UPDATE relationships SET phone_shared = 1, updated_at = ? WHERE player_id = ? AND npc_id = ?", now, playerId, npcId);
  const phone = phoneForNpc(npc.id as string);
  const line = `You can reach me on ${formatPhone(phone)}. Keep it to working hours.`;
  run(
    `INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, channel) VALUES (?, ?, ?, 'npc', ?, ?, 'face_to_face')`,
    randomUUID(),
    playerId,
    npcId,
    line,
    now,
  );
  return { given: true, phone, line };
}

/** Add a contact from an 8-digit number. Opens their message account. */
export function addContactByNumber(playerId: string, rawNumber: unknown) {
  tickPlayerTime(playerId);
  const digits = String(rawNumber ?? "").replace(/\D/g, "");
  if (digits.length !== 8) throw new GameError("Enter the 8-digit number.");
  const npc = NPCS.find((n) => phoneForNpc(n.id) === digits);
  if (!npc) throw new GameError("No account uses that number.");
  const relationship = one("SELECT * FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npc.id);
  if (!relationship) throw new GameError("No account uses that number.");
  if (npcRank(npc.role) > playerRank(playerId)) {
    throw new GameError(`${npc.name} keeps this line private. You need more standing before they take your call.`);
  }
  run("UPDATE relationships SET phone_shared = 1, updated_at = ? WHERE player_id = ? AND npc_id = ?", new Date().toISOString(), playerId, npc.id);
  return { npcId: npc.id, name: npc.name, phone: digits, message: `${npc.name} is now in your contacts.` };
}

// Transport fare by district distance, per the city geography spec (paid transport,
// longer journeys and route changes cost more).
const RENT_BY_BAND: Record<string, number> = {
  premium: 150000,
  high: 120000,
  mid: 85000,
  low: 50000,
};

function rentForNeighbourhood(id: unknown): { amount: number; name: string } {
  const n = NEIGHBOURHOODS.find((x) => x.id === id);
  const band = n?.rentBand ?? "mid";
  return { amount: RENT_BY_BAND[band] ?? 85000, name: n?.name ?? "Palm Heights" };
}

function districtOf(locationId: unknown): string | null {
  const loc = LOCATIONS.find((l) => l.id === locationId);
  return loc?.districtId ?? null;
}
function weatherFactor(iso?: string): number {
  if (!iso) return 1;
  const w = weatherFor(iso);
  let factor = 1;
  if (w.current.rain >= 70) factor *= 1.25;
  else if (w.current.rain >= 40) factor *= 1.1;
  if (w.current.high >= 33) factor *= 1.08;
  return factor;
}

function transportFare(fromId: unknown, toId: unknown, iso?: string): number {
  if (!fromId || fromId === toId) return 0;
  // A visit on foot inside one community costs no fare.
  if (communityOf(String(fromId)) && communityOf(String(fromId)) === communityOf(String(toId))) return 0;
  const fromDistrict = districtOf(fromId);
  const toDistrict = districtOf(toId);
  const base = !fromDistrict || !toDistrict || fromDistrict === toDistrict
    ? 1500
    : 2000 + Math.abs(DISTRICTS.findIndex((d) => d.id === fromDistrict) - DISTRICTS.findIndex((d) => d.id === toDistrict)) * 800;
  // The storyline cost index touches fares, meals, rent and shop prices.
  // Weather also moves travel cost: rain and heat slow the roads.
  return iso ? Math.round(base * storyEffect(iso).cost * weatherFactor(iso)) : base;
}

// ---------------------------------------------------------------------------
// NPC routine model (Population & Routines spec)
// ---------------------------------------------------------------------------
// Public holidays in Lekota (fictional calendar, kept minimal and stable).
export const PUBLIC_HOLIDAYS = new Set([
  "2026-01-01", "2026-03-06", "2026-05-01", "2026-05-29", "2026-06-12",
  "2026-10-01", "2026-12-25", "2026-12-26",
]);

function isHoliday(iso: string): boolean {
  return PUBLIC_HOLIDAYS.has(iso.slice(0, 10));
}

// Stable per-NPC seed so variation is deterministic rather than jittery.
function unitSeed(text: string): number {
  return (npcSeed(text) % 1000) / 1000;
}

function npcSeed(npcId: string): number {
  let h = 0;
  for (let i = 0; i < npcId.length; i++) h = (h * 31 + npcId.charCodeAt(i)) >>> 0;
  return h;
}

// Per-location opening hours. Each place uses its own schedule (see world.ts).
function locationOpen(locationId: string, date: Date): boolean {
  return locationOpenAt(locationId, date.toISOString(), PUBLIC_HOLIDAYS.has(date.toISOString().slice(0, 10)));
}

// Classify an NPC's routine kind from their role.
function nearbyParkFor(npc: Row): string {
  const nb = String(npc.neighbourhood_id ?? "");
  const map: Record<string, string> = {
    "cedar-heights": "cedar-green-park",
    "palm-grove-estate": "palm-grove-family-park",
    "unity-park": "unity-community-park",
    "new-market-gardens": "new-market-pocket-gardens",
    "railway-quarters": "railway-recreation-ground",
    "riverside-community": "riverside-community-green",
  };
  return map[nb] ?? "unity-community-park";
}

/** Match a job title to a routine. Bare words that belong to many jobs, such
 * as "secretary" or "health", are not used. They once sent office staff to a
 * church and office receptionists to a hospital. */
function roleRoutineKind(role: string): NpcRoutineKind | null {
  if (/police|firefighter|fire service|sanitation|public works|city hall|administrative officer|environmental services|licensing|registry|civic/.test(role)) return "civic";
  if (/stadium|coach|fitness|groundskeeper|sports ground|sports/.test(role)) return "sports";
  if (/pastor|imam|muezzin|church|mosque|parish|chapel|chaplain/.test(role)) return "religious";
  if (/doctor|nurse|midwife|pharmacist|ambulance|paramedic|hospital|clinic|health centre|healthcare|primary care/.test(role)) return "medical";
  if (/student|pupil/.test(role)) return "student";
  if (/teacher|lecturer|instructor|tutor/.test(role)) return "teacher";
  if (/security|guard|driver|transport|hospitality|cleaner|porter/.test(role)) return "shift";
  if (/shop|retail|store|cashier|supplier|category manager|market trader|supermarket/.test(role)) return "retail";
  if (/founder|consultant|freelance|designer|talent|self-employed|artist/.test(role)) return "flexible";
  if (/unemployed|job seeker|retired/.test(role)) return "home";
  return null;
}

/** Last resort: the kind of place itself. Stops a nameless role from being
 * parked in the wrong building. */
function locationRoutineKind(locationId: string): NpcRoutineKind | null {
  const id = locationId.toLowerCase();
  if (/church|mosque|parish|chapel/.test(id)) return "religious";
  if (/hospital|clinic|pharmacy|health/.test(id)) return "medical";
  if (/stadium|sports|fitness|recreation-ground/.test(id)) return "sports";
  if (/academy|school|college|institute|primary|secondary/.test(id)) return "teacher";
  if (/police|fire|city-hall|public-works|environmental/.test(id)) return "civic";
  if (/market-row|shop|retail|mall/.test(id)) return "retail";
  return null;
}

function npcRoutineKind(npc: Row): NpcRoutineKind {
  // Relationship rows carry the NPC id in npc_id and their own id in id.
  const audited = NPC_ROUTINES[npcKey(npc)];
  if (audited) return audited.kind;
  const role = String(npc.role ?? "").toLowerCase();
  return roleRoutineKind(role) ?? locationRoutineKind(String(npc.location_id ?? "")) ?? "office";
}

// Home location for every resident (residential district).
// HOME_LOCATION comes from the world: Ogene Villa in Palm Heights.

function parseHours(h: string): { open: number; close: number } {
  const [o, c] = h.split("-");
  const toMin = (t: string) => {
    const [hh, mm] = t.split(":").map(Number);
    return hh * 60 + mm;
  };
  return { open: toMin(o), close: toMin(c) };
}

function businessOpen(b: any, iso: string): boolean {
  const date = new Date(iso);
  const day = date.getUTCDay();
  const holiday = isHoliday(iso);
  if (b.rest_day !== null && b.rest_day === day) return false;
  if (holiday && !b.holiday_open) return false;
  if (b.condition === "suspended" || b.condition === "closed") return false;
  const mins = date.getUTCHours() * 60 + date.getUTCMinutes();
  const { open, close } = parseHours(b.opening_hours);
  return mins >= open && mins < close;
}

// Determine where an NPC is and what they are doing at a given game time.
const ROUTINE_KINDS = new Set([
  "office",
  "shift",
  "retail",
  "flexible",
  "home",
  "student",
  "teacher",
  "medical",
  "religious",
  "sports",
  "civic",
  "social",
  "nightlife",
  "away",
]);

/** The real NPC id. Relationship rows keep it in npc_id. */
function npcKey(npc: Row): string {
  return String(npc.npc_id ?? npc.id ?? "");
}

/**
 * NPC rows are shared by every player. The one who is this player's spouse
 * lives in this player's home, whoever she is. Everyone else keeps her own home.
 */
function npcForPlayer(npc: Row, playerId: string): Row {
  const spouseId = spouseNpcId(playerId);
  if (!spouseId || npcKey(npc) !== spouseId) return { ...npc, player_id: playerId };
  const home = one(
    "SELECT h.id, h.label FROM characters c JOIN households h ON h.id = c.household_id WHERE c.player_id = ?",
    playerId,
  );
  if (!home) return { ...npc, player_id: playerId };
  return { ...npc, household_id: home.id, household_label: home.label, player_id: playerId };
}

/** Where this player actually lives. */
function playerHomeInfo(playerId: string): { id: string; locationId: string; label: string } | null {
  const home = one(
    "SELECT h.id, h.location_id, h.label FROM characters c JOIN households h ON h.id = c.household_id WHERE c.player_id = ?",
    playerId,
  );
  if (!home) return null;
  return { id: String(home.id), locationId: String(home.location_id), label: String(home.label) };
}

function homeLocationFor(playerId: string): string {
  return playerHomeInfo(playerId)?.locationId ?? DEFAULT_HOME;
}

/** The routine stored on the NPC row wins. Role text is only the fallback. */
function routineKindOf(npc: Row): string {
  const stored = String(npc.routine_kind ?? "");
  return ROUTINE_KINDS.has(stored) ? stored : npcRoutineKind(npc);
}

function npcRoutine(npc: Row, iso: string): { location: string; activity: string } {
  // An agreed action can place this NPC beside this player for a limited time.
  const viewPlayerId = typeof npc.player_id === "string" ? npc.player_id : null;
  if (viewPlayerId) {
    const override = one(
      "SELECT location_id, activity, until FROM npc_overrides WHERE player_id = ? AND npc_id = ?",
      viewPlayerId,
      npcKey(npc),
    );
    if (override && Date.parse(String(override.until)) > Date.parse(iso)) {
      return { location: String(override.location_id), activity: String(override.activity || "with the player") };
    }
  }
  // Every resident goes home to their own flat, not to the player's flat.
  const homeRow = npc.household_id
    ? one("SELECT location_id FROM households WHERE id = ?", npc.household_id)
    : undefined;
  const HOME_LOCATION = String(homeRow?.location_id ?? DEFAULT_HOME);
  // A spouse keeps a home routine while she is expecting or recovering.
  const routinePlayer = typeof npc.player_id === "string" ? npc.player_id : undefined;
  if (routinePlayer && spouseNpcId(routinePlayer) === npcKey(npc)) {
    const special = kemiRoutine(iso, HOME_LOCATION, routinePlayer);
    if (special) return special;
  }
  const date = new Date(iso);
  const hour = date.getUTCHours();
  const minute = date.getUTCMinutes();
  const day = date.getUTCDay();
  const weekend = day === 0 || day === 6;
  const holiday = isHoliday(iso);
  const id = npcKey(npc);
  const baseWork = NPC_ROUTINES[id]?.work ?? ((npc.location_id as string) || "vault-quarter");
  const seed = npcSeed(id);
  const kind = routineKindOf(npc);
  const variation = seed % 21; // 0..20 minutes

  // Shift workers use the start and end hours stored on their row.
  if (kind === "shift") {
    const start = Number(npc.shift_start ?? 6);
    const end = Number(npc.shift_end ?? 14);
    const onShift = start < end ? hour >= start && hour < end : hour >= start || hour < end;
    const label = start === 22 ? "night shift" : start === 14 ? "evening shift" : "day shift";
    if (onShift) return { location: baseWork, activity: `on duty (${label})` };
    const beforeShift = ((start - hour + 24) % 24) <= 1;
    if (beforeShift) return { location: HOME_LOCATION, activity: `getting ready for ${label}` };
    return { location: HOME_LOCATION, activity: "off duty" };
  }

  // Retail / market: open daily with shorter weekend hours.
  if (kind === "retail") {
    const openHour = weekend ? 10 : 9;
    const closeHour = weekend ? 17 : 20;
    if (hour >= openHour && hour < closeHour && locationOpen(baseWork, date)) {
      if (hour === 12) return { location: baseWork, activity: "lunch break" };
      return { location: baseWork, activity: "working" };
    }
    if (hour >= openHour - 1 && hour < openHour) return { location: HOME_LOCATION, activity: "commuting to work" };
    if (hour >= closeHour && hour < closeHour + 1) return { location: HOME_LOCATION, activity: "commuting home" };
    return { location: HOME_LOCATION, activity: weekend ? "weekend off" : "off duty" };
  }

  // Flexible / self-employed: loose hours, errands midday.
  if (kind === "flexible") {
    if (weekend || holiday) {
      // Leisure / social on weekends.
      if (hour >= 10 && hour < 13) return { location: "market-row", activity: "weekend errands" };
      if (hour >= 14 && hour < 18) return { location: "summit-centre", activity: "networking" };
      return { location: HOME_LOCATION, activity: "at home" };
    }
    if (hour >= 9 && hour < 12) return { location: baseWork, activity: "working" };
    if (hour >= 12 && hour < 13) return { location: "market-row", activity: "lunch / errands" };
    if (hour >= 13 && hour < 17) return { location: baseWork, activity: "working" };
    if (hour >= 8 && hour < 9) return { location: HOME_LOCATION, activity: "getting ready" };
    return { location: HOME_LOCATION, activity: "at home" };
  }

  // Night lounge regulars: out at the lounge from 19:00 until midnight.
  if (kind === "nightlife") {
    if (hour >= 19) return { location: baseWork, activity: "at the lounge, free to talk" };
    if (hour >= 18) return { location: HOME_LOCATION, activity: "getting ready for the night" };
    return { location: HOME_LOCATION, activity: hour < 6 ? "asleep" : "at home" };
  }

  // Social regulars: out at the mall or park in the afternoon and evening.
  if (kind === "social") {
    if (weekend || holiday) {
      if (hour >= 11 && hour < 20) return { location: baseWork, activity: "out shopping or strolling" };
      return { location: HOME_LOCATION, activity: hour >= 22 ? "asleep" : "at home" };
    }
    if (hour >= 10 && hour < 12) return { location: HOME_LOCATION, activity: "at home" };
    if (hour >= 12 && hour < 17) return { location: baseWork, activity: hour === 13 ? "coffee and people-watching" : "browsing and shopping" };
    if (hour >= 17 && hour < 20) return { location: baseWork, activity: "evening stroll" };
    return { location: HOME_LOCATION, activity: hour >= 22 ? "asleep" : "at home" };
  }

  // Away with work or travel: barely in town, mostly online on the phone.
  if (kind === "away") {
    if (hour >= 22 || hour < 6) return { location: HOME_LOCATION, activity: "asleep" };
    return { location: baseWork, activity: "away with the team, on his phone" };
  }

  // Home-bound (unemployed / retired): errands, social, rest.
  if (kind === "home") {
    if (hour >= 9 && hour < 11) return { location: "market-row", activity: "errands" };
    if (hour >= 11 && hour < 13) return { location: HOME_LOCATION, activity: "at home" };
    if (hour >= 14 && hour < 16) return { location: "summit-centre", activity: "community activity" };
    return { location: HOME_LOCATION, activity: "at home" };
  }

  // Students.
  if (kind === "student") {
    if (weekend || holiday) {
      if (hour >= 10 && hour < 13) return { location: nearbyParkFor(npc), activity: "study group / sport" };
      if (hour >= 14 && hour < 17) return { location: "market-row", activity: "errands with friends" };
      return { location: HOME_LOCATION, activity: holiday ? "school holiday" : "weekend" };
    }
    // Weekday school day
    if (hour >= 6 && hour < 7) return { location: HOME_LOCATION, activity: "getting ready" };
    if (hour >= 7 && hour < 8) return { location: HOME_LOCATION, activity: "commuting to school" };
    if (hour >= 8 && hour < 10) return { location: baseWork, activity: "morning lessons" };
    if (hour >= 10 && hour < 10.5) return { location: baseWork, activity: "break" };
    if (hour >= 10.5 && hour < 12.5) return { location: baseWork, activity: "lessons" };
    if (hour >= 12.5 && hour < 13.5) return { location: baseWork, activity: "lunch" };
    if (hour >= 13.5 && hour < 15) return { location: baseWork, activity: "afternoon lessons" };
    if (hour === 15) return { location: HOME_LOCATION, activity: "commuting home" };
    if (hour >= 15 && hour < 18) return { location: HOME_LOCATION, activity: "homework / study" };
    return { location: HOME_LOCATION, activity: "at home" };
  }

  // Teachers / lecturers / instructors.
  if (kind === "teacher") {
    if (weekend || holiday) {
      if (hour >= 9 && hour < 12) return { location: HOME_LOCATION, activity: "lesson preparation" };
      return { location: HOME_LOCATION, activity: holiday ? "school holiday" : "weekend" };
    }
    if (hour >= 6 && hour < 7) return { location: HOME_LOCATION, activity: "getting ready" };
    if (hour >= 7 && hour < 8) return { location: HOME_LOCATION, activity: "commuting to school" };
    if (hour >= 8 && hour < 10) return { location: baseWork, activity: "teaching" };
    if (hour >= 10 && hour < 10.5) return { location: baseWork, activity: "break duty" };
    if (hour >= 10.5 && hour < 12.5) return { location: baseWork, activity: "teaching" };
    if (hour >= 12.5 && hour < 13.5) return { location: baseWork, activity: "lunch / marking" };
    if (hour >= 13.5 && hour < 15.5) return { location: baseWork, activity: "teaching / admin" };
    if (hour >= 15.5 && hour < 16.5) return { location: HOME_LOCATION, activity: "commuting home" };
    return { location: HOME_LOCATION, activity: "at home" };
  }

  // Medical staff.
  if (kind === "medical") {
    const isPharmacy = /pharmacist/.test(String(npc.role ?? "").toLowerCase());
    const isAmbulance = /ambulance/.test(String(npc.role ?? "").toLowerCase());
    if (isAmbulance) {
      // On-call rotating shifts
      if (hour >= 7 && hour < 19) return { location: baseWork, activity: "on duty / on call" };
      return { location: HOME_LOCATION, activity: "off duty" };
    }
    if (isPharmacy) {
      if (hour >= 7 && hour < 8) return { location: HOME_LOCATION, activity: "commuting" };
      if (hour >= 8 && hour < 21) return { location: baseWork, activity: "dispensing" };
      return { location: HOME_LOCATION, activity: "at home" };
    }
    // Hospital/clinic staff
    if (hour >= 6 && hour < 7) return { location: HOME_LOCATION, activity: "getting ready" };
    if (hour >= 7 && hour < 8) return { location: HOME_LOCATION, activity: "commuting" };
    if (hour >= 8 && hour < 13) return { location: baseWork, activity: "consultations" };
    if (hour >= 13 && hour < 14) return { location: baseWork, activity: "lunch" };
    if (hour >= 14 && hour < 17) return { location: baseWork, activity: "rounds / admin" };
    if (hour >= 17 && hour < 18) return { location: HOME_LOCATION, activity: "commuting home" };
    return { location: HOME_LOCATION, activity: "at home" };
  }

  // Religious staff.
  if (kind === "religious") {
    const isMosque = /mosque|imam|muezzin/.test(String(npc.role ?? "").toLowerCase());
    if (isMosque) {
      // Daily prayers; Jumu'ah Friday midday
      if (hour >= 4 && hour < 5) return { location: baseWork, activity: "preparing prayer" };
      if (hour >= 5 && hour < 6) return { location: baseWork, activity: "Fajr prayer" };
      if (hour >= 12 && hour < 13) return { location: baseWork, activity: "Dhuhr / Jumu'ah" };
      if (hour >= 15 && hour < 16) return { location: baseWork, activity: "Asr prayer" };
      if (hour >= 18 && hour < 19) return { location: baseWork, activity: "Maghrib prayer" };
      if (hour >= 20 && hour < 21) return { location: baseWork, activity: "Isha prayer" };
      return { location: HOME_LOCATION, activity: "at home" };
    }
    // Church staff
    if (hour >= 6 && hour < 7) return { location: HOME_LOCATION, activity: "getting ready" };
    if (hour >= 7 && hour < 8) return { location: HOME_LOCATION, activity: "commuting" };
    if (hour >= 8 && hour < 13) return { location: baseWork, activity: "service / administration" };
    if (hour >= 13 && hour < 14) return { location: baseWork, activity: "lunch / fellowship" };
    if (hour >= 14 && hour < 16) return { location: baseWork, activity: "administration" };
    if (hour >= 16 && hour < 17) return { location: HOME_LOCATION, activity: "commuting home" };
    return { location: HOME_LOCATION, activity: "at home" };
  }

  // Sports staff.
  if (kind === "sports") {
    const isGrounds = /groundskeeper/.test(String(npc.role ?? "").toLowerCase());
    if (isGrounds) {
      if (hour >= 6 && hour < 7) return { location: HOME_LOCATION, activity: "getting ready" };
      if (hour >= 7 && hour < 17) return { location: baseWork, activity: "pitch maintenance" };
      return { location: HOME_LOCATION, activity: "at home" };
    }
    if (hour >= 6 && hour < 7) return { location: HOME_LOCATION, activity: "getting ready" };
    if (hour >= 7 && hour < 8) return { location: HOME_LOCATION, activity: "commuting" };
    if (hour >= 8 && hour < 12) return { location: baseWork, activity: "training / admin" };
    if (hour >= 12 && hour < 13) return { location: baseWork, activity: "lunch" };
    if (hour >= 13 && hour < 17) return { location: baseWork, activity: "sessions / events" };
    if (hour >= 17 && hour < 18) return { location: HOME_LOCATION, activity: "commuting home" };
    return { location: HOME_LOCATION, activity: "at home" };
  }

  // Civic staff.
  if (kind === "civic") {
    const role = String(npc.role ?? "").toLowerCase();
    const isEmergency = /police|firefighter/.test(role);
    if (isEmergency) {
      // Rotating shifts
      if (hour >= 7 && hour < 19) return { location: baseWork, activity: "on duty" };
      return { location: HOME_LOCATION, activity: "off duty" };
    }
    if (hour >= 7 && hour < 8) return { location: HOME_LOCATION, activity: "commuting" };
    if (hour >= 8 && hour < 12) return { location: baseWork, activity: "public service" };
    if (hour >= 12 && hour < 13) return { location: baseWork, activity: "lunch" };
    if (hour >= 13 && hour < 17) return { location: baseWork, activity: "administration" };
    if (hour >= 17 && hour < 18) return { location: HOME_LOCATION, activity: "commuting home" };
    return { location: HOME_LOCATION, activity: "at home" };
  }

  // Office workers (default).
  if (weekend || holiday) {
    // Weekend: home, with a possible social visit Saturday afternoon or park visit.
    if (day === 6 && hour >= 9 && hour < 12 && seed % 3 === 0) {
      return { location: nearbyParkFor(npc), activity: "morning walk" };
    }
    if (day === 6 && hour >= 15 && hour < 19) {
      const visiting = (seed % 2 === 0);
      if (visiting) return { location: "market-row", activity: "social visit" };
      if (seed % 3 === 1) return { location: nearbyParkFor(npc), activity: "weekend leisure" };
    }
    if (day === 0 && hour >= 10 && hour < 14 && seed % 2 === 0) {
      return { location: nearbyParkFor(npc), activity: "family outing" };
    }
    return { location: HOME_LOCATION, activity: holiday ? "public holiday" : "weekend off" };
  }

  // Weekday office routine with controlled variation.
  const wakeHour = 5 + (variation > 15 ? 1 : 0);
  if (hour < 6) return { location: HOME_LOCATION, activity: "asleep" };
  if (hour === 6 && minute < 30) return { location: HOME_LOCATION, activity: "waking up" };
  // Commute to work ~07:15-08:00
  if (hour === 7 && minute >= 15 - (variation % 10)) {
    if (hour === 7 && minute < 60) return { location: HOME_LOCATION, activity: "commuting to work" };
  }
  if (hour === 7) return { location: HOME_LOCATION, activity: "getting ready" };
  // At work 08:00-17:00 (establishment must be open)
  if (hour >= 8 && hour < 17) {
    if (!locationOpen(baseWork, date)) return { location: HOME_LOCATION, activity: "off duty (closed)" };
    if (hour === 12) return { location: baseWork, activity: "lunch break" };
    if (hour === 13 && minute < 15) return { location: baseWork, activity: "returning from lunch" };
    return { location: baseWork, activity: "working" };
  }
  // Commute home 17:00-18:00
  if (hour === 17) return { location: HOME_LOCATION, activity: "commuting home" };
  // Evening
  if (hour >= 18 && hour < 21) {
    // Occasional errand/social visit or park walk
    if (seed % 5 === 0 && hour === 18) return { location: "market-row", activity: "evening errand" };
    if (seed % 4 === 0 && hour === 18) return { location: nearbyParkFor(npc), activity: "evening walk" };
    return { location: HOME_LOCATION, activity: "at home" };
  }
  if (hour >= 21) return { location: HOME_LOCATION, activity: "personal time" };
  if (hour >= 22) return { location: HOME_LOCATION, activity: "asleep" };
  return { location: HOME_LOCATION, activity: "at home" };
}

// ---------------------------------------------------------------------------
// Habits and online schedule
// ---------------------------------------------------------------------------

export interface NpcAvailability {
  asleep: boolean;
  busy: boolean;
  online: boolean;
  activity: string;
  label: string;
  nextOnline: string;
}

/** When this person goes to bed and gets up. Younger people stay up later. */
function npcSleepWindow(npc: Row): { sleep: number; wake: number } {
  // The sleep window stored on the NPC row wins when it is set.
  const storedStart = npc.sleep_start === null || npc.sleep_start === undefined ? NaN : Number(npc.sleep_start);
  const storedEnd = npc.sleep_end === null || npc.sleep_end === undefined ? NaN : Number(npc.sleep_end);
  if (Number.isFinite(storedStart) && Number.isFinite(storedEnd)) {
    return { sleep: storedStart, wake: storedEnd };
  }
  const age = Number(npc.age) || 35;
  const role = String(npc.role ?? "").toLowerCase();
  const seed = npcSeed(String(npc.id ?? ""));
  // Some night and emergency staff sleep in the day.
  if (/night|security|guard|ambulance|nurse|hospital|driver/.test(role) && seed % 2 === 0) {
    return { sleep: 8, wake: 16 };
  }
  if (/pastor|imam|muezzin/.test(role)) return { sleep: 22, wake: 5 };
  if (age <= 24) return { sleep: 2, wake: 8 };
  if (age <= 34) return { sleep: 1, wake: 7 };
  if (age <= 49) return { sleep: 23, wake: 6 };
  return { sleep: 22, wake: 5 };
}

function isAsleepAt(hour: number, w: { sleep: number; wake: number }): boolean {
  if (w.sleep > w.wake) return hour >= w.sleep || hour < w.wake;
  return hour >= w.sleep && hour < w.wake;
}

const BUSY_ACTIVITY =
  /working|on duty|teaching|consult|commuting|service|dispensing|lessons|lunch|sessions|public service|administration|maintenance|prayer|rounds|training|errand|preparing|breaking/i;

/** Is this person awake, busy or free right now? */
export function npcAvailability(npc: Row, iso: string): NpcAvailability {
  const window = npcSleepWindow(npc);
  const hour = new Date(iso).getUTCHours();
  const routine = npcRoutine(npc, iso);
  const asleep = isAsleepAt(hour, window);
  const busy = !asleep && BUSY_ACTIVITY.test(routine.activity);
  let nextOnline = iso;
  if (asleep) {
    const d = new Date(iso);
    const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), window.wake, 0, 0));
    if (target.getTime() <= d.getTime()) target.setUTCDate(target.getUTCDate() + 1);
    nextOnline = target.toISOString();
  }
  const label = asleep
    ? `Asleep · back around ${String(window.wake).padStart(2, "0")}:00`
    : busy
      ? `Busy · ${routine.activity}`
      : `Online · ${routine.activity}`;
  return { asleep, busy, online: !asleep, activity: routine.activity, label, nextOnline };
}

/** In-person talk is not possible once the person has gone to bed. */
function inPersonBlocked(npc: Row, iso: string): string | null {
  const avail = npcAvailability(npc, iso);
  if (!avail.asleep) return null;
  const wake = new Date(avail.nextOnline).toISOString().slice(11, 16);
  return `${npc.name} has gone to bed. Try in person after ${wake}.`;
}

/** Game minutes until this person can answer a phone message. */
function replyDelayMinutes(npc: Row, avail: NpcAvailability, now: string, channel: string): number {
  if (channel === "face_to_face") return 0;
  if (avail.asleep) {
    return Math.max(1, Math.round((Date.parse(avail.nextOnline) - Date.parse(now)) / 60_000));
  }
  if (avail.busy) return 20 + (npcSeed(String(npc.id ?? "")) % 25);
  return 2 + (npcSeed(String(npc.id ?? "")) % 4);
}

const addMinutes = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();

// Give every NPC a fixed row of schedule data. This runs once per process and
// backfills older saves. From then on the NPC table decides where they are.
let schedulesSynced = false;
function syncNpcSchedules(): void {
  if (schedulesSynced) return;
  schedulesSynced = true;
  const rows = many("SELECT * FROM npcs");
  for (const row of rows) {
    const id = String(row.id);
    const audited = NPC_ROUTINES[id];
    const kind = npcRoutineKind(row);
    let shiftStart: number | null = null;
    let shiftEnd: number | null = null;
    if (kind === "shift") {
      if (audited?.shiftStart !== undefined && audited.shiftEnd !== undefined) {
        shiftStart = audited.shiftStart;
        shiftEnd = audited.shiftEnd;
      } else {
        const shift = npcSeed(id) % 3;
        [shiftStart, shiftEnd] = shift === 0 ? [6, 14] : shift === 1 ? [14, 22] : [22, 6];
      }
    }
    const sleep = npcSleepWindow({ ...row, sleep_start: null, sleep_end: null });
    const unchanged =
      String(row.routine_kind ?? "") === kind &&
      Number(row.shift_start ?? -1) === (shiftStart ?? -1) &&
      Number(row.shift_end ?? -1) === (shiftEnd ?? -1) &&
      Number(row.sleep_start ?? -1) === sleep.sleep &&
      Number(row.sleep_end ?? -1) === sleep.wake;
    if (unchanged) continue;
    run(
      "UPDATE npcs SET routine_kind = ?, shift_start = ?, shift_end = ?, sleep_start = ?, sleep_end = ? WHERE id = ?",
      kind,
      shiftStart,
      shiftEnd,
      sleep.sleep,
      sleep.wake,
      row.id,
    );
    console.log(`Schedule fixed for ${row.name}: ${row.routine_kind ?? "none"} -> ${kind}`);
  }
}

function npcLocationAt(npc: Row, iso: string): string {
  return npcRoutine(npc, iso).location;
}

function npcActivityAt(npc: Row, iso: string): string {
  return npcRoutine(npc, iso).activity;
}

/** Clock, weekday, place and work-hours state at one game moment. */
function momentAt(iso: string, playerLocationId: unknown, npcLocationId: unknown, npcActivity?: string) {
  const date = new Date(iso);
  const hour = date.getUTCHours();
  return {
    time: `${String(hour).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}`,
    day: DAY_NAMES[date.getUTCDay()] ?? "Monday",
    period: periodOfDay(hour),
    playerLocation: locationName(playerLocationId),
    npcLocation: locationName(npcLocationId),
    together: Boolean(playerLocationId) && playerLocationId === npcLocationId,
    afterHours: hour < 8 || hour >= 18,
    workHours: hour >= 8 && hour < 17,
    activity: npcActivity ?? "",
  };
}
export const addDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * 86400_000).toISOString();

/** True on Saturday or Sunday in game time. No new work is added on weekends. */
function isWeekendIso(iso: string): boolean {
  const day = new Date(iso).getUTCDay();
  return day === 0 || day === 6;
}

/** Move a deadline that falls on a weekend to the next Monday. */
function nextWeekdayIso(iso: string): string {
  let stamp = iso;
  for (let guard = 0; guard < 7 && isWeekendIso(stamp); guard += 1) stamp = addDays(stamp, 1);
  return stamp;
}

const START_DATE_UTC = Date.parse(START_TIME.slice(0, 10) + "T00:00:00.000Z");
function dayOf(iso: string): number {
  return 1 + Math.floor((Date.parse(iso) - START_DATE_UTC) / 86400_000);
}

// Run a block of database writes as one transaction. On any failure the changes
// are rolled back so a save can never be left half-applied.
export function transaction<T>(fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore rollback errors; the original error is more useful.
    }
    throw error;
  }
}

// The world clock runs at SIM.timeScale: 3 real hours make one game day.
// Advance the game clock by the elapsed real time.
export function tickPlayerTime(playerId: string): void {
  transaction(() => {
    const save = one("SELECT now, day, last_seen_at FROM saves WHERE player_id = ?", playerId);
  if (!save) return;
  // Recover a corrupted or interrupted save before advancing time.
  if (!Number.isFinite(Date.parse(String(save.now)))) {
    run("UPDATE saves SET now = ?, day = 1, last_seen_at = ? WHERE player_id = ?", START_TIME, nowIso(), playerId);
    return;
  }
  const parsedLastSeen = save.last_seen_at ? Date.parse(String(save.last_seen_at)) : NaN;
  const lastSeen = Number.isFinite(parsedLastSeen) ? parsedLastSeen : Date.now();
  const realElapsed = Date.now() - lastSeen;
  if (realElapsed <= 0) {
    run("UPDATE saves SET day = ?, last_seen_at = ? WHERE player_id = ?", dayOf(String(save.now)), nowIso(), playerId);
    refreshMonthlyPerformance(playerId, undefined, String(save.now));
    return;
  }
  // Run the clock at the set rate for the whole absence. The ceiling only
  // guards against a broken system clock, never a normal return.
  const maxReal = (SIM.maxCatchUpGameDays * 86400000) / SIM.timeScale;
  const gameElapsed = Math.min(realElapsed, maxReal) * SIM.timeScale;
  const oldNowMs = Date.parse(String(save.now));
  const newNowMs = oldNowMs + gameElapsed;

  // Offline, the character goes home first, so daily processing and energy
  // drain both apply the home routine. No work or payments happen for hustle.
  if (realElapsed >= 15 * 60 * 1000) {
    run("UPDATE characters SET location_id = ? WHERE player_id = ?", homeLocationFor(playerId), playerId);
  }

  // Process each calendar day the clock enters, so salary, rent, reviews and
  // world events happen on the same calendar the player sees. Complete days
  // are settled at their end; the current day settles at the new time.
  // Remember where the notification list stood so the return recap can name
  // what happened while the game was closed.
  const recapMark = Number(one("SELECT COALESCE(MAX(rowid), 0) AS n FROM notifications WHERE player_id = ?", playerId)?.n ?? 0);
  const msPerDay = 86400000;
  const oldDay = Math.floor(oldNowMs / msPerDay);
  const newDay = Math.floor(newNowMs / msPerDay);
  let daysCrossed = 0;
  for (let d = oldDay + 1; d <= newDay; d += 1) {
    const atMs = Math.min((d + 1) * msPerDay - 1, newNowMs);
    processDay(playerId, new Date(atMs).toISOString(), daysCrossed);
    daysCrossed += 1;
  }
  const finalIso = new Date(newNowMs).toISOString();
  if (daysCrossed > 0) {
    markMissedTasks(playerId, finalIso);
    resolveCompanyProjects(playerId, finalIso);
  }
  applyPendingTrainings(playerId, finalIso);
  advanceHustleTrainings(playerId, finalIso);
  run(
    "UPDATE saves SET now = ?, day = ?, last_seen_at = ? WHERE player_id = ?",
    finalIso,
    dayOf(finalIso),
    nowIso(),
    playerId,
  );

  // A return after a real break leaves one catch-up record. It never repeats
  // the same notice, because last_seen_at moves with every tick.
  if (realElapsed >= 15 * 60 * 1000) {
    const gameDays = Math.floor(gameElapsed / 86_400_000);
    const gameHours = Math.max(1, Math.round(gameElapsed / 3_600_000));
    const span =
      gameDays >= 1
        ? `${gameDays} game day${gameDays === 1 ? "" : "s"}`
        : `${gameHours} game hour${gameHours === 1 ? "" : "s"}`;
    const recapRows = many(
      "SELECT title FROM notifications WHERE player_id = ? AND rowid > ? AND app NOT IN ('notice') ORDER BY rowid ASC LIMIT 20",
      playerId,
      recapMark,
    );
    const recapTitles = [...new Set(recapRows.map((r) => String(r.title)))].slice(0, 8);
    const recapLine = recapTitles.length ? ` While you were away: ${recapTitles.join("; ")}.` : "";
    notify(
      playerId,
      "calendar",
      "Welcome back",
      `${span} passed while the game was closed. The save kept its place and due events were checked in order.${recapLine}`,
      null,
      { sender: "CUNIVERSE", action: "/notifications" },
    );
  }

  // Work keeps arriving through the working day.
  const hour = new Date(finalIso).getUTCHours();
  const employment = activeEmployment(playerId);
  // New work arrives on weekdays only. Friday work carries into the weekend.
  if (employment && !isWeekendIso(finalIso) && hour >= 8 && hour < 18 && openTaskCount(playerId) < 5 && Math.random() < 0.45) {
    createWorkTask(playerId, employment, finalIso, 1);
  }

  // Energy and food move with the same clock. The character is already home,
  // so the home routine applies: rest, eat and sleep, but no work or payments.
  drainEnergy(playerId, oldNowMs, newNowMs);
  refreshMonthlyPerformance(playerId, undefined, finalIso);
  });
  collapseFromExhaustion(playerId, String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? nowIso()));
  // NPC-initiated messages (fire and forget; only close/familiar contacts).
  const save2 = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  if (save2) {
    pruneInPersonMessages(playerId, String(save2.now));
    scheduleNpcInitiatedMessages(playerId, String(save2.now));
    maybePostNews(playerId, String(save2.now));
  }
}

export type Row = Record<string, unknown>;

export function one(sql: string, ...params: unknown[]): Row | undefined {
  return db.prepare(sql).get(...(params as never[])) as Row | undefined;
}
export function many(sql: string, ...params: unknown[]): Row[] {
  return db.prepare(sql).all(...(params as never[])) as Row[];
}
export function run(sql: string, ...params: unknown[]) {
  return db.prepare(sql).run(...(params as never[]));
}

export function requirePlayer(playerKey: unknown): Row {
  if (typeof playerKey !== "string" || playerKey.length < 8) {
    throw new GameError("Missing player key.", 401);
  }
  const player = one("SELECT * FROM players WHERE player_key = ?", playerKey);
  if (!player) throw new GameError("No save on this device. Create a character.", 404);
  // A game that has ended cannot take any more actions.
  if (one("SELECT game_over_at FROM characters WHERE player_id = ? AND game_over_at IS NOT NULL", player.id)) {
    throw new GameError("This game has ended. Start a new game to play again.", 410);
  }
  return player;
}

export function ledgerBalance(playerId: string, accountId: string): number {
  const row = one(
    "SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE player_id = ? AND account_id = ? AND status = 'posted'",
    playerId,
    accountId,
  );
  return Number(row?.total ?? 0);
}

export function postTransaction(input: {
  playerId: string;
  accountId: string;
  amount: number;
  type: string;
  description: string;
  reference: string;
  timestamp: string;
  idempotencyKey?: string | null;
  /** A forced debt, such as a hospital bill, may pass the credit limit. */
  allowDebt?: boolean;
}) {
  if (!Number.isFinite(input.amount) || input.amount === 0) {
    throw new GameError("Transaction amount must be a non-zero number.");
  }
  const account = one("SELECT * FROM ledger_accounts WHERE id = ? AND player_id = ?", input.accountId, input.playerId);
  if (!account) throw new GameError("Account not found for this player.", 403);

  if (input.idempotencyKey) {
    const existing = one("SELECT id FROM transactions WHERE idempotency_key = ?", input.idempotencyKey);
    if (existing) return existing.id as string;
  }

  const nextBalance = ledgerBalance(input.playerId, input.accountId) + input.amount;
  const limit = Number(account.credit_limit);
  if (!input.allowDebt && nextBalance < -limit) {
    throw new GameError("Insufficient funds. The account cannot go below its credit limit.");
  }

  const id = randomUUID();
  run(
    `INSERT INTO transactions (id, player_id, account_id, amount, currency, type, description, reference, idempotency_key, timestamp, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'posted')`,
    id,
    input.playerId,
    input.accountId,
    Math.round(input.amount * 100) / 100,
    account.currency,
    input.type,
    input.description,
    input.reference,
    input.idempotencyKey ?? null,
    input.timestamp,
  );
  return id;
}

export function notify(
  playerId: string,
  app: string,
  title: string,
  body: string,
  eventId: string | null = null,
  extra?: NotificationExtra,
) {
  const id = randomUUID();
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  const stamp = save?.now ? String(save.now) : nowIso();
  run(
    `INSERT INTO notifications (id, player_id, app, title, body, event_id, read, created_at, sender, attachment, action, priority, banner_at, calendar_event_id)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    playerId,
    app,
    title,
    body,
    eventId,
    stamp,
    extra?.sender ?? defaultNotificationSender(app),
    extra?.attachment ? JSON.stringify(extra.attachment) : null,
    extra?.action ?? defaultNotificationAction(app),
    extra?.priority ?? "normal",
    stamp,
    extra?.calendarEventId ?? null,
  );
  return id;
}

/** Save a red or green on-screen feedback bar as a full notification.
 *  It follows the notification rules: unread, high priority, a short pop-up
 *  banner, the same green/red box frame and an optional return link. It stays
 *  out of Corporate Mail: the app name is "notice". A repeat of the same line
 *  within a day joins the latest notice and adds to its count. */
export function recordNotice(playerId: string, textRaw: unknown, toneRaw: unknown, actionRaw?: unknown) {
  const text = typeof textRaw === "string" ? textRaw.trim().slice(0, 600) : "";
  if (!text) return { state: getState(playerId) };
  const tone = toneRaw === "bad" ? "bad" : "good";
  const sender = tone === "bad" ? "Alert" : "Update";
  const sourceAction =
    typeof actionRaw === "string" && actionRaw.startsWith("/") && !actionRaw.startsWith("//")
      ? actionRaw.slice(0, 300)
      : "/notifications";
  const latest = one(
    "SELECT id, created_at FROM notifications WHERE player_id = ? AND app = 'notice' AND body = ? ORDER BY created_at DESC LIMIT 1",
    playerId,
    text,
  );
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  const gameNow = save?.now ? String(save.now) : nowIso();
  const gameNowMs = Date.parse(gameNow);
  const action = decideNoticeAction(
    latest ? { created_at: String(latest.created_at) } : undefined,
    Number.isFinite(gameNowMs) ? gameNowMs : Date.now(),
  );
  const stamp = gameNow;
  if (action === "insert") {
    run(
      `INSERT INTO notifications (id, player_id, app, title, body, event_id, read, created_at, sender, attachment, action, priority, banner_at)
       VALUES (?, ?, 'notice', ?, ?, NULL, 0, ?, ?, NULL, ?, 'high', ?)`,
      randomUUID(),
      playerId,
      noticeTitle(text),
      text,
      stamp,
      sender,
      sourceAction,
      stamp,
    );
  } else if (action === "group" && latest) {
    run(
      "UPDATE notifications SET repeat_count = repeat_count + 1, created_at = ?, read = 0, sender = ?, action = ?, priority = 'high', banner_at = ? WHERE id = ?",
      stamp,
      sender,
      sourceAction,
      stamp,
      latest.id,
    );
  }
  return { state: getState(playerId) };
}

export async function complainToHr(
  playerId: string,
  topic?: unknown,
  detail?: unknown,
): Promise<{ message: string; state: ReturnType<typeof getState> }> {
  const employment = one(
    `SELECT e.*, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id
     WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('active','probation')`,
    playerId,
  );
  if (!employment) return { message: "You are not employed.", state: getState(playerId) };
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = String(save.now);
  const topicKey = typeof topic === "string" && topic.trim() ? topic.trim().slice(0, 60) : "general";
  const detailText = typeof detail === "string" ? detail.trim().slice(0, 500) : "";
  const complaintId = randomUUID();
  run(
    `INSERT INTO pending_hr_complaints (id, player_id, employment_id, topic, detail, created_at, status)
     VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
    complaintId,
    playerId,
    employment.id,
    topicKey,
    detailText || null,
    now,
  );

  const hrNpc = one("SELECT * FROM npcs WHERE id = ?", "npc-hr-officer-chika");
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  const complaintBody = detailText || `Complaint about ${topicKey}.`;
  let assessment: string | null = null;
  if (hrNpc && character && aiEnabled) {
    try {
      const ctx: any = {
        npc: {
          id: hrNpc.id,
          name: hrNpc.name,
          role: hrNpc.role,
          company: null,
          personality: hrNpc.personality,
          bio: hrNpc.bio,
          knowledge: hrNpc.knowledge_scope,
        },
        player: {
          name: (character.preferred_name as string) || `${character.first_name} ${character.surname}`,
          role: employment.role,
          company: employment.company_name,
          date: now.slice(0, 10),
        },
        relationship: { trust: 40, respect: 50, loyalty: 20, rivalry: 0 },
        moment: {
          time: now,
          day: "",
          period: "work hours",
          playerLocation: "office",
          npcLocation: "office",
          together: true,
          afterHours: false,
          workHours: true,
          activity: "HR duties",
        },
        recent: [],
        memories: [],
        channel: "face_to_face",
      };
      const message = `Employee complaint (${topicKey}): ${complaintBody}. Performance index ${employment.performance ?? 50}. Salary ${employment.salary}. Assess this complaint fairly and reply as HR.`;
      const result = await generateNpcReply(ctx, message);
      if (result?.dialogue) assessment = result.dialogue;
    } catch (error) {
      console.error("HR assessment failed:", error instanceof Error ? error.message : error);
      assessment = null;
    }
  }

  if (assessment) {
    run("UPDATE pending_hr_complaints SET status = 'done' WHERE id = ?", complaintId);
    notify(playerId, "mail", "HR response", assessment, null);
    return { message: "HR reviewed your complaint. Check mail.", state: getState(playerId) };
  }
  notify(playerId, "mail", "HR complaint received", "We received your complaint and will get back to you in person.", null);
  return { message: "Complaint logged. HR will get back to you.", state: getState(playerId) };
}

export async function completeOnboarding(
  playerId: string,
): Promise<{ message: string; state: ReturnType<typeof getState> }> {
  const employment = one(
    `SELECT e.*, c.name AS company_name, c.headquarters AS company_location FROM employments e JOIN companies c ON c.id = e.company_id
     WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('active','probation')`,
    playerId,
  );
  if (!employment) return { message: "You are not employed.", state: getState(playerId) };
  if (Number(employment.access_card ?? 0) === 1) {
    return { message: "Your access card is already issued.", state: getState(playerId) };
  }
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = String(save.now);
  const character = one("SELECT location_id FROM characters WHERE player_id = ?", playerId)!;
  if (String(character.location_id) !== String(employment.company_location)) {
    return { message: "Travel to your company office to complete onboarding.", state: getState(playerId) };
  }
  const event = one(
    `SELECT id FROM calendar_events WHERE player_id = ? AND status = 'scheduled' AND title = 'Onboarding session' LIMIT 1`,
    playerId,
  );
  if (!event) {
    return { message: "No onboarding session is scheduled for you.", state: getState(playerId) };
  }
  run("UPDATE employments SET access_card = 1, onboarding_completed_at = ? WHERE id = ?", now, String(employment.id));
  run("UPDATE calendar_events SET status = 'done' WHERE id = ?", String(event.id));
  const eventId = recordEvent(playerId, "onboarding.completed", { employmentId: employment.id }, "employment");
  notify(playerId, "mail", "Access card issued", "Your onboarding is complete. Your access card is active for high-level company tasks.", eventId);
  return { message: "Onboarding complete. Access card collected.", state: getState(playerId) };
}

export async function replyToMail(
  playerId: string,
  notificationId: unknown,
  text: unknown,
): Promise<{ message: string; state: ReturnType<typeof getState> }> {
  const id = typeof notificationId === "string" ? notificationId : "";
  const body = typeof text === "string" ? text.trim().slice(0, 500) : "";
  if (!id || !body) return { message: "Choose a reply.", state: getState(playerId) };
  const row = one("SELECT * FROM notifications WHERE id = ? AND player_id = ?", id, playerId);
  if (!row) return { message: "Mail not found.", state: getState(playerId) };
  run(
    `INSERT INTO notifications (id, player_id, app, title, body, event_id, read, created_at)
     VALUES (?, ?, 'mail', ?, ?, NULL, 1, ?)`,
    randomUUID(),
    playerId,
    `Reply sent - ${String(row.title)}`,
    body,
    new Date().toISOString(),
  );
  // HR feedback can continue as a message to the HR officer when a link exists.
  if (String(row.title).toLowerCase().includes("hr")) {
    const hrNpcId = "npc-hr-officer-chika";
    let rel = one("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, hrNpcId);
    if (!rel) {
      const seed = one("SELECT * FROM npcs WHERE id = ?", hrNpcId);
      if (seed) {
        run(
          `INSERT INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared)
           VALUES (?, ?, ?, 40, 50, 20, 20, 0, 0, 30, ?, ?, 'colleague', 'acquaintance', 1)`,
          randomUUID(),
          playerId,
          hrNpcId,
          "HR contact from a complaint.",
          new Date().toISOString(),
        );
      }
    }
    try {
      await sendMessage(playerId, hrNpcId, body, "phone");
    } catch {
      // Keep the reply recorded even if the message channel is unavailable.
    }
  }
  return { message: "Reply sent.", state: getState(playerId) };
}

export async function getMailReplySuggestions(
  playerId: string,
  notificationId: unknown,
): Promise<{ suggestions: string[]; state: ReturnType<typeof getState> }> {
  const id = typeof notificationId === "string" ? notificationId : "";
  const row = id ? one("SELECT * FROM notifications WHERE id = ? AND player_id = ?", id, playerId) : null;
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId)!;
  const playerName = (character.preferred_name as string) || `${character.first_name} ${character.surname}`;
  const title = row ? String(row.title) : "Corporate mail";
  const body = row ? String(row.body) : "";
  let suggestions: string[] | null = null;
  if (aiEnabled) {
    suggestions = await generateMailReplySuggestions(title, body, playerName);
  }
  if (!suggestions || suggestions.length === 0) {
    suggestions = title.toLowerCase().includes("hr")
      ? ["Thank you, I will review this.", "Could you clarify one point?", "Noted, I will follow up."]
      : ["Thank you for the update.", "Noted.", "I will act on this."];
  }
  return { suggestions, state: getState(playerId) };
}

export async function retryPendingHrComplaints(): Promise<number> {
  if (!aiEnabled) return 0;
  const rows = many("SELECT * FROM pending_hr_complaints WHERE status = 'pending' ORDER BY created_at LIMIT 4");
  if (rows.length === 0) return 0;
  let delivered = 0;
  for (const row of rows) {
    const lastTry = row.last_try_at ? Date.parse(String(row.last_try_at)) : 0;
    if (Date.now() - lastTry < 20_000) continue;
    run("UPDATE pending_hr_complaints SET last_try_at = ?, attempts = attempts + 1 WHERE id = ?", nowIso(), String(row.id));
    const playerId = String(row.player_id);
    const employment = one(
      `SELECT e.*, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id WHERE e.id = ?`,
      String(row.employment_id),
    );
    const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
    const hrNpc = one("SELECT * FROM npcs WHERE id = ?", "npc-hr-officer-chika");
    const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
    if (!employment || !character || !hrNpc || !save) {
      run("UPDATE pending_hr_complaints SET status = 'cancelled' WHERE id = ?", String(row.id));
      continue;
    }
    const now = String(save.now);
    try {
      const ctx: any = {
        npc: {
          id: hrNpc.id,
          name: hrNpc.name,
          role: hrNpc.role,
          company: null,
          personality: hrNpc.personality,
          bio: hrNpc.bio,
          knowledge: hrNpc.knowledge_scope,
        },
        player: {
          name: (character.preferred_name as string) || `${character.first_name} ${character.surname}`,
          role: employment.role,
          company: employment.company_name,
          date: now.slice(0, 10),
        },
        relationship: { trust: 40, respect: 50, loyalty: 20, rivalry: 0 },
        moment: {
          time: now,
          day: "",
          period: "work hours",
          playerLocation: "office",
          npcLocation: "office",
          together: true,
          afterHours: false,
          workHours: true,
          activity: "HR duties",
        },
        recent: [],
        memories: [],
        channel: "face_to_face",
      };
      const message = `Employee complaint (${String(row.topic)}): ${String(row.detail || "general")}. Performance index ${employment.performance ?? 50}. Salary ${employment.salary}. Assess this complaint fairly and reply as HR.`;
      const result = await generateNpcReply(ctx, message);
      if (!result?.dialogue) continue;
      run("UPDATE pending_hr_complaints SET status = 'done' WHERE id = ?", String(row.id));
      notify(playerId, "mail", "HR response", result.dialogue, null);
      delivered += 1;
    } catch (error) {
      console.error("HR complaint retry failed:", error instanceof Error ? error.message : error);
    }
  }
  return delivered;
}

export function requestPerformanceReview(playerId: string): { message: string; state: ReturnType<typeof getState> } {
  const employment = one(
    `SELECT e.*, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id
     WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('active','probation')`,
    playerId,
  );
  if (!employment) return { message: "You are not employed.", state: getState(playerId) };
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = String(save.now);
  if (isWeekendIso(now)) {
    return { message: "Reviews run on weekdays. Request a review from Monday.", state: getState(playerId) };
  }
  if (Number(employment.access_card ?? 0) !== 1) return { message: "Collect your access card during onboarding first.", state: getState(playerId) };
  const tasks = many("SELECT status, score FROM work_tasks WHERE player_id = ?", playerId);
  const done = tasks.filter((t) => t.status === "done").length;
  const failed = tasks.filter((t) => t.status === "failed" || t.status === "missed").length;
  const open = tasks.filter((t) => t.status === "open").length;
  const avgScore = tasks.filter((t) => t.score !== null).reduce((s, t) => s + Number(t.score), 0) / Math.max(1, tasks.filter((t) => t.score !== null).length);
  const performance = monthlyPerformanceFor(playerId, employment, now);
  run("UPDATE employments SET performance = ? WHERE id = ?", performance, employment.id);
  const score = clamp(Math.round(performance * 0.7 + (done * 4) - (failed * 1.5) + (Number.isFinite(avgScore) ? avgScore * 0.2 : 0)));
  const outcome = score >= 65 ? "exceeds_expectations" : score >= 45 ? "meets_expectations" : "needs_improvement";
  const note = `Review for ${employment.role} at ${employment.company_name}. Tasks done ${done}, failed ${failed}, open ${open}. Average task score ${Number.isFinite(avgScore) ? Math.round(avgScore) : 0}. Performance index ${performance}.`;
  const reviewId = randomUUID();
  run(
    `INSERT INTO performance_reviews (id, player_id, employment_id, score, outcome, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    reviewId,
    playerId,
    employment.id,
    score,
    outcome,
    note,
    now,
  );
  run("UPDATE employments SET last_review_at = ? WHERE id = ?", now, employment.id);
  const eventId = recordEvent(playerId, "work.review", { reviewId, score, outcome }, "player_action");
  run(
    `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, status)
     VALUES (?, ?, 'review', ?, ?, ?, 'done')`,
    randomUUID(),
    playerId,
    `Performance review - ${employment.role}`,
    note,
    now,
  );
  notify(playerId, "mail", `Performance review - ${employment.company_name}`, `${outcome.replace(/_/g, " ")}. Score ${score}/100. ${note}`, eventId);
  return { message: `Review recorded. Score ${score}/100.`, state: getState(playerId) };
}

/** The company this player owns, never another player's company. */
function playerOwnedCompany(playerId: string): Row | undefined {
  return one(
    `SELECT c.* FROM companies c JOIN shareholdings s ON s.company_id = c.id
     WHERE s.shareholder_id = ? AND c.player_owned = 1 AND c.status != 'sold'
     ORDER BY c.rowid LIMIT 1`,
    playerId,
  );
}

interface StaffRequirement {
  department: string;
  heads: number;
}

interface ContractTerms {
  name: string;
  department: string;
  cost: number;
  payout: number;
  days: number;
  requirements: StaffRequirement[];
  offerId?: string | null;
}

const DEAL_WINDOW_DAYS = 3;

const DEAL_CLIENTS = [
  "Adunni Retail",
  "Vantage Logistics",
  "Halcyon Energy",
  "Meridian Capital",
  "Orbit Systems",
  "Kota Retail",
  "Summit Centre Group",
  "Zenith Cement",
  "Palm Grove Estates",
  "Brightpath Schools",
  "Unity Trust Clinic",
  "Civic Square Plaza",
  "Lekota Foods",
  "Northgate Motors",
  "Royal Foam Works",
  "Greenfield Farms",
  "Coral Hotel Group",
  "Silverline Bank",
];

function mergeRequirements(list: StaffRequirement[]): StaffRequirement[] {
  const map = new Map<string, number>();
  for (const req of list) {
    const department = String(req.department ?? "").trim();
    if (!department) continue;
    map.set(department, (map.get(department) ?? 0) + Math.max(1, Math.round(Number(req.heads) || 1)));
  }
  return Array.from(map.entries()).map(([department, heads]) => ({ department, heads }));
}

function cleanRequirements(raw: unknown, fallbackDepartment: string): StaffRequirement[] {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      value = null;
    }
  }
  if (Array.isArray(value)) {
    const list = value
      .map((r: any) => ({
        department: String(r?.department ?? ""),
        heads: Math.max(1, Math.round(Number(r?.heads ?? 1))),
      }))
      .filter((r) => r.department);
    if (list.length > 0) return mergeRequirements(list);
  }
  return fallbackDepartment ? [{ department: fallbackDepartment, heads: 1 }] : [];
}

function describeRequirements(list: StaffRequirement[]): string {
  return mergeRequirements(list)
    .map((r) => `${r.heads} ${r.department}`)
    .join(", ");
}

/** Staff the company still lacks for a contract it wants to sign. */
function requirementShortfall(companyId: unknown, requirements: StaffRequirement[]): StaffRequirement[] {
  const committed = committedCompanyStaff(String(companyId));
  const missing: StaffRequirement[] = [];
  for (const req of mergeRequirements(requirements)) {
    const dept = one(
      "SELECT headcount FROM company_departments WHERE company_id = ? AND name = ?",
      companyId,
      req.department,
    );
    const free = Math.max(0, Number(dept?.headcount ?? 0) - (committed.get(req.department) ?? 0));
    const short = req.heads - free;
    if (short > 0) missing.push({ department: req.department, heads: short });
  }
  return missing;
}

function seedFrom(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function dealRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundTo(value: number, step = 5000): number {
  return Math.max(step, Math.round(value / step) * step);
}

export interface DealOffer {
  id: string;
  name: string;
  client: string;
  detail: string;
  workType: string;
  workTypeLabel: string;
  department: string;
  requirements: StaffRequirement[];
  cost: number;
  payout: number;
  profit: number;
  days: number;
  missing: StaffRequirement[];
}

export interface DealsInfo {
  offers: DealOffer[];
  refreshInDays: number;
  workType: string;
  workTypeLabel: string;
  ownType: boolean;
  totalJobs: number;
  openJobs: number;
  workTypes: { id: string; label: string }[];
}

const DEAL_POOL_SIZE = 100;
/** Jobs in each window that other firms take before the window closes. */
const DEAL_TAKEN_TOTAL = 90;

interface PoolOffer extends DealOffer {
  /** Window progress (0-1) when another firm takes this job. Above 1 means it stays open. */
  takenProgress: number;
}

function dealWindow(now: string): { window: number; refreshInDays: number; progress: number } {
  const day = Math.max(1, dayOf(now));
  const window = Math.floor((day - 1) / DEAL_WINDOW_DAYS);
  const daysIntoWindow = (day - 1) % DEAL_WINDOW_DAYS;
  const midnight = Date.parse(`${now.slice(0, 10)}T00:00:00.000Z`);
  const startMs = midnight - daysIntoWindow * 86_400_000;
  const windowMs = DEAL_WINDOW_DAYS * 86_400_000;
  const progress = Math.max(0, Math.min(1, (Date.parse(now) - startMs) / windowMs));
  return { window, refreshInDays: DEAL_WINDOW_DAYS - daysIntoWindow, progress };
}

/**
 * Build the job pool for one work type in one window. Each window holds 100
 * jobs. Other firms take the most lucrative jobs first as the window moves on,
 * so the open list shrinks if the player waits.
 */
function dealPool(type: WorkTypeDef, window: number): PoolOffer[] {
  const rng = dealRandom(seedFrom(`deals:${type.id}:${window}`));
  const templates = type.jobs.slice();
  for (let i = templates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [templates[i], templates[j]] = [templates[j], templates[i]];
  }
  const pool: PoolOffer[] = [];
  for (let i = 0; i < DEAL_POOL_SIZE; i += 1) {
    const job = templates[i % templates.length];
    const client = DEAL_CLIENTS[Math.floor(rng() * DEAL_CLIENTS.length)];
    const cost = roundTo(job.baseCost * (0.78 + rng() * 0.62), 5000);
    const payout = roundTo(cost * (1.42 + rng() * 0.68), 5000);
    const days = job.days + Math.floor(rng() * 3);
    const requirements = mergeRequirements([{ department: job.department, heads: Math.max(1, job.heads ?? 1) }]);
    pool.push({
      id: `offer-${type.id}-${window}-${i}`,
      name: job.title,
      client,
      detail: `${job.detail} Client: ${client}.`,
      workType: type.id,
      workTypeLabel: type.label,
      department: job.department,
      requirements,
      cost,
      payout,
      profit: payout - cost,
      days,
      missing: [],
      takenProgress: 2,
    });
  }
  const byProfit = pool.slice().sort((a, b) => b.profit - a.profit || b.payout - a.payout || a.id.localeCompare(b.id));
  byProfit.forEach((offer, rank) => {
    offer.takenProgress = rank < DEAL_TAKEN_TOTAL ? (rank + 1) / (DEAL_TAKEN_TOTAL + 1) : 2;
  });
  return byProfit;
}

/**
 * Jobs for the current 3-day window. Without a type it gives the jobs for the
 * player's own company type, with the staff shortfall of each job. With a type
 * it gives that work type's job board, read only for another company type.
 */
export function dealOffersFor(playerId: string, now?: string, requestedType?: string): DealsInfo {
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  const at = now ?? String(save?.now ?? "");
  const { window, refreshInDays, progress } = dealWindow(at);
  const workTypes = WORK_TYPES.map((t) => ({ id: t.id, label: t.label }));
  const company = playerOwnedCompany(playerId);
  const ownTypeId = company ? workTypeById(String(company.category_id ?? ""))?.id ?? DEFAULT_WORK_TYPE : null;
  const type = workTypeById(requestedType) ?? (ownTypeId ? workTypeById(ownTypeId) : undefined);
  if (!type) {
    return {
      offers: [],
      refreshInDays,
      workType: "",
      workTypeLabel: "",
      ownType: false,
      totalJobs: 0,
      openJobs: 0,
      workTypes,
    };
  }
  const companyId = company ? String(company.id) : null;
  const ownType = !!companyId && type.id === ownTypeId;
  if (ownType && companyId) ensureSectorDepartments(companyId, type.id);
  const accepted = new Set(
    companyId
      ? many("SELECT offer_id FROM company_projects WHERE company_id = ? AND offer_id IS NOT NULL", companyId).map((r) =>
          String(r.offer_id),
        )
      : [],
  );
  const offers = dealPool(type, window)
    .filter((offer) => progress < offer.takenProgress && !accepted.has(offer.id))
    .map((offer) => ({
      id: offer.id,
      name: offer.name,
      client: offer.client,
      detail: offer.detail,
      workType: offer.workType,
      workTypeLabel: offer.workTypeLabel,
      department: offer.department,
      requirements: offer.requirements,
      cost: offer.cost,
      payout: offer.payout,
      profit: offer.profit,
      days: offer.days,
      missing: ownType && companyId ? requirementShortfall(companyId, offer.requirements) : [],
    }));
  return {
    offers,
    refreshInDays,
    workType: type.id,
    workTypeLabel: type.label,
    ownType,
    totalJobs: DEAL_POOL_SIZE,
    openJobs: offers.length,
    workTypes,
  };
}

/** Start a contract after checking cash and the staff quota of every department. */
function startContract(playerId: string, companyId: string, terms: ContractTerms): string {
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? "");
  const company = one("SELECT * FROM companies WHERE id = ?", companyId);
  if (!company) throw new GameError("You do not own a company.", 403);
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'company' LIMIT 1", playerId);
  if (!account) throw new GameError("The company has no operating account.", 500);
  if (ledgerBalance(playerId, account.id as string) < terms.cost) {
    throw new GameError("The company account cannot cover the contract cost.");
  }
  ensureSecretaryDepartment(companyId);
  const requirements = mergeRequirements(terms.requirements);
  const missing = requirementShortfall(companyId, requirements);
  if (missing.length > 0) {
    throw new GameError(
      `Not enough free staff for this contract. Short by ${describeRequirements(missing)}. Hire more staff or finish another contract first.`,
    );
  }
  postTransaction({
    playerId,
    accountId: account.id as string,
    amount: -terms.cost,
    type: "project_cost",
    description: `Contract cost - ${terms.name}`,
    reference: `proj-${randomUUID().slice(0, 8)}`,
    timestamp: now,
  });
  const projectId = randomUUID();
  run(
    `INSERT INTO company_projects (id, company_id, name, department, cost, payout, status, started_at, ends_at, requirements, offer_id)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
    projectId,
    companyId,
    terms.name,
    terms.department,
    terms.cost,
    terms.payout,
    now,
    addDays(now, terms.days),
    JSON.stringify(requirements),
    terms.offerId ?? null,
  );
  syncCompanyCash(playerId, companyId, account.id as string);
  const eventId = recordEvent(
    playerId,
    "company.project_started",
    { companyId, templateId: terms.offerId ?? terms.name, projectId, cost: terms.cost },
    "player_action",
  );
  notify(
    playerId,
    "business",
    `Contract signed - ${terms.name}`,
    `₦${terms.cost.toLocaleString("en-NG")} committed. Staff quota: ${describeRequirements(requirements)}. Delivery is due in ${terms.days} days.`,
    eventId,
  );
  return `Contract started: ${terms.name}.`;
}

export function pursueDeal(playerId: string, dealId: unknown): { message: string; state: ReturnType<typeof getState> } {
  if (typeof dealId !== "string" || !dealId) throw new GameError("Choose a contract.");
  const activeOwned = playerOwnedCompany(playerId);
  if (!activeOwned) return { message: "DealRoom opens with company ownership.", state: getState(playerId) };
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? "");
  const board = dealOffersFor(playerId, now);
  const offer = board.offers.find((o) => o.id === dealId);
  if (!offer) {
    const otherType = WORK_TYPES.filter((t) => t.id !== board.workType).find((t) =>
      dealOffersFor(playerId, now, t.id).offers.some((o) => o.id === dealId),
    );
    if (otherType) {
      throw new GameError(
        `This job is for ${otherType.label} companies. Your company is ${board.workTypeLabel}.`,
        403,
      );
    }
    throw new GameError("That contract is no longer open. Better jobs go first, so check the new offers.", 404);
  }
  const message = startContract(playerId, String(activeOwned.id), {
    name: offer.name,
    department: offer.department,
    cost: offer.cost,
    payout: offer.payout,
    days: offer.days,
    requirements: offer.requirements,
    offerId: offer.id,
  });
  return { message, state: getState(playerId) };
}

export interface HustleTrainingNote {
  /** Game minutes after the training starts when this note unlocks. */
  atMinutes: number;
  title: string;
  body: string;
}

export interface HustleExamQuestion {
  question: string;
  options: string[];
  answer: number;
}

export interface HustleTrainingDef {
  name: string;
  provider: string;
  fee: number;
  /** Full training period in game minutes. */
  minutes: number;
  blurb: string;
  notes: HustleTrainingNote[];
  exam: HustleExamQuestion[];
  passMark: number;
}

export interface HustleJobDef {
  id: string;
  name: string;
  pay: number;
  minutes: number;
  energy: number;
  food: number;
  hydration: number;
  detail: string;
  requiresTraining: boolean;
  training?: HustleTrainingDef;
}

/**
 * City Hustle jobs and their licensing courses. Low-end jobs need no licence.
 * Licensed jobs need a training period and an exam, and pay more as the course
 * gets longer and harder. All training waiting times use game minutes.
 */
export const HUSTLE_JOBS: HustleJobDef[] = [
  {
    id: "flyer",
    name: "Street flyer hand",
    pay: 4000,
    minutes: 60,
    energy: 8,
    food: 6,
    hydration: 5,
    detail: "Hand out shop flyers at busy junctions. Low pay, no licence needed.",
    requiresTraining: false,
  },
  {
    id: "washer",
    name: "Car washer",
    pay: 5500,
    minutes: 90,
    energy: 12,
    food: 7,
    hydration: 8,
    detail: "Wash and dry cars at a roadside bay. Low pay, no licence needed.",
    requiresTraining: false,
  },
  {
    id: "cleaner",
    name: "Cleaner",
    pay: 9000,
    minutes: 90,
    energy: 16,
    food: 8,
    hydration: 8,
    detail: "Workplace cleaning shift. Induction and licence needed.",
    requiresTraining: true,
    training: {
      name: "Workplace cleaning induction",
      provider: "Lekota Facilities Training Centre",
      fee: 6000,
      minutes: 1440,
      blurb: "One full game day of cleaning safety, chemicals and site rules.",
      passMark: 2,
      notes: [
        { atMinutes: 0, title: "Lesson 1: Site rules", body: "Sign in at the supervisor's desk. Know the fire exits and the store room before you touch any equipment." },
        { atMinutes: 240, title: "Lesson 2: Personal protection", body: "Wear gloves, a mask and sensible shoes. Wash your hands before breaks and after chemical use." },
        { atMinutes: 600, title: "Lesson 3: Chemicals", body: "Never mix bleach with acid cleaners. Always dilute to the label ratio and keep bottles capped." },
        { atMinutes: 1000, title: "Lesson 4: Wet floors", body: "Put out a wet floor sign before mopping. Clean from the back of the room toward the door." },
        { atMinutes: 1380, title: "Lesson 5: Exam brief", body: "Check every room against the cleaning sheet. The exam covers site rules, protection and chemicals." },
      ],
      exam: [
        { question: "What must you place before mopping a floor?", options: ["A wet floor sign", "A chair", "A bucket of bleach"], answer: 0 },
        { question: "What should you never mix with bleach?", options: ["Water", "Acid cleaners", "Dish soap"], answer: 1 },
        { question: "Which protection is needed for chemical cleaning?", options: ["Gloves and a mask", "Sunglasses", "No protection"], answer: 0 },
      ],
    },
  },
  {
    id: "courier",
    name: "Courier",
    pay: 13000,
    minutes: 90,
    energy: 12,
    food: 8,
    hydration: 8,
    detail: "Short parcel runs across districts. Dispatch course and licence needed.",
    requiresTraining: true,
    training: {
      name: "Courier dispatch course",
      provider: "Lekota Logistics Institute",
      fee: 10000,
      minutes: 2880,
      blurb: "Two game days of parcels, addresses, proof of delivery and care.",
      passMark: 2,
      notes: [
        { atMinutes: 0, title: "Lesson 1: The parcel desk", body: "Check the sender, the receiver and the phone number before a parcel leaves the desk." },
        { atMinutes: 480, title: "Lesson 2: Address checks", body: "Read the address twice. If a landmark is unclear, call the receiver before you ride." },
        { atMinutes: 1200, title: "Lesson 3: Packing and fragile items", body: "Keep fragile parcels upright and on top. Never put heavy loads on top of boxes." },
        { atMinutes: 1900, title: "Lesson 4: Weather and delays", body: "Rain slows every road. Leave early on wet days and keep parcels dry under the cover." },
        { atMinutes: 2600, title: "Lesson 5: Proof of delivery", body: "Get a name and a signature or photo at handover. Never drop a parcel at a gate without consent." },
        { atMinutes: 2820, title: "Lesson 6: Exam brief", body: "The exam asks about address checks, fragile loads and proof of delivery." },
      ],
      exam: [
        { question: "When must you call the receiver?", options: ["When the address or landmark is unclear", "After the parcel is dropped", "Never"], answer: 0 },
        { question: "Where do fragile parcels go?", options: ["At the bottom of the load", "On top and upright", "In the rain"], answer: 1 },
        { question: "What proves a parcel was delivered?", options: ["A name and signature or photo at handover", "A guess", "Nothing"], answer: 0 },
      ],
    },
  },
  {
    id: "delivery",
    name: "Delivery rider",
    pay: 18000,
    minutes: 120,
    energy: 18,
    food: 10,
    hydration: 12,
    detail: "Motorbike runs, stairs, heat and deadlines. Rider course and licence needed.",
    requiresTraining: true,
    training: {
      name: "Delivery rider course",
      provider: "Lekota Road Safety Academy",
      fee: 14000,
      minutes: 4320,
      blurb: "Three game days of road safety, routing, food handling and customer care.",
      passMark: 2,
      notes: [
        { atMinutes: 0, title: "Lesson 1: Helmet and bike check", body: "Check brakes, lights, tyres and helmet before every shift. A loose strap is not safe." },
        { atMinutes: 720, title: "Lesson 2: Road position", body: "Ride with the flow, keep a gap from parked cars and signal before every turn." },
        { atMinutes: 1800, title: "Lesson 3: Hot food and spills", body: "Keep hot food level and sealed. Spilled food is a failed delivery." },
        { atMinutes: 2900, title: "Lesson 4: Route planning", body: "Group orders by district. Check the route before you leave the restaurant." },
        { atMinutes: 3900, title: "Lesson 5: Customer handover", body: "Confirm the order number at the door. Be polite even when the wait is long." },
        { atMinutes: 4260, title: "Lesson 6: Exam brief", body: "The exam covers safety checks, hot food handling and handover." },
      ],
      exam: [
        { question: "What do you check before a rider shift?", options: ["Brakes, lights, tyres and helmet", "Only the fuel", "Nothing"], answer: 0 },
        { question: "How should hot food be carried?", options: ["Tilted to save space", "Level and sealed", "Open to cool"], answer: 1 },
        { question: "What confirms the right order at the door?", options: ["The order number", "The price only", "The colour of the bag"], answer: 0 },
      ],
    },
  },
  {
    id: "security",
    name: "Security guard",
    pay: 26000,
    minutes: 240,
    energy: 12,
    food: 8,
    hydration: 6,
    detail: "Standing watch, rounds and gate checks. Guard course and licence needed.",
    requiresTraining: true,
    training: {
      name: "Security guard course",
      provider: "Lekota Security Training School",
      fee: 18000,
      minutes: 5760,
      blurb: "Four game days of gate control, patrols, incident reports and lawful conduct.",
      passMark: 2,
      notes: [
        { atMinutes: 0, title: "Lesson 1: The gate log", body: "Record every visitor's name, time and host. Never wave a stranger through." },
        { atMinutes: 900, title: "Lesson 2: Patrol rounds", body: "Walk the route in order and check gates, lights and locks. Note the time at each point." },
        { atMinutes: 2400, title: "Lesson 3: Incident reports", body: "Write what you saw, where and when. Keep to facts and do not guess the cause." },
        { atMinutes: 3800, title: "Lesson 4: Calm de-escalation", body: "Speak slowly and keep space. Call for support before a situation turns violent." },
        { atMinutes: 5100, title: "Lesson 5: Limits of your role", body: "A guard observes, reports and protects. You do not punish or search without lawful authority." },
        { atMinutes: 5700, title: "Lesson 6: Exam brief", body: "The exam covers the gate log, incident reports and the limits of a guard's power." },
      ],
      exam: [
        { question: "What must be logged at the gate?", options: ["Visitor name, time and host", "Only your lunch time", "Nothing"], answer: 0 },
        { question: "How should an incident report be written?", options: ["With facts, place and time", "With guesses about motive", "As a joke"], answer: 0 },
        { question: "What is a guard's role?", options: ["Observe, report and protect", "Punish suspects", "Search anyone"], answer: 0 },
      ],
    },
  },
  {
    id: "market",
    name: "Market trader",
    pay: 28000,
    minutes: 180,
    energy: 14,
    food: 12,
    hydration: 10,
    detail: "Run a stall, price goods and handle buyers. Trading course and licence needed.",
    requiresTraining: true,
    training: {
      name: "Market trading course",
      provider: "New Market Traders Association",
      fee: 20000,
      minutes: 7200,
      blurb: "Five game days of stall permits, pricing, weights, records and customer care.",
      passMark: 2,
      notes: [
        { atMinutes: 0, title: "Lesson 1: Stall permit", body: "Pay the stall fee and keep the permit visible. A trader without a permit is moved on." },
        { atMinutes: 1200, title: "Lesson 2: Pricing", body: "Know your cost per item before you set a price. Leave room for waste and slow days." },
        { atMinutes: 3000, title: "Lesson 3: Weights and measures", body: "Use a stamped scale. Never sell short weight; buyers check and report it." },
        { atMinutes: 4800, title: "Lesson 4: Records", body: "Write every sale and purchase in the daily book. Count the cash at closing." },
        { atMinutes: 6500, title: "Lesson 5: Handling disputes", body: "Stay calm, show the receipt and exchange spoiled goods from the same batch." },
        { atMinutes: 7140, title: "Lesson 6: Exam brief", body: "The exam covers permits, scale accuracy and sales records." },
      ],
      exam: [
        { question: "What must stay visible at your stall?", options: ["Your stall permit", "Your phone", "A price list only"], answer: 0 },
        { question: "What scale must you use?", options: ["A stamped scale", "Any rough guess", "A broken scale"], answer: 0 },
        { question: "What do you write in the daily book?", options: ["Every sale and purchase", "Only the date", "Nothing"], answer: 0 },
      ],
    },
  },
  {
    id: "taxi",
    name: "Taxi driver",
    pay: 38000,
    minutes: 180,
    energy: 14,
    food: 8,
    hydration: 6,
    detail: "City rounds, traffic and long hours behind the wheel. Driving school and licence needed.",
    requiresTraining: true,
    training: {
      name: "Taxi driving school",
      provider: "Lekota Driver Training Centre",
      fee: 26000,
      minutes: 10080,
      blurb: "Seven game days of driving rules, fares, passenger care and vehicle checks.",
      passMark: 2,
      notes: [
        { atMinutes: 0, title: "Lesson 1: Papers and insurance", body: "A taxi needs a valid driving licence, road tax and passenger insurance before the first fare." },
        { atMinutes: 1500, title: "Lesson 2: Vehicle checks", body: "Check tyres, brakes, lights, horn and mirrors every morning. Do not drive with a fault." },
        { atMinutes: 3600, title: "Lesson 3: Traffic rules", body: "Obey lights, speed limits and junctions. Never fight for a turn on a busy road." },
        { atMinutes: 5800, title: "Lesson 4: Fares", body: "Agree the fare or use the meter before the trip starts. Give change and a clear receipt." },
        { atMinutes: 8000, title: "Lesson 5: Passengers", body: "Be polite, keep the cab clean and let passengers belt up. Refuse a request that breaks the law." },
        { atMinutes: 9700, title: "Lesson 6: Fatigue", body: "Rest after long hours. A tired driver misses signs and brakes too late." },
        { atMinutes: 10020, title: "Lesson 7: Exam brief", body: "The exam covers papers, fares, traffic rules and fatigue." },
      ],
      exam: [
        { question: "What must a taxi have before the first fare?", options: ["Licence, road tax and passenger insurance", "A new paint job", "A loud horn"], answer: 0 },
        { question: "When should the fare be agreed?", options: ["Before the trip starts", "After the trip ends", "Never"], answer: 0 },
        { question: "What do you do after long hours of driving?", options: ["Rest", "Drive faster", "Ignore tiredness"], answer: 0 },
      ],
    },
  },
];

function hustleJob(jobId: unknown): HustleJobDef {
  const job = HUSTLE_JOBS.find((j) => j.id === jobId);
  if (!job) throw new GameError("Choose a hustle job.");
  return job;
}

function hasHustleLicence(playerId: string, jobId: string): boolean {
  return Boolean(one("SELECT id FROM hustle_licenses WHERE player_id = ? AND job_id = ?", playerId, jobId));
}

/** Move a finished training period to the exam stage and tell the player. */
export function advanceHustleTrainings(playerId: string, now: string): number {
  const ready = many(
    "SELECT * FROM hustle_trainings WHERE player_id = ? AND status = 'active' AND ends_at <= ?",
    playerId,
    now,
  );
  for (const row of ready) {
    run("UPDATE hustle_trainings SET status = 'exam' WHERE id = ?", row.id);
    notify(
      playerId,
      "training",
      `${String(row.name)} - exam ready`,
      `You finished the lectures for ${String(row.name)}. Open the Training app and take the exam.`, 
      null,
      { sender: String(row.provider), action: "/phone/training", priority: "high" },
    );
  }
  return ready.length;
}

/** City Hustle jobs, licences and the one active training, read at the save clock. */
export function hustleOverview(playerId: string) {
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  const now = String(save?.now ?? nowIso());
  advanceHustleTrainings(playerId, now);
  const nowMs = Date.parse(now);
  const licenseRows = many(
    "SELECT job_id, licensed_at, score FROM hustle_licenses WHERE player_id = ? ORDER BY licensed_at DESC",
    playerId,
  );
  const licensedIds = new Set(licenseRows.map((r) => String(r.job_id)));
  const activeRow = one(
    "SELECT * FROM hustle_trainings WHERE player_id = ? AND status IN ('active','exam') ORDER BY created_at DESC LIMIT 1",
    playerId,
  );
  let activeTraining: Record<string, unknown> | null = null;
  if (activeRow) {
    const job = HUSTLE_JOBS.find((j) => j.id === String(activeRow.job_id));
    const t = job?.training;
    if (job && t) {
      const startMs = Date.parse(String(activeRow.started_at));
      const endMs = Date.parse(String(activeRow.ends_at));
      const total = Math.max(1, t.minutes);
      const elapsed = Math.max(0, Math.min(total, Math.floor((nowMs - startMs) / 60_000)));
      const examReady = nowMs >= endMs || String(activeRow.status) === "exam";
      const notes = t.notes.map((n) => {
        const atMs = startMs + n.atMinutes * 60_000;
        return {
          at: new Date(atMs).toISOString(),
          atMinutes: n.atMinutes,
          title: n.title,
          body: n.body,
          unlocked: nowMs >= atMs,
        };
      });
      const unlocked = notes.filter((n) => n.unlocked);
      activeTraining = {
        id: String(activeRow.id),
        jobId: job.id,
        jobName: job.name,
        name: t.name,
        provider: t.provider,
        fee: t.fee,
        startedAt: String(activeRow.started_at),
        endsAt: String(activeRow.ends_at),
        status: examReady ? "exam" : "active",
        attempts: Number(activeRow.attempts ?? 0),
        lastScore: activeRow.last_score === null || activeRow.last_score === undefined ? null : Number(activeRow.last_score),
        totalMinutes: total,
        elapsedMinutes: elapsed,
        remainingMinutes: Math.max(0, total - elapsed),
        progressPct: Math.round((elapsed / total) * 100),
        examReady,
        passMark: t.passMark,
        notes,
        currentNote: unlocked.length > 0 ? unlocked[unlocked.length - 1] : null,
        paper: examReady ? t.exam.map((q) => ({ question: q.question, options: q.options })) : [],
      };
    }
  }
  return {
    now,
    jobs: HUSTLE_JOBS.map((job) => {
      const licensed = !job.requiresTraining || licensedIds.has(job.id);
      return {
        id: job.id,
        name: job.name,
        pay: job.pay,
        payPerHour: Math.round(job.pay / (job.minutes / 60)),
        minutes: job.minutes,
        energy: job.energy,
        food: job.food,
        hydration: job.hydration,
        detail: job.detail,
        requiresTraining: job.requiresTraining,
        licensed,
        needsLicence: job.requiresTraining && !licensedIds.has(job.id),
        training: job.training
          ? {
              name: job.training.name,
              provider: job.training.provider,
              fee: job.training.fee,
              minutes: job.training.minutes,
              days: Math.round((job.training.minutes / 1440) * 10) / 10,
              blurb: job.training.blurb,
              passMark: job.training.passMark,
              questions: job.training.exam.length,
            }
          : null,
      };
    }),
    licenses: licenseRows.map((r) => {
      const job = HUSTLE_JOBS.find((j) => j.id === String(r.job_id));
      return {
        jobId: String(r.job_id),
        name: job?.name ?? String(r.job_id),
        licensedAt: String(r.licensed_at),
        score: Number(r.score ?? 0),
      };
    }),
    activeTraining,
  };
}

export function trainingOverview(playerId: string) {
  tickPlayerTime(playerId);
  return { programs: listTrainingPrograms(playerId), hustle: hustleOverview(playerId) };
}

export function startHustleTraining(playerId: string, jobIdRaw: unknown): { message: string; state: ReturnType<typeof getState> } {
  if (typeof jobIdRaw !== "string") throw new GameError("Choose a job to train for.");
  const job = hustleJob(jobIdRaw);
  if (!job.requiresTraining || !job.training) {
    throw new GameError(`${job.name} needs no licence. You can start a shift now.`);
  }
  const training = job.training;
  tickPlayerTime(playerId);
  if (hasHustleLicence(playerId, job.id)) {
    throw new GameError(`You already hold the licence for ${job.name}.`);
  }
  const active = one(
    "SELECT name FROM hustle_trainings WHERE player_id = ? AND status IN ('active','exam') ORDER BY created_at DESC LIMIT 1",
    playerId,
  );
  if (active) {
    throw new GameError(`Only one training at a time. Finish ${String(active.name)} first.`);
  }
  const pending = one("SELECT name FROM pending_trainings WHERE player_id = ? AND status = 'pending' LIMIT 1", playerId);
  if (pending) {
    throw new GameError(`Only one training at a time. Finish ${String(pending.name)} first.`);
  }
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = String(save.now);
  const personal = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!personal) throw new GameError("No personal account.", 500);
  if (training.fee > 0 && ledgerBalance(playerId, personal.id as string) < training.fee) {
    throw new GameError(`You cannot afford the ${training.name} fee of ₦${training.fee.toLocaleString("en-NG")}.`);
  }
  if (training.fee > 0) {
    postTransaction({
      playerId,
      accountId: personal.id as string,
      amount: -training.fee,
      type: "training_fee",
      description: `Training - ${training.name}`,
      reference: `hustle-train-${job.id}-${Date.now()}`,
      timestamp: now,
    });
  }
  const endsAt = addMinutes(now, training.minutes);
  run(
    `INSERT INTO hustle_trainings (id, player_id, job_id, name, provider, started_at, ends_at, status, attempts, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 0, ?)`,
    randomUUID(),
    playerId,
    job.id,
    training.name,
    training.provider,
    now,
    endsAt,
    now,
  );
  const eventId = recordEvent(playerId, "hustle.training_started", { jobId: job.id, name: training.name, endsAt }, "player_action");
  notify(
    playerId,
    "training",
    `Training started - ${training.name}`,
    `${training.provider}. The course runs for ${Math.round((training.minutes / 1440) * 10) / 10} game days. Open the Training app for the lecture notes.`,
    eventId,
    { sender: training.provider, action: "/phone/training" },
  );
  return {
    message: `Registered for ${training.name}. Training ends ${endsAt.slice(0, 16).replace("T", " ")}. Lecture notes unlock as time passes.`,
    state: getState(playerId),
  };
}

export function submitHustleExam(
  playerId: string,
  jobIdRaw: unknown,
  answersRaw: unknown,
): { passed: boolean; score: number; message: string; state: ReturnType<typeof getState> } {
  if (typeof jobIdRaw !== "string") throw new GameError("Choose a job exam.");
  const job = hustleJob(jobIdRaw);
  if (!job.requiresTraining || !job.training) throw new GameError(`${job.name} needs no licence exam.`);
  const training = job.training;
  tickPlayerTime(playerId);
  const row = one(
    "SELECT * FROM hustle_trainings WHERE player_id = ? AND job_id = ? AND status IN ('active','exam') ORDER BY created_at DESC LIMIT 1",
    playerId,
    job.id,
  );
  if (!row) {
    if (hasHustleLicence(playerId, job.id)) throw new GameError(`You already hold the licence for ${job.name}.`);
    throw new GameError(`Start the ${training.name} in the Training app first.`);
  }
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = String(save.now);
  const endMs = Date.parse(String(row.ends_at));
  if (Date.parse(now) < endMs) {
    const left = Math.max(1, Math.ceil((endMs - Date.parse(now)) / 60_000));
    const hours = Math.floor(left / 60);
    const mins = left % 60;
    throw new GameError(`The training period is not finished. The exam opens in ${hours}h ${mins}m of game time.`);
  }
  const answers = Array.isArray(answersRaw) ? answersRaw.map((a) => Number(a)) : [];
  let correct = 0;
  training.exam.forEach((q, i) => {
    if (Number.isInteger(answers[i]) && answers[i] === q.answer) correct += 1;
  });
  const totalQ = training.exam.length;
  const score = Math.round((correct / Math.max(1, totalQ)) * 100);
  const passed = correct >= training.passMark;
  // The exam takes 30 game minutes, whether it passes or fails.
  const examAt = addMinutes(now, 30);
  run("UPDATE saves SET now = ?, day = ? WHERE player_id = ?", examAt, dayOf(examAt), playerId);
  runDaysBetween(playerId, now, examAt);
  const eventIdBase = { jobId: job.id, name: training.name, correct, total: totalQ, score };
  if (passed) {
    run("UPDATE hustle_trainings SET status = 'passed', last_score = ? WHERE id = ?", score, row.id);
    run(
      `INSERT INTO hustle_licenses (id, player_id, job_id, licensed_at, score) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(player_id, job_id) DO UPDATE SET licensed_at = excluded.licensed_at, score = excluded.score`,
      randomUUID(),
      playerId,
      job.id,
      examAt,
      score,
    );
    const eventId = recordEvent(playerId, "hustle.licensed", eventIdBase, "player_action");
    notify(
      playerId,
      "training",
      `Licence issued - ${job.name}`,
      `You passed the ${training.name} exam with ${correct}/${totalQ}. Your ${job.name} licence is active. City Hustle now accepts you for ${job.name} shifts.`,
      eventId,
      { sender: training.provider, action: "/phone/hustle", priority: "high" },
    );
    return {
      passed: true,
      score,
      message: `Exam passed ${correct}/${totalQ}. ${job.name} licence issued. City Hustle shifts for ${job.name} are now unlocked.`,
      state: getState(playerId),
    };
  }
  // Failure restarts the full training period from the start.
  const restartEnd = addMinutes(examAt, training.minutes);
  run(
    "UPDATE hustle_trainings SET started_at = ?, ends_at = ?, status = 'active', attempts = attempts + 1, last_score = ? WHERE id = ?",
    examAt,
    restartEnd,
    score,
    row.id,
  );
  const eventId = recordEvent(playerId, "hustle.exam_failed", eventIdBase, "player_action");
  notify(
    playerId,
    "training",
    `Exam failed - ${training.name} restarted`,
    `You scored ${correct}/${totalQ}. The course restarts from day one. Read the lecture notes again and retake the exam when the period ends.`,
    eventId,
    { sender: training.provider, action: "/phone/training", priority: "high" },
  );
  return {
    passed: false,
    score,
    message: `Exam failed ${correct}/${totalQ}. ${training.name} restarts from day one. Read the notes again during the new training period.`,
    state: getState(playerId),
  };
}

export interface TrainingProgram {
  id: string;
  name: string;
  provider: string;
  kind: "skill" | "attribute";
  cost: number;
  days: number;
  blurb: string;
  boost: Record<string, number>;
}

export function listTrainingPrograms(playerId: string): TrainingProgram[] {
  const employment = one(
    `SELECT e.*, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id
     WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('active','probation')`,
    playerId,
  );
  const programs: TrainingProgram[] = [
    { id: "office-basics", name: "Office systems and filing", provider: "Meridian Learning Centre", kind: "skill", cost: 25000, days: 3, blurb: "Sharpen the daily office routine.", boost: { office: 6, discipline: 1 } },
    { id: "analysis-bootcamp", name: "Data and analysis bootcamp", provider: "City Professional Centre", kind: "skill", cost: 60000, days: 5, blurb: "Numbers, reports and clear thinking.", boost: { analysis: 8, intelligence: 2 } },
    { id: "leadership-lab", name: "Leadership lab", provider: "Meridian HR Academy", kind: "attribute", cost: 80000, days: 7, blurb: "Lead a team without shouting.", boost: { leadership: 3, communication: 2 } },
    { id: "negotiation-clinic", name: "Negotiation clinic", provider: "Trade Institute NGO", kind: "attribute", cost: 45000, days: 4, blurb: "Terms, trade-offs and closing.", boost: { negotiation: 3, communication: 1 } },
    { id: "tech-foundations", name: "Technology foundations", provider: "Innovation Hub", kind: "skill", cost: 70000, days: 6, blurb: "Tools, systems and debugging habits.", boost: { engineering: 8, intelligence: 1, creativity: 1 } },
    { id: "community-outreach", name: "Community outreach", provider: "Lekota Citizens NGO", kind: "attribute", cost: 15000, days: 2, blurb: "Service, patience and public trust.", boost: { networking: 2, professionalism: 2, service: 4 } },
  ];
  // Employers open an extra in-house programme for staff.
  if (employment) {
    programs.push({
      id: "employer-inhouse",
      name: `${employment.company_name} in-house training`,
      provider: String(employment.company_name),
      kind: "skill",
      cost: 0,
      days: 4,
      blurb: "Paid for by your employer. Builds the skill behind your role.",
      boost: { [skillKeyFor(String(employment.department), String(employment.role))]: 6, professionalism: 1 },
    });
  }
  return programs;
}

export function startTraining(playerId: string, programId: unknown): { message: string; state: ReturnType<typeof getState> } {
  if (typeof programId !== "string") throw new GameError("Choose a programme.");
  const programs = listTrainingPrograms(playerId);
  const program = programs.find((p) => p.id === programId);
  if (!program) throw new GameError("Programme not found.", 404);
  // One training at a time, across every training route.
  const activeHustle = one(
    "SELECT name FROM hustle_trainings WHERE player_id = ? AND status IN ('active','exam') ORDER BY created_at DESC LIMIT 1",
    playerId,
  );
  if (activeHustle) {
    throw new GameError(`Only one training at a time. Finish ${String(activeHustle.name)} first.`);
  }
  const pendingProgramme = one("SELECT name FROM pending_trainings WHERE player_id = ? AND status = 'pending' LIMIT 1", playerId);
  if (pendingProgramme) {
    throw new GameError(`Only one training at a time. Finish ${String(pendingProgramme.name)} first.`);
  }
  const personal = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!personal) throw new GameError("No personal account.", 500);
  if (program.cost > 0 && ledgerBalance(playerId, personal.id as string) < program.cost) {
    throw new GameError("You cannot afford this programme.");
  }
  if (program.cost > 0) {
    postTransaction({
      playerId,
      accountId: personal.id as string,
      amount: -program.cost,
      type: "training_fee",
      description: `Training - ${program.name}`,
      reference: `train-${program.id}-${Date.now()}`,
      timestamp: nowIso(),
    });
  }
  // Schedule the boosts to land after the programme length in game days. No
  // clock is advanced here; the effects apply when that day is reached.
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = String(save.now);
  const applyAt = addDays(now, program.days);
  run(
    `INSERT INTO pending_trainings (id, player_id, program_id, name, provider, boost, apply_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    randomUUID(),
    playerId,
    program.id,
    program.name,
    program.provider,
    JSON.stringify(program.boost),
    applyAt,
    now,
  );
  const eventId = recordEvent(playerId, "training.started", { programId: program.id, applyAt }, "player_action");
  notify(playerId, "mail", `Training started - ${program.name}`, `You enrolled in ${program.name} with ${program.provider}. Effects land in ${program.days} game days.`, eventId);
  return { message: `Enrolled in ${program.name}. Effects land in ${program.days} game days.`, state: getState(playerId) };
}

const TRAINING_ATTRIBUTES = new Set([
  "intelligence",
  "communication",
  "leadership",
  "negotiation",
  "creativity",
  "networking",
  "discipline",
  "professionalism",
]);

function applyTrainingBoost(playerId: string, boost: Record<string, number>, now: string) {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [k, v] of Object.entries(boost)) {
    if (TRAINING_ATTRIBUTES.has(k)) {
      sets.push(`${k} = MIN(99, ${k} + ?)`);
      params.push(v);
    } else {
      const row = one("SELECT * FROM player_skills WHERE player_id = ? AND skill = ?", playerId, k);
      if (row) {
        run(
          "UPDATE player_skills SET level = MIN(99, level + ?), uses = uses + 1, last_used_at = ? WHERE player_id = ? AND skill = ?",
          v,
          now,
          playerId,
          k,
        );
      } else {
        run(
          "INSERT INTO player_skills (player_id, skill, level, uses, last_used_at) VALUES (?, ?, ?, 1, ?)",
          playerId,
          k,
          30 + v,
          now,
        );
      }
    }
  }
  if (sets.length > 0) {
    params.push(playerId);
    run(`UPDATE characters SET ${sets.join(", ")} WHERE player_id = ?`, ...params);
  }
}

export function applyPendingTrainings(playerId: string, now: string): number {
  const rows = many(
    "SELECT * FROM pending_trainings WHERE player_id = ? AND status = 'pending' AND apply_at <= ?",
    playerId,
    now,
  );
  let applied = 0;
  for (const row of rows) {
    try {
      const boost = JSON.parse(String(row.boost || "{}")) as Record<string, number>;
      applyTrainingBoost(playerId, boost, now);
      run("UPDATE pending_trainings SET status = 'done' WHERE id = ?", String(row.id));
      const eventId = recordEvent(playerId, "training.completed", { programId: row.program_id }, "simulation");
      notify(playerId, "mail", `Training complete - ${row.name}`, `You finished ${row.name} with ${row.provider}.`, eventId);
      applied += 1;
    } catch (error) {
      console.error("Training apply failed:", error instanceof Error ? error.message : error);
    }
  }
  return applied;
}

export function recordEvent(
  playerId: string,
  type: string,
  payload: Record<string, unknown>,
  source = "simulation",
): string {
  const id = randomUUID();
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  const stamp = save?.now ? String(save.now) : nowIso();
  run(
    `INSERT INTO game_events (id, player_id, type, payload, source, visibility, created_at)
     VALUES (?, ?, ?, ?, ?, 'player', ?)`,
    id,
    playerId,
    type,
    JSON.stringify(payload),
    source,
    stamp,
  );
  return id;
}

function addPost(playerId: string, authorName: string, authorRole: string, body: string, eventId: string | null, createdAt: string) {
  run(
    `INSERT INTO posts (id, player_id, author_name, author_role, body, source_event_id, likes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    playerId,
    authorName,
    authorRole,
    body,
    eventId,
    Math.floor(Math.random() * 40) + 3,
    createdAt,
  );
}

export function createPlayerPost(playerId: string, rawBody: unknown) {
  const body = typeof rawBody === "string" ? rawBody.trim() : "";
  if (body.length < 2 || body.length > 280) throw new GameError("A post must be 2-280 characters.");
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  const character = one("SELECT first_name, surname, preferred_name FROM characters WHERE player_id = ?", playerId);
  if (!character) throw new GameError("Character not found.", 404);
  const employment = one(
    `SELECT e.role, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id
     WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('probation','active')
     ORDER BY e.start_date DESC LIMIT 1`,
    playerId,
  );
  const name = (character.preferred_name as string) || `${character.first_name} ${character.surname}`;
  const role = employment ? `${employment.role} · ${employment.company_name}` : "Job seeker · Lekota";
  run(
    `INSERT INTO posts (id, player_id, author_name, author_role, body, source_event_id, likes, created_at, kind)
     VALUES (?, ?, ?, ?, ?, NULL, 0, ?, 'player')`,
    randomUUID(),
    playerId,
    name,
    role,
    body,
    save.now,
  );
  return { message: "Posted to UniConnect." };
}

/** Toggle one love reaction. The server stores the count and the per-player mark. */
export function togglePostLike(playerId: string, postId: unknown) {
  if (typeof postId !== "string") throw new GameError("Choose a post.");
  const post = one("SELECT id FROM posts WHERE id = ? AND player_id = ?", postId, playerId);
  if (!post) throw new GameError("Post not found.", 404);
  const existing = one("SELECT 1 FROM post_likes WHERE player_id = ? AND post_id = ?", playerId, postId);
  if (existing) {
    run("DELETE FROM post_likes WHERE player_id = ? AND post_id = ?", playerId, postId);
    run("UPDATE posts SET likes = MAX(0, likes - 1) WHERE id = ?", postId);
    return { liked: false };
  }
  run("INSERT INTO post_likes (player_id, post_id, created_at) VALUES (?, ?, ?)", playerId, postId, nowIso());
  run("UPDATE posts SET likes = likes + 1 WHERE id = ?", postId);
  return { liked: true };
}

function seedStaticWorld() {
  for (const c of COMPANIES) {
    run(
      `INSERT OR IGNORE INTO companies (id, name, industry, status, valuation, cash, debt, reputation, headquarters, founded_year, employees, player_owned)
       VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, 0)`,
      c.id,
      c.name,
      c.industry,
      c.valuation,
      c.cash,
      c.debt,
      c.reputation,
      c.hq,
      c.founded,
      c.employees,
    );
  }
  for (const b of BUSINESSES) {
    run(
      `INSERT OR IGNORE INTO businesses (id, name, type, centre_id, owner_npc_id, employee_ids, opening_hours, rest_day, holiday_open, inventory, condition, reputation)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      b.id,
      b.name,
      b.type,
      b.centreId,
      b.ownerNpcId,
      JSON.stringify(b.employeeNpcIds),
      b.openingHours,
      b.restDay,
      b.holidayOpen ? 1 : 0,
      JSON.stringify(b.inventory),
      b.condition,
      b.reputation,
    );
    run(`UPDATE businesses SET inventory = ? WHERE id = ?`, JSON.stringify(b.inventory), b.id);
  }

  for (const n of ALL_NPCS) {
    run(
      `INSERT OR IGNORE INTO npcs (id, name, role, company_id, age, personality, bio, location_id, knowledge_scope, neighbourhood_id, school_id, education_level, health_facility_id, health_status, religion, religious_institution_id, sport_facility_id, sport_interest, civic_institution_id, corporate_location_id, extra, gender)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      n.id,
      n.name,
      n.role,
      n.companyId,
      n.age,
      n.personality,
      n.bio,
      n.locationId,
      n.knows,
      n.neighbourhoodId,
      n.schoolId,
      n.educationLevel,
      n.healthFacilityId,
      n.healthStatus ?? "healthy",
      n.religion,
      n.religiousInstitutionId,
      n.sportFacilityId,
      n.sportInterest,
      n.civicInstitutionId,
      n.corporateLocationId,
      n.extra ? 1 : 0,
      genderForNpc(n.name),
    );
    run(`UPDATE npcs SET neighbourhood_id = ?, school_id = ?, education_level = ?, health_facility_id = ?, health_status = ?, religion = ?, religious_institution_id = ?, sport_facility_id = ?, sport_interest = ?, civic_institution_id = ?, corporate_location_id = ?, extra = ?, gender = ? WHERE id = ?`, n.neighbourhoodId, n.schoolId, n.educationLevel, n.healthFacilityId, n.healthStatus ?? "healthy", n.religion, n.religiousInstitutionId, n.sportFacilityId, n.sportInterest, n.civicInstitutionId, n.corporateLocationId, n.extra ? 1 : 0, genderForNpc(n.name), n.id);
    const existing = one("SELECT id FROM employments WHERE person_id = ?", n.id);
    if (!existing && n.companyId) {
      run(
        `INSERT INTO employments (id, company_id, person_id, person_kind, role, department, salary, start_date, status)
         VALUES (?, ?, ?, 'npc', ?, ?, ?, ?, 'active')`,
        randomUUID(),
        n.companyId,
        n.id,
        n.role,
        "Management",
        0,
        "2020-01-01T00:00:00.000Z",
      );
    }
  }
  for (const v of VACANCIES) {
    run(
      `INSERT OR IGNORE INTO vacancies (id, company_id, title, department, salary_min, salary_max, requirements, location_id, level, status, posted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
      v.id,
      v.companyId,
      v.title,
      v.department,
      v.salaryMin,
      v.salaryMax,
      v.requirements,
      v.locationId,
      v.level,
      START_TIME,
    );
  }
}
// Rename NPCs that had a unisex first name. IDs stay stable for old saves.
const RENAMED_NPCS: [string, string][] = [
  ["Tolu Adebayo", "Sarah Adebayo"],
  ["Bola Fashola", "Catherine Fashola"],
  ["Taiwo Adebayo", "Stephen Adebayo"],
  ["Chika Okafor", "Rachel Okafor"],
  ["Yemi Bello", "David Bello"],
  ["Tola Adebayo", "Helen Adebayo"],
  ["Chidera Nwosu", "Evelyn Nwosu"],
  ["Tosin Alade", "Joy Alade"],
  ["Bola Ogunleye", "Rebecca Ogunleye"],
  ["Ekene Obi", "Eric Obi"],
  ["Kelechi Ndukwe", "Kenneth Ndukwe"],
  ["Onyeka Umeh", "Charles Umeh"],
  ["Kehinde Balogun", "Matthew Balogun"],
  ["Bukola Ajayi", "Abigail Ajayi"],
  ["Temi Hope", "Mary Hope"],
  ["Efe Oghene", "Edward Oghene"],
  ["Seyi Adegoke", "Samuel Adegoke"],
  ["Bola Akin", "Grace Akin"],
  ["Ola Fashola", "Peter Fashola"],
];
for (const [oldName, newName] of RENAMED_NPCS) {
  run("UPDATE npcs SET name = ? WHERE name = ?", newName, oldName);
}
run("UPDATE npcs SET name = 'Patrick Ndukwe' WHERE id = 'npc-venue-arcade-manager' AND name = 'Kelechi Ndukwe'");
seedStaticWorld();
// Homes, dates of birth and family links for every resident.
ensureHouseholds();
backfillBirthDates();
// Log bad stored genders before the backfill fixes them.
auditGendersAtStartup();
backfillGenders();
backfillPlayerGenders();
// Kemi starts as a 24-year-old. Repair older saves that seeded her at 29.
run(
  "UPDATE npcs SET age = 24, birth_date = ? WHERE id = 'npc-kemi' AND (age = 29 OR birth_date IS NULL)",
  new Date(Date.UTC(2001, 5, 15)).toISOString(),
);
ensureOrphans();
ensureShopStaff();
assignHouseholds();
disperseResidents();
ensureBisiDistance();
ensureListings();
ensureSocialNpcRelationships();
ensurePlayerFriends();
ensureMissingNpcRelationships();
// Every existing character lives alone with Kemi in a free Ogene Villa flat.
// Every existing character lives alone with Kemi in a free Ogene Villa flat.
for (const row of many("SELECT player_id FROM characters")) {
  const key = String(row.player_id);
  ensurePlayerHome(key);
  ensureMarriage(key);
}
/** Give existing players a relationship row for each social regular. */
function ensureSocialNpcRelationships(): void {
  for (const p of many("SELECT player_id FROM characters")) {
    const playerId = String(p.player_id);
    for (const id of SOCIAL_NPC_IDS) {
      if (one("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, id)) continue;
      const seed = NPCS.find((n) => n.id === id);
      if (!seed) continue;
      run(
        `INSERT INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 'stranger', 'stranger', 0)`,
        randomUUID(),
        playerId,
        seed.id,
        seed.base.trust,
        seed.base.respect,
        seed.base.loyalty,
        seed.base.affection,
        seed.base.fear,
        seed.base.rivalry,
        seed.base.influence,
        nowIso(),
      );
    }
  }
}

/** Give existing players a close friend row for each of the player's friends. */
function ensurePlayerFriends(): void {
  for (const p of many("SELECT player_id FROM characters")) {
    const playerId = String(p.player_id);
    for (const id of FRIEND_NPC_IDS) {
      if (one("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, id)) continue;
      const seed = NPCS.find((n) => n.id === id);
      if (!seed) continue;
      run(
        `INSERT INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'friend', 'close', 1)`,
        randomUUID(),
        playerId,
        seed.id,
        seed.base.trust,
        seed.base.respect,
        seed.base.loyalty,
        seed.base.affection,
        seed.base.fear,
        seed.base.rivalry,
        seed.base.influence,
        "Grew up together in Lekota.",
        nowIso(),
      );
    }
  }
}

/** Give existing players a relationship row for any NPC added after their save. */
function ensureMissingNpcRelationships(): void {
  for (const p of many("SELECT player_id FROM characters")) {
    const playerId = String(p.player_id);
    const have = new Set(
      many("SELECT npc_id FROM relationships WHERE player_id = ?", playerId).map((r) => String(r.npc_id)),
    );
    for (const seed of NPCS) {
      if (have.has(seed.id)) continue;
      run(
        `INSERT INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, stage, phone_shared)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 'stranger', 0)`,
        randomUUID(),
        playerId,
        seed.id,
        seed.base.trust,
        seed.base.respect,
        seed.base.loyalty,
        seed.base.affection,
        seed.base.fear,
        seed.base.rivalry,
        seed.base.influence,
        nowIso(),
      );
    }
  }
}

// Kemi is shared across accounts. Her shared work row stays active, and her
// pregnancy and maternity leave are read per player from family_pregnancies.
run("UPDATE employments SET status = 'active', leave_reason = NULL, leave_until = NULL, maternity_until = NULL WHERE person_id = 'npc-kemi' AND person_kind = 'npc' AND status = 'leave'");
run("DELETE FROM npc_pregnancies WHERE mother_id = 'npc-kemi' AND status = 'expecting'");

// Backfill relationship stages for rows created before the stage column existed.
run(`UPDATE relationships SET stage = CASE
  WHEN kind IN ('spouse','wife','husband','partner','family','mother','father','sibling','friend') THEN CASE WHEN trust >= 30 THEN 'close' ELSE 'familiar' END
  WHEN trust >= 60 AND (affection >= 40 OR loyalty >= 40) AND fear < 30 THEN 'close'
  WHEN trust >= 40 THEN 'familiar'
  WHEN trust >= 20 THEN 'acquaintance'
  ELSE 'stranger'
END WHERE stage IS NULL OR stage = 'stranger'`);

const LOOK_FACES = ["Round", "Angular", "Soft", "Long"];
const LOOK_HAIR = ["Short", "Fade", "Braids", "Locs", "Bald"];
const LOOK_SKIN = ["deep", "dark", "brown", "tan", "light", "fair"];
const LOOK_ATTIRE = ["Business formal", "Smart casual", "Corporate minimal", "Creative"];

/** Change the player's saved look in Profile. Stats and name stay the same. */
export function updateCharacterLook(
  playerId: string,
  input: { face?: unknown; skinTone?: unknown; hair?: unknown; attire?: unknown; gender?: unknown },
) {
  const character = one("SELECT gender FROM characters WHERE player_id = ?", playerId);
  if (!character) throw new GameError("No character found.", 404);
  const pick = (value: unknown, list: string[], label: string) => {
    const match = list.find((item) => item.toLowerCase() === String(value ?? "").trim().toLowerCase());
    if (!match) throw new GameError(`Choose a valid ${label}.`);
    return match;
  };
  const face = pick(input.face, LOOK_FACES, "face");
  const hair = pick(input.hair, LOOK_HAIR, "hair style");
  const skinTone = pick(input.skinTone, LOOK_SKIN, "skin tone");
  const attire = pick(input.attire, LOOK_ATTIRE, "clothing style");
  const gender = input.gender === undefined
    ? String(character.gender ?? "male")
    : pick(input.gender, ["male", "female"], "gender");
  run(
    "UPDATE characters SET face = ?, skin_tone = ?, hair = ?, attire = ?, gender = ?, portrait_version = COALESCE(portrait_version, 1) + 1 WHERE player_id = ?",
    face,
    skinTone,
    hair,
    attire,
    gender,
    playerId,
  );
  return { message: "Your appearance is updated." };
}

export interface CharacterInput {
  playerName: string;
  password: string;
  firstName: string;
  surname: string;
  preferredName?: string;
  age: number;
  face: string;
  skinTone: string;
  hair: string;
  attire: string;
  gender?: string;
  background: string;
  personality: string;
  path: string;
  allocation: Partial<Record<AttributeKey, number>>;
  household?: string;
}

export function computeAttributes(input: CharacterInput) {
  const background = BACKGROUNDS.find((b) => b.id === input.background);
  const personality = PERSONALITIES.find((p) => p.id === input.personality);
  if (!background) throw new GameError("Choose a valid background.");
  if (!personality) throw new GameError("Choose a valid personality orientation.");

  let spent = 0;
  for (const key of ATTRIBUTE_KEYS) {
    const value = input.allocation[key] ?? 0;
    if (!Number.isInteger(value) || value < 0 || value > 10) {
      throw new GameError("Each attribute point must be a whole number from 0 to 10.");
    }
    spent += value;
  }
  if (spent > ALLOCATION_POINTS) {
    throw new GameError(`You can assign at most ${ALLOCATION_POINTS} points.`);
  }

  const result = {} as Record<AttributeKey, number>;
  for (const key of ATTRIBUTE_KEYS) {
    result[key] = clamp(
      BASE_ATTRIBUTE + (input.allocation[key] ?? 0) + (background.bonuses[key] ?? 0) + (personality.bonuses[key] ?? 0),
    );
  }
  return { attributes: result, background, personality, pointsSpent: spent };
}

export function createCharacter(playerKey: string, input: CharacterInput) {
  if (typeof playerKey !== "string" || playerKey.length < 8) {
    throw new GameError("Missing player key.", 401);
  }
  if (one("SELECT id FROM players WHERE player_key = ?", playerKey)) {
    throw new GameError("This device already has a save. Load it instead.");
  }
  const firstName = (input.firstName ?? "").trim();
  const surname = (input.surname ?? "").trim();
  if (firstName.length < 2 || firstName.length > 30) throw new GameError("First name must be 2-30 characters.");
  if (surname.length < 2 || surname.length > 30) throw new GameError("Surname must be 2-30 characters.");
  const playerName = (input.playerName ?? "").trim();
  if (playerName.length < 2 || playerName.length > 30) {
    throw new GameError("Player name must be 2-30 characters.");
  }
  const password = newPlayerPassword(input.password);
  if (one("SELECT id FROM players WHERE lower(display_name) = lower(?)", playerName)) {
    throw new GameError("That player name is taken. Choose another.");
  }
  if (!Number.isInteger(input.age) || input.age < 21 || input.age > 60) {
    throw new GameError("Age must be between 21 and 60.");
  }
  const path = pathById(input.path);
  if (!path) throw new GameError("Choose a valid starting path.");

  // Family background is system-selected, not chosen by the player.
  const availableBackgrounds = BACKGROUNDS.map((b) => b.id);
  // The system, not the player, chooses the family background.
  const systemBackground = availableBackgrounds[Math.floor(Math.random() * availableBackgrounds.length)];
  input.background = systemBackground;

  const { attributes, background } = computeAttributes(input);
  const playerId = randomUUID();
  const characterId = randomUUID();
  const startTime = START_TIME;

  db.prepare("INSERT INTO players (id, player_key, display_name, created_at, password_salt, password_hash) VALUES (?, ?, ?, ?, ?, ?)").run(
    playerId,
    playerKey,
    playerName,
    nowIso(),
    password.salt,
    password.hash,
  );
  run(
    `INSERT INTO saves (id, player_id, world_id, now, day, objective, settings, save_version, last_seen_at)
     VALUES (?, ?, ?, ?, 1, ?, '{}', 1, ?)`,
    randomUUID(),
    playerId,
    WORLD_ID,
    startTime,
    path.objective,
    nowIso(),
  );
  run(
    `INSERT INTO characters (id, player_id, first_name, surname, preferred_name, age, background, personality, start_path, face, skin_tone, hair, attire, gender,
      intelligence, communication, leadership, negotiation, creativity, networking, discipline, professionalism, location_id, home_neighbourhood, xp, birth_year)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ogene-villa', 'new-market-gardens', 0, ?)`,
    characterId,
    playerId,
    firstName,
    surname,
    (input.preferredName ?? "").trim() || null,
    input.age,
    input.background,
    input.personality,
    input.path,
    input.face,
    input.skinTone,
    input.hair,
    input.attire,
    input.gender === "female" ? "female" : input.gender === "male" ? "male" : null,
    attributes.intelligence,
    attributes.communication,
    attributes.leadership,
    attributes.negotiation,
    attributes.creativity,
    attributes.networking,
    attributes.discipline,
    attributes.professionalism,
    new Date(startTime).getUTCFullYear() - input.age,
  );
  // The player moves alone into a free flat in Ogene Villa and starts single.
  ensurePlayerHome(playerId);
  run("UPDATE characters SET marital_status = 'Single', married_at = NULL WHERE player_id = ?", playerId);

  // Ledger accounts: wallet (cash) and bank (savings) both exist.
  const personalAccount = randomUUID();
  run(
    `INSERT INTO ledger_accounts (id, player_id, label, kind, currency, credit_limit, account_number)
     VALUES (?, ?, 'Wallet', 'personal', 'NGN', 0, ?)`,
    personalAccount,
    playerId,
    accountNumberFor(personalAccount),
  );
  const bankAccount = randomUUID();
  run(
    `INSERT INTO ledger_accounts (id, player_id, label, kind, currency, credit_limit, account_number)
     VALUES (?, ?, 'Bank account', 'bank', 'NGN', 0, ?)`,
    bankAccount,
    playerId,
    accountNumberFor(bankAccount),
  );
  postTransaction({
    playerId,
    accountId: personalAccount,
    amount: 400000 + Math.floor(Math.random() * (800000 - 400000 + 1)),
    type: "opening_balance",
    description: "Opening balance - personal savings",
    reference: `open-${playerId.slice(0, 8)}`,
    timestamp: startTime,
  });

  // Personal circle: a close friend always, plus a partner or spouse when chosen.
  // The marriage is fixed. There is no single or partner start.
  // The player starts single. Kemi, Yetunde and Bisi are close friends.
  const personalCircle: { id: string; kind: string }[] = [
    { id: "npc-bisi", kind: "friend" },
    { id: "npc-kemi", kind: "friend" },
    ...FRIEND_NPC_IDS.map((id) => ({ id, kind: "friend" })),
  ];
  const personalIds = new Set(personalCircle.map((p) => p.id));

  // Relationships: background network skill widens the first impression.
  const networkBonus = Math.round((attributes.networking - 40) / 4) + background.network;
  for (const npc of NPCS) {
    if (personalIds.has(npc.id)) continue;
    if (one("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npc.id)) continue;
    run(
      `INSERT INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, stage, phone_shared)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      randomUUID(),
      playerId,
      npc.id,
      clamp(npc.base.trust + networkBonus),
      clamp(npc.base.respect + Math.round((attributes.professionalism - 40) / 3)),
      clamp(npc.base.loyalty),
      clamp(npc.base.affection),
      clamp(npc.base.fear),
      clamp(npc.base.rivalry),
      clamp(npc.base.influence),
      "",
      startTime,
      computeRelationshipStage(clamp(npc.base.trust + networkBonus), clamp(npc.base.affection), clamp(npc.base.loyalty), clamp(npc.base.fear), null),
    );
  }

  // Background residents exist in the city but hold no tie to the player.
  for (const npc of EXTRA_NPCS) {
    // The close circle gets its own row below.
    if (personalIds.has(npc.id)) continue;
    if (one("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npc.id)) continue;
    run(
      `INSERT INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 'stranger', 'stranger', 0)`,
      randomUUID(),
      playerId,
      npc.id,
      npc.base.trust,
      npc.base.respect,
      npc.base.loyalty,
      npc.base.affection,
      npc.base.fear,
      npc.base.rivalry,
      npc.base.influence,
      startTime,
    );
  }

  for (const member of personalCircle) {
    const seed = NPCS.find((n) => n.id === member.id);
    if (!seed) continue;
    if (one("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, seed.id)) continue;
    run(
      `INSERT INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      randomUUID(),
      playerId,
      seed.id,
      clamp(seed.base.trust + Math.round(networkBonus / 3)),
      clamp(seed.base.respect),
      clamp(seed.base.loyalty),
      clamp(seed.base.affection),
      clamp(seed.base.fear),
      clamp(seed.base.rivalry),
      clamp(seed.base.influence),
      member.kind === "friend" ? "A close friend." : "Shares your home in Palm Heights.",
      startTime,
      member.kind,
      computeRelationshipStage(clamp(seed.base.trust + Math.round(networkBonus / 3)), clamp(seed.base.affection), clamp(seed.base.loyalty), clamp(seed.base.fear), member.kind),
    );
  }

  // Courtship starts at friend for the three close friends.
  ensureCourtships(playerId);

  // Starting path consequences.
  if (path.id === "employed") {
    run(
      `INSERT INTO employments (id, company_id, person_id, person_kind, role, department, salary, start_date, status, performance)
       VALUES (?, 'co-meridian', ?, 'player', 'Junior Officer', 'Corporate Banking', 320000, ?, 'probation', 0)`,
      randomUUID(),
      playerId,
      startTime,
    );
    run("UPDATE saves SET objective = ? WHERE player_id = ?", "Survive probation and get your first performance review.", playerId);
    const eventId = recordEvent(playerId, "employment.started", { companyId: "co-meridian", role: "Junior Officer" }, "character");
    notify(
      playerId,
      "mail",
      "Meridian Capital Bank - Offer letter accepted",
      "Welcome to Corporate Banking. Your three-month probation starts today. Salary ₦320,000 per month, paid on the 25th.",
      eventId,
    );
    notify(playerId, "calendar", "Onboarding: 09:00, Meridian HQ", "Report to Adaeze Nwosu on the 12th floor.", eventId);
    for (const [offset, title, detail] of [
      [1, "Onboarding session", "Meet your line manager and collect your access card."],
      [3, "First credit file review", "Review a client file and prepare a one-page summary."],
    ] as const) {
      run(
        `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status)
         VALUES (?, ?, 'meeting', ?, ?, ?, ?, 'vault-quarter', 'scheduled')`,
        randomUUID(),
        playerId,
        title,
        detail,
        addDays(startTime, offset),
        addDays(startTime, offset + 1),
      );
    }
    addPost(playerId, "Meridian Capital Bank", "Corporate account", "Welcome to our January intake of analysts and officers. Two hundred new colleagues across the group.", eventId, startTime);
  }

  if (path.id === "founder") {
    // A fresh id keeps this company apart from any business started later.
    const companyId = `co-player-${playerId.slice(0, 8)}-${randomUUID().slice(0, 6)}`;
    const companyName = `${surname} Ventures`;
    run(
      `INSERT INTO companies (id, name, industry, status, valuation, cash, debt, reputation, headquarters, founded_year, employees, player_owned,
         category_id, structure, ownership, registered_address, operating_location, licence_status, monthly_revenue, monthly_expenses)
       VALUES (?, ?, 'Professional services', 'active', ?, ?, 0, 40, 'market-row', 2026, 1, 1,
         'professional-services', 'limited_company', 'sole', 'market-row', 'market-row', 'active', 0, 0)`,
      companyId,
      companyName,
      250000,
      250000,
    );
    seedSectorDepartments(companyId, "professional-services", 1);
    const companyAccount = randomUUID();
    run(
      `INSERT INTO ledger_accounts (id, player_id, label, kind, currency, credit_limit, account_number)
       VALUES (?, ?, ?, 'company', 'NGN', 0, ?)`,
      companyAccount,
      playerId,
      `${companyName} - operating account`,
      accountNumberFor(companyAccount),
    );
    postTransaction({
      playerId,
      accountId: companyAccount,
      amount: 250000,
      type: "capital_contribution",
      description: "Founder capital contribution",
      reference: `cap-${playerId.slice(0, 8)}`,
      timestamp: startTime,
    });
    run(
      `INSERT INTO shareholdings (id, company_id, shareholder_id, share_class, quantity, pct, voting_rights)
       VALUES (?, ?, ?, 'ordinary', 1000, 100, 100)`,
      randomUUID(),
      companyId,
      playerId,
    );
    // The founder company starts fully registered, licensed and open.
    seedFounderBusiness(playerId, {
      companyId,
      name: companyName,
      capital: 250000,
      categoryId: "professional-services",
      locationId: "market-row",
      addressId: "market-row",
      startedAt: startTime,
      now: startTime,
    });
    const eventId = recordEvent(playerId, "company.founded", { companyId }, "character");
    notify(playerId, "business", `${companyName} registered`, "Civic Square accepted your registration. Operating base: Market Row. Your business page is open.", eventId);
    notify(playerId, "calendar", "Company registration pick-up", "Collect your certificate at Civic Square.", eventId);
    addPost(playerId, "Lekota Business Daily", "News account", `${companyName} has been registered in Lekota. New services entrants are watching the retail supply chain closely.`, eventId, startTime);
  }

  if (path.id === "graduate") {
    const eventId = recordEvent(playerId, "career.seeking", { status: "job_seeker" }, "character");
    notify(playerId, "linkedwork", "5 roles match your profile", "Entry-level openings at Meridian, Halcyon and Adunni.", eventId);
    notify(playerId, "mail", "Balogun Talent - introduction", "Ngozi Balogun has your profile. Reply if you want an introduction to a hiring manager.", eventId);
    addPost(playerId, "LinkedWork", "Career feed", "Hiring this week: 4 entry-level roles in banking and technology. 380 applicants per role.", eventId, startTime);
  }

  // World feed baseline.
  addPost(playerId, "Halcyon Energy", "Corporate account", "Group results: revenue up 6%, debt service still the board's main concern.", null, startTime);
  addPost(playerId, "Zainab Yusuf", "Officer, Meridian Capital Bank", "Anyone else stuck on the credit review queue? Third day of it.", null, startTime);
  addPost(playerId, "NewsWire", "Business news", "Lekota inflation ticked up to 14.2%. Lenders are tightening consumer credit.", null, startTime);

  // Shop staff and the children's home team are contacts from day one.
  ensureStaffContacts(playerId);

  // A new job starts with two open work tasks and its first bill run.
  seedWorkTasks(playerId, startTime);
  seedMonthlyBills(playerId, startTime);
  const startingJob = activeEmployment(playerId);
  if (startingJob) skillRow(playerId, skillKeyFor(String(startingJob.department), String(startingJob.role)), startTime);

  run(
    `INSERT INTO audit_log (id, player_id, action, detail, created_at)
     VALUES (?, ?, 'character.created', ?, ?)`,
    randomUUID(),
    playerId,
    JSON.stringify({ startPath: path.id, background: input.background, personality: input.personality }),
    nowIso(),
  );

  return playerId;
}

// ---------------------------------------------------------------------------
// Skills: gain by doing, rust when left alone
// ---------------------------------------------------------------------------

const SKILL_LABELS: Record<string, string> = {
  office: "Office admin",
  analysis: "Analysis",
  engineering: "Engineering",
  operations: "Operations",
  selling: "Selling",
  people: "People",
  marketing: "Marketing",
  compliance: "Compliance",
  service: "Service",
};

function skillKeyFor(department: string, title: string): string {
  const text = `${department} ${title}`.toLowerCase();
  if (/finance|bank|credit|account|audit|payroll|tax|budget|cash/.test(text)) return "analysis";
  if (/technology|software|platform|api|query|bug|release|data engineering/.test(text)) return "engineering";
  if (/operation|logistic|supply|warehouse|delivery|courier|stock|safety/.test(text)) return "operations";
  if (/sales|quote|account|deal|lead|proposal|client/.test(text)) return "selling";
  if (/human resource|recruit|cv|training|staff|attendance|roster/.test(text)) return "people";
  if (/marketing|campaign|newsletter|website|brand|ad spend/.test(text)) return "marketing";
  if (/legal|contract|compliance|filing|clause/.test(text)) return "compliance";
  if (/customer|support|ticket|complaint|faq/.test(text)) return "service";
  return "office";
}

function skillRow(playerId: string, skill: string, now: string): Row {
  const existing = one("SELECT * FROM player_skills WHERE player_id = ? AND skill = ?", playerId, skill);
  if (existing) return existing;
  run(
    "INSERT INTO player_skills (player_id, skill, level, uses, last_used_at) VALUES (?, ?, 30, 0, ?)",
    playerId,
    skill,
    now,
  );
  return one("SELECT * FROM player_skills WHERE player_id = ? AND skill = ?", playerId, skill)!;
}

function skillLevel(playerId: string, skill: string, now: string): number {
  return Number(skillRow(playerId, skill, now).level);
}

/** Exposure always teaches something. A clean delivery teaches more. */
function gainSkill(playerId: string, skill: string, amount: number, now: string): number {
  const row = skillRow(playerId, skill, now);
  const level = clamp(Number(row.level) + amount);
  run(
    "UPDATE player_skills SET level = ?, uses = uses + 1, last_used_at = ? WHERE player_id = ? AND skill = ?",
    level,
    now,
    playerId,
    skill,
  );
  return level;
}

/**
 * Work shapes the attributes behind the skill, a little at a time. The gain is
 * small so a single task never rewrites a character, but steady work shows up
 * in the profile over weeks.
 */
function applyWorkAttributeGain(
  playerId: string,
  skillKey: string,
  approachKey: string,
  success: boolean,
  score: number,
) {
  const map: Record<string, string[]> = {
    analysis: ["intelligence", "discipline"],
    engineering: ["intelligence", "creativity"],
    operations: ["discipline", "professionalism"],
    selling: ["negotiation", "communication"],
    people: ["communication", "leadership", "networking"],
    marketing: ["creativity", "communication", "networking"],
    compliance: ["professionalism", "discipline"],
    service: ["communication", "professionalism"],
    office: ["discipline", "professionalism"],
  };
  const keys = map[skillKey] ?? ["discipline", "professionalism"];
  const base = success ? 1 : 0;
  const bonus = score >= 80 ? 1 : 0;
  const approachBonus = approachKey === "careful" || approachKey === "escalate" ? 1 : 0;
  const deltas: Record<string, number> = {};
  for (const k of keys) deltas[k] = (deltas[k] ?? 0) + base + bonus;
  if (approachBonus) {
    deltas.discipline = (deltas.discipline ?? 0) + 1;
  }
  // Fast work builds nerve but costs polish.
  if (approachKey === "fast") {
    deltas.professionalism = (deltas.professionalism ?? 0) - 0; // no change
  }
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [k, v] of Object.entries(deltas)) {
    if (!v) continue;
    sets.push(`${k} = MIN(99, ${k} + ?)`);
    params.push(v);
  }
  if (sets.length === 0) return;
  params.push(playerId);
  run(`UPDATE characters SET ${sets.join(", ")} WHERE player_id = ?`, ...params);
}

/**
 * Rust. After four idle days a skill drops 1.5 points a day, which is faster
 * than a single use can build it back. Nothing rots below 10.
 */
function decaySkills(playerId: string, now: string): void {
  const rows = many("SELECT * FROM player_skills WHERE player_id = ?", playerId);
  for (const row of rows) {
    const last = Date.parse(String(row.last_used_at));
    if (!Number.isFinite(last)) continue;
    const idleDays = Math.floor((Date.parse(now) - last) / 86400_000);
    if (idleDays < 4) continue;
    const drop = Math.round((idleDays - 3) * 1.5);
    const level = Math.max(10, Number(row.level) - drop);
    run(
      "UPDATE player_skills SET level = ?, last_used_at = ? WHERE player_id = ? AND skill = ?",
      level,
      now,
      playerId,
      row.skill,
    );
  }
}

function skillsFor(playerId: string): { skill: string; label: string; level: number; uses: number; lastUsedAt: string }[] {
  return many("SELECT * FROM player_skills WHERE player_id = ? ORDER BY level DESC", playerId).map((row) => ({
    skill: String(row.skill),
    label: SKILL_LABELS[String(row.skill)] ?? String(row.skill),
    level: Number(row.level),
    uses: Number(row.uses),
    lastUsedAt: String(row.last_used_at),
  }));
}

// ---------------------------------------------------------------------------
// Weather, sport and the market: read-only views built from the date
// ---------------------------------------------------------------------------

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const WEATHER_KINDS = [
  { label: "Sunny", icon: "☀️", rain: 5 },
  { label: "Cloudy", icon: "⛅", rain: 20 },
  { label: "Light rain", icon: "🌦️", rain: 55 },
  { label: "Heavy rain", icon: "🌧️", rain: 85 },
  { label: "Harmattan haze", icon: "🌫️", rain: 10 },
];

// Nigeria's climate: a dry season (roughly November to March, with harmattan
// haze in December-February) and a rainy season (roughly April to October,
// peaking June-September). Rain chances and temperatures follow that calendar.
function nigeriaSeason(month: number): "dry" | "transition" | "rainy" | "peak" {
  if (month === 11 || month <= 1) return "dry"; // Dec-Feb harmattan
  if (month === 2 || month === 9 || month === 10) return "transition"; // Mar, Oct-Nov
  if (month >= 5 && month <= 8) return "peak"; // Jun-Sep
  return "rainy"; // Apr, May
}

function seasonRainRange(season: ReturnType<typeof nigeriaSeason>): [number, number] {
  switch (season) {
    case "dry":
      return [3, 18];
    case "transition":
      return [15, 45];
    case "rainy":
      return [35, 70];
    case "peak":
      return [55, 90];
  }
}

function seasonTempBase(season: ReturnType<typeof nigeriaSeason>): number {
  switch (season) {
    case "dry":
      return 30;
    case "transition":
      return 29;
    case "rainy":
      return 26;
    case "peak":
      return 25;
  }
}

function seasonHumidityBase(season: ReturnType<typeof nigeriaSeason>): number {
  switch (season) {
    case "dry":
      return 32;
    case "transition":
      return 48;
    case "rainy":
      return 68;
    case "peak":
      return 78;
  }
}

export function weatherFor(now: string) {
  const days: { date: string; label: string; icon: string; high: number; low: number; rain: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const date = new Date(Date.parse(now) + i * 86400_000);
    const dateStr = date.toISOString().slice(0, 10);
    const month = date.getUTCMonth();
    const season = nigeriaSeason(month);
    const seed = hashSeed(`lekota-${dateStr}`);
    const [rainMin, rainMax] = seasonRainRange(season);
    const rain = rainMin + (seed % (rainMax - rainMin + 1));
    const high = seasonTempBase(season) + (seed % 6);
    const harmattan = season === "dry" && (month === 11 || month === 0 || month === 1);
    let label = "Sunny";
    let icon = "☀️";
    if (rain >= 70) {
      label = "Heavy rain";
      icon = "🌧️";
    } else if (rain >= 40) {
      label = "Light rain";
      icon = "🌦️";
    } else if (rain >= 20) {
      label = "Cloudy";
      icon = "⛅";
    } else if (harmattan) {
      label = "Harmattan haze";
      icon = "🌫️";
    }
    days.push({
      date: dateStr,
      label,
      icon,
      high,
      low: high - 7 - (seed % 4),
      rain,
    });
  }
  const today = days[0];
  const todayMonth = new Date(Date.parse(now)).getUTCMonth();
  const todaySeason = nigeriaSeason(todayMonth);
  return {
    city: "Lekota",
    current: { ...today, humidity: seasonHumidityBase(todaySeason) + (hashSeed(now.slice(0, 10)) % 12) },
    forecast: days.slice(1),
    advisory:
      today.rain >= 70
        ? "Carry an umbrella. Roads will flood in the low areas."
        : today.high >= 34
          ? "Hot day. Drink water and avoid the open sun at noon."
          : "Fair weather for travel across the city.",
  };
}

const SPORT_CLUBS = ["Lekota United", "Vault City", "Crown Rangers", "Market Rovers", "Foundry FC", "Cedar Athletic", "Riverside Stars", "Summit Wanderers"];

function fixtureDay(now: string) {
  return Math.floor(Date.parse(now) / 86400_000);
}

export function sportWorld(now: string) {
  const day = fixtureDay(now);
  const table = SPORT_CLUBS.map((name, i) => {
    const played = 18 + (day % 5);
    const won = 5 + ((day + i * 3) % 8);
    const drawn = 2 + ((day + i * 5) % 5);
    const lost = Math.max(0, played - won - drawn);
    const goals = 18 + ((day * 3 + i * 7) % 22);
    return {
      name,
      played,
      won,
      drawn,
      lost,
      goals,
      points: won * 3 + drawn,
    };
  }).sort((a, b) => b.points - a.points || b.goals - a.goals);

  const fixtures: { id: string; date: string; kickoff: string; home: string; away: string; venue: string; score: string | null; ticket: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const date = new Date(Date.parse(now) + i * 86400_000).toISOString().slice(0, 10);
    for (let m = 0; m < 2; m++) {
      const seed = hashSeed(`${date}-${m}`);
      const home = SPORT_CLUBS[seed % SPORT_CLUBS.length];
      let away = SPORT_CLUBS[(seed + 3 + m) % SPORT_CLUBS.length];
      if (away === home) away = SPORT_CLUBS[(seed + 5) % SPORT_CLUBS.length];
      const played = i === 0 && m === 0 ? null : `${seed % 4} - ${(seed >> 3) % 4}`;
      fixtures.push({
        id: `fix-${date}-${m}`,
        date,
        kickoff: m === 0 ? "16:00" : "19:30",
        home,
        away,
        venue: "City Stadium, Waterfront",
        score: i === 0 && m === 0 ? null : played,
        ticket: 5000 + m * 2000,
      });
    }
  }
  const results = fixtures.filter((f) => f.score);
  return { league: "Lekota Premier League", table, fixtures, results: results.slice(0, 4) };
}

export function buyMatchTicket(playerId: string, fixtureId: unknown) {
  tickPlayerTime(playerId);
  assertFree(playerId);
  if (typeof fixtureId !== "string") throw new GameError("Choose a match.");
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = String(save.now);
  const match = sportWorld(now).fixtures.find((f) => f.id === fixtureId);
  if (!match) throw new GameError("That match is not on sale.", 404);
  if (match.score) throw new GameError("That match has already been played.");
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!account) throw new GameError("No personal account.", 500);
  if (ledgerBalance(playerId, account.id as string) < match.ticket) {
    throw new GameError(`A ticket costs ${loanMoney(match.ticket)}. You do not have it.`);
  }
  const existing = one(
    "SELECT id FROM calendar_events WHERE player_id = ? AND title = ? AND start_time = ?",
    playerId,
    `${match.home} vs ${match.away}`,
    `${match.date}T${match.kickoff}:00.000Z`,
  );
  if (existing) throw new GameError("You already have a ticket for this match.");
  postTransaction({
    playerId,
    accountId: account.id as string,
    amount: -match.ticket,
    type: "entertainment",
    description: `Match ticket - ${match.home} vs ${match.away}`,
    reference: `ticket-${fixtureId}`,
    timestamp: now,
    idempotencyKey: `ticket-${playerId}-${fixtureId}`,
  });
  run(
    `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status)
     VALUES (?, ?, 'event', ?, ?, ?, ?, 'summit-centre', 'scheduled')`,
    randomUUID(),
    playerId,
    `${match.home} vs ${match.away}`,
    `Lekota Premier League at ${match.venue}. Seat paid ${loanMoney(match.ticket)}.`,
    `${match.date}T${match.kickoff}:00.000Z`,
    `${match.date}T${match.kickoff}:00.000Z`,
  );
  const eventId = recordEvent(playerId, "sport.ticket", { fixtureId, price: match.ticket }, "player_action");
  notify(playerId, "mail", "Match ticket booked", `${match.home} vs ${match.away} on ${match.date} at ${match.kickoff}.`, eventId);
  return { message: `Ticket booked for ${match.home} vs ${match.away}, ${match.date} at ${match.kickoff}.`, state: getState(playerId) };
}

const MARKET_ASSETS = [
  { ticker: "MER", name: "Meridian Capital", base: 420, sector: "Banking", hq: "Civic Quarter", employees: 1850, dividend: 3.6, shares: 42, ownership: [{ label: "Retail", pct: 34 }, { label: "Funds", pct: 38 }, { label: "Pension", pct: 18 }, { label: "Foreign", pct: 10 }] },
  { ticker: "HAL", name: "Halcyon Energy", base: 860, sector: "Energy", hq: "Industrial Estate", employees: 4200, dividend: 4.1, shares: 31, ownership: [{ label: "Retail", pct: 22 }, { label: "Funds", pct: 46 }, { label: "Pension", pct: 24 }, { label: "Foreign", pct: 8 }] },
  { ticker: "ORB", name: "Orbit Systems", base: 1240, sector: "Technology", hq: "Innovation Hub", employees: 980, dividend: 0.8, shares: 18, ownership: [{ label: "Retail", pct: 41 }, { label: "Funds", pct: 33 }, { label: "Pension", pct: 12 }, { label: "Foreign", pct: 14 }] },
  { ticker: "ADN", name: "Adunni Foods", base: 310, sector: "Consumer", hq: "Market District", employees: 2600, dividend: 2.9, shares: 55, ownership: [{ label: "Retail", pct: 48 }, { label: "Funds", pct: 27 }, { label: "Pension", pct: 19 }, { label: "Foreign", pct: 6 }] },
  { ticker: "VLT", name: "Vault Logistics", base: 540, sector: "Logistics", hq: "Industrial Estate", employees: 3100, dividend: 2.2, shares: 27, ownership: [{ label: "Retail", pct: 29 }, { label: "Funds", pct: 41 }, { label: "Pension", pct: 22 }, { label: "Foreign", pct: 8 }] },
  { ticker: "KOT", name: "Kota Retail", base: 190, sector: "Retail", hq: "Old Town", employees: 1450, dividend: 1.7, shares: 63, ownership: [{ label: "Retail", pct: 52 }, { label: "Funds", pct: 24 }, { label: "Pension", pct: 16 }, { label: "Foreign", pct: 8 }] },
  { ticker: "ZEN", name: "Zenith Cement", base: 720, sector: "Materials", hq: "Industrial Estate", employees: 5100, dividend: 3.3, shares: 36, ownership: [{ label: "Retail", pct: 19 }, { label: "Funds", pct: 49 }, { label: "Pension", pct: 25 }, { label: "Foreign", pct: 7 }] },
  { ticker: "LEK", name: "Lekota Index", base: 500, sector: "Index", hq: "Citywide", employees: 0, dividend: 2.1, shares: 100, ownership: [{ label: "Retail", pct: 28 }, { label: "Funds", pct: 44 }, { label: "Pension", pct: 20 }, { label: "Foreign", pct: 8 }] },
];

function priceOn(ticker: string, base: number, day: number): number {
  const wave = Math.sin((day + hashSeed(ticker) % 11) / 6) * 0.07;
  const noise = (unitSeed(`${ticker}-${day}`) - 0.5) * 0.04;
  return Math.round(base * (1 + wave + noise));
}

export function marketPrices(now: string) {
  const day = fixtureDay(now);
  return MARKET_ASSETS.map((a) => {
    const price = priceOn(a.ticker, a.base, day);
    const previous = priceOn(a.ticker, a.base, day - 1);
    const change = price - previous;
    const history = Array.from({ length: 7 }, (_, i) => priceOn(a.ticker, a.base, day - 6 + i));
    const rangeSeed = hashSeed(`${a.ticker}-${day}-range`);
    const spread = Math.max(1, Math.round(price * 0.015));
    const dayHigh = price + (rangeSeed % spread);
    const dayLow = price - ((rangeSeed >> 4) % spread);
    const volumeSeed = hashSeed(`${a.ticker}-volume-${day}`);
    const volume = 120_000 + (volumeSeed % 980_000);
    return {
      ticker: a.ticker,
      name: a.name,
      price,
      change,
      changePct: previous ? Math.round((change / previous) * 1000) / 10 : 0,
      sector: a.sector,
      hq: a.hq,
      employees: a.employees,
      dividendYield: a.dividend,
      marketCap: price * a.shares * 1_000_000,
      volume,
      turnover: price * volume,
      prevClose: previous,
      dayHigh,
      dayLow,
      history,
      ownership: a.ownership,
    };
  });
}

export function tradeShares(playerId: string, tickerRaw: unknown, sideRaw: unknown, quantityRaw: unknown) {
  tickPlayerTime(playerId);
  assertFree(playerId);
  const ticker = typeof tickerRaw === "string" ? tickerRaw.toUpperCase() : "";
  const asset = MARKET_ASSETS.find((a) => a.ticker === ticker);
  if (!asset) throw new GameError("Choose a listed company.", 404);
  const side = sideRaw === "sell" ? "sell" : "buy";
  const quantity = Math.floor(Number(quantityRaw));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) {
    throw new GameError("Trade between 1 and 500 shares.");
  }
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = String(save.now);
  const price = marketPrices(now).find((m) => m.ticker === ticker)!.price;
  const value = price * quantity;
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!account) throw new GameError("No personal account.", 500);
  const holding = one("SELECT * FROM player_trades WHERE player_id = ? AND ticker = ?", playerId, ticker);

  if (side === "buy") {
    if (ledgerBalance(playerId, account.id as string) < value) {
      throw new GameError(`That costs ${loanMoney(value)}. Your balance is ${loanMoney(ledgerBalance(playerId, account.id as string))}.`);
    }
    postTransaction({
      playerId,
      accountId: account.id as string,
      amount: -value,
      type: "share_purchase",
      description: `Bought ${quantity} ${ticker} at ${loanMoney(price)}`,
      reference: `trade-${randomUUID().slice(0, 8)}`,
      timestamp: now,
    });
    if (holding) {
      const totalQty = Number(holding.quantity) + quantity;
      const avg = (Number(holding.avg_price) * Number(holding.quantity) + value) / totalQty;
      run(
        "UPDATE player_trades SET quantity = ?, avg_price = ?, updated_at = ? WHERE id = ?",
        totalQty,
        Math.round(avg * 100) / 100,
        now,
        holding.id,
      );
    } else {
      run(
        "INSERT INTO player_trades (id, player_id, ticker, name, quantity, avg_price, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        randomUUID(),
        playerId,
        ticker,
        asset.name,
        quantity,
        price,
        now,
      );
    }
    notify(playerId, "mail", "Trade filled", `Bought ${quantity} ${ticker} at ${loanMoney(price)}.`, null);
    return { message: `Bought ${quantity} ${ticker} at ${loanMoney(price)}.`, state: getState(playerId) };
  }

  if (!holding || Number(holding.quantity) < quantity) throw new GameError("You do not hold that many shares.");
  postTransaction({
    playerId,
    accountId: account.id as string,
    amount: value,
    type: "share_sale",
    description: `Sold ${quantity} ${ticker} at ${loanMoney(price)}`,
    reference: `trade-${randomUUID().slice(0, 8)}`,
    timestamp: now,
  });
  const left = Number(holding.quantity) - quantity;
  if (left === 0) run("DELETE FROM player_trades WHERE id = ?", holding.id);
  else run("UPDATE player_trades SET quantity = ?, updated_at = ? WHERE id = ?", left, now, holding.id);
  notify(playerId, "mail", "Trade filled", `Sold ${quantity} ${ticker} at ${loanMoney(price)}.`, null);
  return { message: `Sold ${quantity} ${ticker} at ${loanMoney(price)}.`, state: getState(playerId) };
}

// ---------------------------------------------------------------------------
// Bills paid on the phone
// ---------------------------------------------------------------------------

const BILL_KINDS = [
  { kind: "electricity", title: "Electricity", provider: "Ikeja Power", amount: 12_000, dueDay: 9 },
  { kind: "water", title: "Water", provider: "Lekota Water Board", amount: 4_500, dueDay: 11 },
  { kind: "internet", title: "Internet", provider: "SwiftNet Fibre", amount: 18_000, dueDay: 7 },
  { kind: "transport", title: "Transport pass", provider: "Lekota Transit", amount: 15_000, dueDay: 4 },
];

function currentPeriod(now: string): string {
  return now.slice(0, 7);
}

function seedMonthlyBills(playerId: string, now: string): number {
  const period = currentPeriod(now);
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  if (!character) return 0;
  let inserted = 0;
  for (const b of BILL_KINDS) {
    const exists = one("SELECT id FROM player_bills WHERE player_id = ? AND kind = ? AND period = ?", playerId, b.kind, period);
    if (exists) continue;
    const dueAt = new Date(Date.parse(`${period}-01T00:00:00.000Z`) + (b.dueDay - 1) * 86400_000).toISOString();
    run(
      `INSERT INTO player_bills (id, player_id, kind, title, provider, amount, period, due_at, status, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', NULL)`,
      randomUUID(),
      playerId,
      b.kind,
      b.title,
      b.provider,
      Math.round(b.amount * storyEffect(now).cost),
      period,
      dueAt,
    );
    inserted += 1;
  }
  // Rent, mortgage, estate charges and child costs belong to this home only.
  const extra = [...homeBills(playerId, period), ...childBills(playerId, period, now), ...schoolBills(playerId, period, now)];
  for (const b of extra) {
    if (b.amount <= 0) continue;
    const exists = one("SELECT id FROM player_bills WHERE player_id = ? AND kind = ? AND period = ?", playerId, b.kind, period);
    if (exists) continue;
    run(
      `INSERT INTO player_bills (id, player_id, kind, title, provider, amount, period, due_at, status, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', NULL)`,
      randomUUID(),
      playerId,
      b.kind,
      b.title,
      b.provider,
      Math.round(b.amount * storyEffect(now).cost),
      period,
      b.dueAt,
    );
    inserted += 1;
  }
  if (inserted > 0) {
    notify(
      playerId,
      "bills",
      `Bills for ${period}`,
      "Rent, utilities, estate charges and child costs are due this month. Pay them in the Bills app.",
      null,
      { sender: "Billing", action: "/phone/bills", priority: "high" },
    );
  }
  return inserted;
}

function markLateBills(playerId: string, now: string): void {
  const late = many(
    "SELECT * FROM player_bills WHERE player_id = ? AND status = 'unpaid' AND due_at < ?",
    playerId,
    now,
  );
  for (const bill of late) {
    const amount = Math.round(Number(bill.amount) * 1.05);
    run(
      "UPDATE player_bills SET status = 'late', amount = ?, note = ? WHERE id = ?",
      amount,
      "A 5% late fee was added.",
      bill.id,
    );
    notify(
      playerId,
      "bills",
      `${bill.title} is late`,
      `${bill.provider} added a 5% late fee. You now owe ${loanMoney(amount)}.`,
      null,
      { sender: String(bill.provider), action: "/phone/bills", priority: "high" },
    );
  }
}

export function payBill(playerId: string, billId: unknown) {
  tickPlayerTime(playerId);
  if (typeof billId !== "string") throw new GameError("Choose a bill.");
  const bill = one("SELECT * FROM player_bills WHERE id = ? AND player_id = ?", billId, playerId);
  if (!bill) throw new GameError("Bill not found.", 404);
  if (bill.status === "paid") throw new GameError("This bill is already paid.");
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!account) throw new GameError("No personal account.", 500);
  const amount = Number(bill.amount);
  const balance = ledgerBalance(playerId, account.id as string);
  if (balance < amount) {
    throw new GameError(`You need ${loanMoney(amount)}. Your balance is ${loanMoney(balance)}.`);
  }
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = String(save.now);
  postTransaction({
    playerId,
    accountId: account.id as string,
    amount: -amount,
    type: `bill_${String(bill.kind)}`,
    description: `${bill.provider} - ${bill.title}`,
    reference: `bill-${String(bill.id).slice(0, 8)}`,
    timestamp: now,
    idempotencyKey: `bill-${bill.id}`,
  });
  run("UPDATE player_bills SET status = 'paid', paid_at = ? WHERE id = ?", now, billId);
  notify(playerId, "bills", `${bill.title} paid`, `${loanMoney(amount)} paid to ${bill.provider}.`, null, {
    sender: String(bill.provider),
    action: "/phone/bills",
  });
  return { message: `${bill.title} paid. ${loanMoney(amount)} left your wallet.`, state: getState(playerId) };
}

function listBills(playerId: string, now: string) {
  return many("SELECT * FROM player_bills WHERE player_id = ? ORDER BY status = 'paid', due_at ASC LIMIT 24", playerId).map((bill) => ({
    ...bill,
    overdue: bill.status !== "paid" && String(bill.due_at) < now,
  }));
}

// ---------------------------------------------------------------------------
// Jail: the last resort when a loan defaults and nothing is left to seize
// ---------------------------------------------------------------------------

const JAIL_DAYS = 7;

export function jailStatus(character: Row, now: string) {
  const until = character.jail_until ? String(character.jail_until) : null;
  if (!until) return { active: false, until: null, reason: null, daysLeft: 0 };
  const msLeft = Date.parse(until) - Date.parse(now);
  if (!Number.isFinite(msLeft) || msLeft <= 0) return { active: false, until: null, reason: null, daysLeft: 0 };
  return {
    active: true,
    until,
    reason: (character.jail_reason as string) ?? "Unpaid loan",
    daysLeft: Math.ceil(msLeft / 86400_000),
  };
}

function assertFree(playerId: string): void {
  const character = one("SELECT jail_until, jail_reason FROM characters WHERE player_id = ?", playerId);
  if (!character?.jail_until) return;
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  if (!save) return;
  const status = jailStatus(character, String(save.now));
  if (status.active) {
    throw new GameError(
      `You are in a police cell for ${status.reason}. ${status.daysLeft} day${status.daysLeft === 1 ? "" : "s"} left. Advance time to serve it.`,
    );
  }
}

function maybeJailForDebt(playerId: string, now: string): void {
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  if (!character) return;
  if (jailStatus(character, now).active) return;
  const defaulted = many(
    "SELECT * FROM loans WHERE player_id = ? AND status = 'defaulted' AND (reminder_flags IS NULL OR reminder_flags NOT LIKE '%jailed%')",
    playerId,
  );
  if (defaulted.length === 0) return;
  // If any asset is still owned, the bank could take that instead.
  const collateral = one("SELECT id FROM player_assets WHERE player_id = ? AND status = 'owned' LIMIT 1", playerId);
  if (collateral) return;
  const until = addDays(now, JAIL_DAYS);
  const reason = "an unpaid loan with no collateral";
  run(
    "UPDATE characters SET jail_until = ?, jail_reason = ? WHERE player_id = ?",
    until,
    reason,
    playerId,
  );
  for (const loan of defaulted) addLoanFlag(loan, "jailed");
  run("UPDATE ledger_accounts SET credit_limit = 0 WHERE player_id = ?", playerId);
  const eventId = recordEvent(playerId, "finance.jailed", { until, days: JAIL_DAYS }, "simulation");
  notify(
    playerId,
    "mail",
    "Court order - 7 days",
    `The bank took you to court for ${reason}. Nothing was left to seize, so the court gave you ${JAIL_DAYS} days. Work and travel stop until the sentence ends on ${dateLabel(until)}.`,
    eventId,
  );
}

function releaseIfServed(playerId: string, now: string): void {
  const character = one("SELECT jail_until, jail_reason FROM characters WHERE player_id = ?", playerId);
  if (!character?.jail_until) return;
  const until = String(character.jail_until);
  if (Date.parse(until) > Date.parse(now)) return;
  run("UPDATE characters SET jail_until = NULL, jail_reason = NULL WHERE player_id = ?", playerId);
  const eventId = recordEvent(playerId, "finance.released", { until }, "simulation");
  notify(
    playerId,
    "mail",
    "Sentence served",
    "You are out of the cell. The debt is still on the record and credit stays frozen until it is settled.",
    eventId,
  );
}

/** Milliseconds of the next payday at or after the given moment. */
function nextPaydayMs(fromMs: number): number {
  const d = new Date(fromMs);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  if (d.getUTCDate() > SIM.paydayDay) m += 1;
  const pay = Date.UTC(y, m, SIM.paydayDay, 9, 0, 0);
  if (pay > fromMs) return pay;
  return Date.UTC(y, m + 1, SIM.paydayDay, 9, 0, 0);
}

/** Pay one monthly salary, once per month. Returns the net amount paid. */
function paySalaryPeriod(playerId: string, employment: Row, period: string): number {
  const reference = `sal-${period}`;
  const existing = one("SELECT id FROM transactions WHERE player_id = ? AND reference = ?", playerId, reference);
  if (existing) return 0;
  const personal = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!personal) return 0;
  const gross = Number(employment.salary);
  const deduction = Math.max(0, Math.min(gross, Number(employment.salary_deduction ?? 0)));
  const net = gross - deduction;
  const when = `${period}-${String(SIM.paydayDay).padStart(2, "0")}T09:00:00.000Z`;
  postTransaction({
    playerId,
    accountId: personal.id as string,
    amount: net,
    type: "salary",
    description: `Salary - ${String(employment.role)} (${period})`,
    reference,
    timestamp: when,
    idempotencyKey: `salary-${playerId}-${period}`,
  });
  if (deduction > 0) {
    run("UPDATE employments SET salary_deduction = 0 WHERE id = ?", employment.id);
    notify(
      playerId,
      "bank",
      "Salary received",
      `₦${net.toLocaleString("en-NG")} after a ₦${deduction.toLocaleString("en-NG")} hospital deduction.`,
      null,
      { sender: "Payroll", action: "/phone/bank", priority: "high" },
    );
  } else {
    notify(playerId, "bank", "Salary received", `₦${net.toLocaleString("en-NG")} from your employer.`, null, {
      sender: "Payroll",
      action: "/phone/bank",
      priority: "high",
    });
  }
  return net;
}

/**
 * Pay every payday that has passed since the job started and is still unpaid.
 * The wallet receives the salary even if the clock skipped the payday itself.
 */
export function settleSalary(playerId: string, nowText: string): number {
  const employment = activeEmployment(playerId);
  if (!employment) return 0;
  const nowMs = Date.parse(nowText);
  const startMs = Date.parse(String(employment.start_date));
  if (!Number.isFinite(nowMs) || !Number.isFinite(startMs)) return 0;
  const startDate = new Date(startMs);
  let y = startDate.getUTCFullYear();
  let m = startDate.getUTCMonth();
  if (startDate.getUTCDate() > SIM.paydayDay) m += 1;
  let paid = 0;
  for (let guard = 0; guard < 600; guard += 1) {
    const payMs = Date.UTC(y, m, SIM.paydayDay, 9, 0, 0);
    if (payMs > nowMs) break;
    if (payMs >= startMs) paid += paySalaryPeriod(playerId, employment, new Date(payMs).toISOString().slice(0, 7));
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }
  return paid;
}

/**
 * Energy and food change with the shared clock. A night at home or in a hotel
 * restores energy. Energy only reaches zero when the player really never rests.
 */
function drainEnergy(playerId: string, fromMs: number, toMs: number) {
  const character = one("SELECT location_id, energy, food, hydration, age FROM characters WHERE player_id = ?", playerId);
  if (!character) return;
  // Older bodies tire sooner.
  const ageOfPlayer = Number(character.age ?? 30);
  const ageFactor = ageOfPlayer > 45 ? 1 + (ageOfPlayer - 45) * 0.01 : 1;
  const hours = (toMs - fromMs) / 3600000;
  if (!Number.isFinite(hours) || hours <= 0) return;
  const employment = activeEmployment(playerId);
  const workplace = employment
    ? (one("SELECT headquarters FROM companies WHERE id = ?", employment.company_id)?.headquarters as string | undefined)
    : undefined;
  const locationId = String(character.location_id ?? "");
  const restPlace = RESIDENTIAL_LOCATION_IDS.includes(locationId) || HOTEL_IDS.includes(locationId);
  let energy = Number(character.energy ?? 100);
  let food = Number(character.food ?? 100);
  let hydration = Number(character.hydration ?? 100);
  const foodFactor = food <= 5 ? 1.15 : food < 20 ? 1.08 : 1;
  // Training makes a body use less energy, up to 30%.
  const fitness = Number(one("SELECT fitness FROM characters WHERE player_id = ?", playerId)?.fitness ?? 0);
  const fitnessFactor = 1 - Math.min(30, Math.max(0, fitness)) / 100;
  const stepMs = 3600000;
  let cursor = fromMs;
  for (let guard = 0; guard < 2000 && cursor < toMs; guard += 1) {
    const next = Math.min(toMs, cursor + stepMs);
    const span = (next - cursor) / stepMs;
    const hour = new Date(cursor).getUTCHours();
    const night = hour >= 23 || hour < 6;
    if (restPlace && night) {
      energy = Math.min(100, energy + 13 * span);
      food = Math.max(0, food - SIM.foodPerHour * span);
      hydration = Math.min(100, hydration + SIM.hydrationRestPerHour * span);
    } else {
      let rate: number = SIM.energyPerHour.walking;
      if (restPlace) rate = SIM.energyPerHour.chores;
      else if (workplace && locationId === workplace && hour >= 8 && hour < 18) rate = SIM.energyPerHour.office;
      // A dry body tires faster than a fed one.
      const waterFactor = hydration < 10 ? 1.4 : hydration < SIM.lowHydration ? SIM.hydrationPenalty : 1;
      energy = Math.max(0, energy - rate * span * foodFactor * waterFactor * ageFactor * fitnessFactor);
      food = Math.max(0, food - SIM.foodPerHour * span);
      hydration = Math.max(0, hydration - SIM.hydrationPerHour * span);
    }
    cursor = next;
  }
  run(
    "UPDATE characters SET energy = ?, food = ?, hydration = ? WHERE player_id = ?",
    Math.round(energy),
    Math.round(food),
    Math.round(hydration),
    playerId,
  );
}

function defaultNotificationAction(app: string): string {
  switch (app) {
    case "mail":
      return "/phone/mail";
    case "linkedwork":
      return "/phone/linkedwork";
    case "business":
      return "/business";
    case "calendar":
      return "/phone/calendar";
    case "bank":
      return "/phone/bank";
    case "police":
      return "/phone/police";
    case "bills":
      return "/phone/bills";
    case "newswire":
      return "/phone/newswire";
    case "messages":
      return "/phone/messages";
    case "hospital":
      return "/phone/hospital";
    case "gym":
      return "/phone/gym";
    case "housing":
      return "/phone/housing";
    case "food":
      return "/phone/food";
    case "family":
      return "/life";
    case "world":
      return "/world";
    default:
      return "/notifications";
  }
}

function defaultNotificationSender(app: string): string {
  switch (app) {
    case "mail":
      return "Corporate Mail";
    case "linkedwork":
      return "LinkedWork";
    case "business":
      return "Business desk";
    case "calendar":
      return "Calendar";
    case "bank":
      return "Bank";
    case "police":
      return "Metropolitan Police";
    case "bills":
      return "Billing";
    case "newswire":
      return "NewsWire";
    case "messages":
      return "Messages";
    case "hospital":
      return "Hospital";
    case "gym":
      return "Gym desk";
    case "housing":
      return "Estate office";
    case "food":
      return "Food delivery";
    case "family":
      return "Family desk";
    default:
      return "CUNIVERSE";
  }
}

const WALLET_INSURANCE_PREMIUM = 1500;
const WALLET_INSURANCE_DAYS = 30;
const WALLET_INSURANCE_COVER = 0.8;

function attemptRobbery(playerId: string, now: string, opts: { travel?: boolean } = {}): { amount: number; beatUp: boolean } | null {
  const save = one(
    "SELECT last_robbery_check, last_robbery_at, wallet_insurance_until FROM saves WHERE player_id = ?",
    playerId,
  );
  if (!save) return null;
  const hour = new Date(now).getUTCHours();
  const late = hour >= 22 || hour <= 4;
  if (!late) return null;
  const travel = Boolean(opts.travel);
  const date = now.slice(0, 10);
  if (!travel) {
    if (String(save.last_robbery_check ?? "") === date) return null;
    run("UPDATE saves SET last_robbery_check = ? WHERE player_id = ?", date, playerId);
  }
  const lastRobbery = save.last_robbery_at ? String(save.last_robbery_at) : null;
  const daysSince = lastRobbery ? (Date.parse(now) - Date.parse(lastRobbery)) / 86400_000 : 999;
  if (daysSince < 45) return null;
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  if (!character) return null;
  const wallet = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  const balance = wallet ? ledgerBalance(playerId, wallet.id as string) : 0;
  if (!wallet || balance <= 0) return null;
  // Late-night travel or a visit raises the risk. The nightly street roll stays the same.
  const chance = travel ? 0.45 : 0.5;
  if (Math.random() > chance) return null;
  // Take a share of the wallet (20% to 40%), never the whole balance.
  const stolen = Math.max(1, Math.min(balance, Math.round(balance * (0.2 + Math.random() * 0.2))));
  postTransaction({
    playerId,
    accountId: wallet.id as string,
    amount: -stolen,
    type: "robbery",
    description: "Robbed on the street",
    reference: `rob-${randomUUID().slice(0, 8)}`,
    timestamp: now,
  });
  // Wallet insurance pays back a share of the loss when the policy is active.
  const insuranceUntil = save.wallet_insurance_until ? Date.parse(String(save.wallet_insurance_until)) : NaN;
  const insured = Number.isFinite(insuranceUntil) && insuranceUntil > Date.parse(now);
  const insurancePayout = insured ? Math.round(stolen * WALLET_INSURANCE_COVER) : 0;
  if (insurancePayout > 0) {
    postTransaction({
      playerId,
      accountId: wallet.id as string,
      amount: insurancePayout,
      type: "insurance_payout",
      description: "Wallet insurance payout",
      reference: `ins-${randomUUID().slice(0, 8)}`,
      timestamp: now,
    });
    notify(
      playerId,
      "bank",
      "Wallet insurance payout",
      `Lekota Insurance paid ₦${insurancePayout.toLocaleString("en-NG")} back into your wallet after the robbery.`,
      null,
      { sender: "Lekota Insurance", action: "/phone/bank" },
    );
  }
  // A new robbery clears the last police report and records what was taken.
  run(
    "UPDATE saves SET last_robbery_at = ?, last_robbery_amount = ?, wallet_insurance_payout = ?, police_report_status = NULL, police_report_at = NULL, police_report_due_at = NULL, police_report_payout = 0 WHERE player_id = ?",
    now,
    stolen,
    insurancePayout,
    playerId,
  );
  // The new robbery cleared the old report, so close any case still under review.
  run("UPDATE police_cases SET status = 'closed', payout = 0 WHERE player_id = ? AND status = 'pending'", playerId);
  run(
    "INSERT INTO police_cases (id, player_id, robbery_at, amount, status, created_at) VALUES (?, ?, ?, ?, 'none', ?)",
    randomUUID(),
    playerId,
    now,
    stolen,
    now,
  );
  const beatUp = Math.random() < 0.4;
  if (beatUp) {
    run("UPDATE characters SET energy = 10, hospital_until = ? WHERE player_id = ?", addHours(now, 24), playerId);
  }
  const left = Math.max(0, balance - stolen);
  const eventId = recordEvent(playerId, "life.robbery", { amount: stolen, beatUp }, "system");
  notify(
    playerId,
    "police",
    "Robbed on the street",
    (beatUp
      ? `You were robbed and beaten on the street. ₦${stolen.toLocaleString("en-NG")} taken from your wallet. You are in hospital.`
      : `You were robbed on the street. ₦${stolen.toLocaleString("en-NG")} taken from your wallet.`) +
      ` You still have ₦${left.toLocaleString("en-NG")}.` +
      (insurancePayout > 0 ? ` Your wallet insurance paid back ₦${insurancePayout.toLocaleString("en-NG")}.` : ""),
    eventId,
    { sender: "City police", action: "/phone/police", priority: "high" },
  );
  return { amount: stolen, beatUp };
}

function applyBankMaintenance(playerId: string, now: string) {
  const save = one("SELECT last_bank_maintenance_at FROM saves WHERE player_id = ?", playerId);
  if (!save) return;
  const last = save.last_bank_maintenance_at ? String(save.last_bank_maintenance_at) : null;
  // Maintenance runs once per game month (about 30 days).
  const lastMs = last ? Date.parse(last) : 0;
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) return;
  const monthMs = 30 * 24 * 3600_000;
  if (last && nowMs - lastMs < monthMs) return;
  const bank = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'bank'", playerId);
  if (!bank) return;
  const fee = 500;
  const balance = ledgerBalance(playerId, bank.id as string);
  if (balance >= fee) {
    postTransaction({
      playerId,
      accountId: bank.id as string,
      amount: -fee,
      type: "maintenance",
      description: "Monthly bank maintenance",
      reference: `maint-${randomUUID().slice(0, 8)}`,
      timestamp: now,
    });
    notify(playerId, "bank", "Monthly bank maintenance", "A ₦500 maintenance fee was charged to your bank account.", null, {
      sender: "Bank",
      action: "/phone/bank",
    });
  }
  run("UPDATE saves SET last_bank_maintenance_at = ? WHERE player_id = ?", now, playerId);
}

/** Cash a pending police report after its 3-day review. Half comes back on success. */
function processPoliceReports(playerId: string, now: string) {
  const save = one(
    "SELECT last_robbery_at, last_robbery_amount, wallet_insurance_payout, police_report_status, police_report_due_at, police_report_payout FROM saves WHERE player_id = ?",
    playerId,
  );
  if (!save) return;
  if (String(save.police_report_status ?? "") !== "pending") return;
  const due = save.police_report_due_at ? Date.parse(String(save.police_report_due_at)) : NaN;
  if (!Number.isFinite(due) || Date.parse(now) < due) return;
  const stolen = Math.max(0, Number(save.last_robbery_amount ?? 0));
  // Insurance already paid part of the loss, so the police recover from the rest.
  const uncovered = Math.max(0, stolen - Math.max(0, Number(save.wallet_insurance_payout ?? 0)));
  const wallet = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  const recovered = unitSeed(`police:${playerId}:${String(save.last_robbery_at ?? "")}`) < 0.55;
  const payout = recovered ? Math.round(uncovered * 0.5) : 0;
  const caseRow = one(
    "SELECT id FROM police_cases WHERE player_id = ? AND robbery_at = ? ORDER BY created_at DESC LIMIT 1",
    playerId,
    String(save.last_robbery_at ?? ""),
  );
  if (wallet && payout > 0) {
    postTransaction({
      playerId,
      accountId: wallet.id as string,
      amount: payout,
      type: "police_recovery",
      description: "Police recovered stolen funds",
      reference: `rec-${randomUUID().slice(0, 8)}`,
      timestamp: now,
    });
    run("UPDATE saves SET police_report_status = 'recovered', police_report_payout = ? WHERE player_id = ?", payout, playerId);
    if (caseRow) {
      run("UPDATE police_cases SET status = 'recovered', payout = ? WHERE id = ?", payout, caseRow.id);
    }
    notify(
      playerId,
      "police",
      "Stolen funds recovered",
      `The police found the robbers. ₦${payout.toLocaleString("en-NG")} is back in your wallet.`,
      null,
      { sender: "Metropolitan Police", action: "/phone/police", priority: "high" },
    );
    return;
  }
  run("UPDATE saves SET police_report_status = 'closed', police_report_payout = 0 WHERE player_id = ?", playerId);
  if (caseRow) {
    run("UPDATE police_cases SET status = 'closed', payout = 0 WHERE id = ?", caseRow.id);
  }
  notify(
    playerId,
    "police",
    "Police case closed",
    "The police could not find the robbers. No money was recovered.",
    null,
    { sender: "Metropolitan Police", action: "/phone/police" },
  );
}

/** File a police report for the last robbery. The case settles in 3 game days. */
export function reportRobbery(playerId: string): { message: string } {
  tickPlayerTime(playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  const now = String(save.now);
  if (!save.last_robbery_at) throw new GameError("There is no robbery to report.");
  const status = String(save.police_report_status ?? "");
  if (status === "pending") throw new GameError("The police are still working on your report.");
  if (status === "recovered" || status === "closed") throw new GameError("The police already closed the case for your last robbery.");
  const daysSince = (Date.parse(now) - Date.parse(String(save.last_robbery_at))) / 86400_000;
  if (!Number.isFinite(daysSince) || daysSince > 7) throw new GameError("The police only take robbery reports within 7 days.");
  const stolen = Math.max(0, Number(save.last_robbery_amount ?? 0));
  if (stolen <= 0) throw new GameError("No wallet money was taken, so there is nothing to recover.");
  const uncovered = stolen - Math.max(0, Number(save.wallet_insurance_payout ?? 0));
  if (uncovered <= 0) throw new GameError("Your wallet insurance already paid you back for this robbery.");
  const dueAt = addDays(now, 3);
  run(
    "UPDATE saves SET police_report_status = 'pending', police_report_at = ?, police_report_due_at = ?, police_report_payout = 0 WHERE player_id = ?",
    now,
    dueAt,
    playerId,
  );
  run(
    "UPDATE police_cases SET status = 'pending', reported_at = ?, due_at = ?, payout = 0 WHERE id = (SELECT id FROM police_cases WHERE player_id = ? AND robbery_at = ? ORDER BY created_at DESC LIMIT 1)",
    now,
    dueAt,
    playerId,
    String(save.last_robbery_at),
  );
  notify(
    playerId,
    "police",
    "Police report filed",
    `You reported ₦${stolen.toLocaleString("en-NG")} stolen. The police will give an update in 3 days.`,
    null,
    { sender: "Metropolitan Police", action: "/phone/police" },
  );
  return { message: "Report filed. The police will give an update in 3 days." };
}

/** Buy 30 days of wallet cover. The premium comes from the bank account, or the wallet if the bank is short. */
export function buyWalletInsurance(playerId: string): { message: string } {
  tickPlayerTime(playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  const now = String(save.now);
  const bank = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'bank'", playerId);
  const wallet = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  const bankOk = Boolean(bank && ledgerBalance(playerId, bank.id as string) >= WALLET_INSURANCE_PREMIUM);
  const walletOk = Boolean(wallet && ledgerBalance(playerId, wallet.id as string) >= WALLET_INSURANCE_PREMIUM);
  const payer = bankOk ? bank : walletOk ? wallet : null;
  if (!payer) {
    throw new GameError(`Wallet cover costs ₦${WALLET_INSURANCE_PREMIUM.toLocaleString("en-NG")}. You do not have enough money in your bank or wallet.`);
  }
  const currentUntil = save.wallet_insurance_until ? Date.parse(String(save.wallet_insurance_until)) : NaN;
  const startMs = Number.isFinite(currentUntil) && currentUntil > Date.parse(now) ? currentUntil : Date.parse(now);
  const until = new Date(startMs + WALLET_INSURANCE_DAYS * 86400_000).toISOString();
  postTransaction({
    playerId,
    accountId: payer.id as string,
    amount: -WALLET_INSURANCE_PREMIUM,
    type: "insurance",
    description: "Wallet insurance premium",
    reference: `insp-${randomUUID().slice(0, 8)}`,
    timestamp: now,
  });
  run("UPDATE saves SET wallet_insurance_until = ? WHERE player_id = ?", until, playerId);
  notify(
    playerId,
    "bank",
    "Wallet cover active",
    `Your wallet is covered to ${until.slice(0, 10)}. If you are robbed, the insurer pays back ${Math.round(WALLET_INSURANCE_COVER * 100)}% of the loss.`,
    null,
    { sender: "Lekota Insurance", action: "/phone/bank" },
  );
  return { message: `Wallet cover active until ${until.slice(0, 10)}.` };
}

const WALLET_INSURANCE_REMIND_DAYS = 3;

/** Warn the player a few days before the wallet cover ends. Runs once per policy. */
function maybeRemindWalletInsurance(playerId: string, now: string) {
  const save = one(
    "SELECT wallet_insurance_until, wallet_insurance_reminded_until FROM saves WHERE player_id = ?",
    playerId,
  );
  if (!save) return;
  const untilText = save.wallet_insurance_until ? String(save.wallet_insurance_until) : "";
  const until = untilText ? Date.parse(untilText) : NaN;
  const nowMs = Date.parse(now);
  if (!Number.isFinite(until) || !Number.isFinite(nowMs)) return;
  if (until <= nowMs || until - nowMs > WALLET_INSURANCE_REMIND_DAYS * 86400_000) return;
  if (String(save.wallet_insurance_reminded_until ?? "") === untilText) return;
  run("UPDATE saves SET wallet_insurance_reminded_until = ? WHERE player_id = ?", untilText, playerId);
  notify(
    playerId,
    "bank",
    "Wallet cover ends soon",
    `Your wallet cover ends on ${untilText.slice(0, 10)}. Buy cover again to stay protected after a robbery.`,
    null,
    { sender: "Lekota Insurance", action: "/phone/bank" },
  );
}

/** Add the default sender and action to a notification row. */
function formatNotificationRow(row: Row) {
  let attachment: { label: string; kind: string; ref: string } | null = null;
  if (row.attachment) {
    try {
      attachment = JSON.parse(String(row.attachment));
    } catch {
      attachment = null;
    }
  }
  return {
    ...row,
    sender: (row.sender as string) ?? defaultNotificationSender(String(row.app)),
    attachment,
    action: (row.action as string) ?? defaultNotificationAction(String(row.app)),
  };
}

// Full ledger for the Ledger screen: newest entries with a running balance
// for each account. The state payload stays at the newest 40 rows.
export function ledgerFor(playerId: string, limit = 500) {
  const safeLimit = Math.max(1, Math.min(1000, Math.floor(Number(limit) || 500)));
  const rows = many(
    `SELECT t.id, t.account_id, t.amount, t.currency, t.type, t.description, t.reference, t.timestamp, t.status,
            a.label AS account_label, a.kind AS account_kind,
            SUM(t.amount) OVER (PARTITION BY t.account_id ORDER BY t.timestamp ASC, t.rowid ASC) AS balance_after
     FROM transactions t JOIN ledger_accounts a ON a.id = t.account_id
     WHERE t.player_id = ? AND t.status = 'posted'
     ORDER BY t.timestamp DESC, t.rowid DESC LIMIT ?`,
    playerId,
    safeLimit,
  );
  return {
    transactions: rows.map((row) => ({
      ...row,
      amount: Number(row.amount),
      balance_after: Number(row.balance_after),
    })),
  };
}

/** Spending for each of the last six months, counted from the full ledger. */
export function monthlySpendingFor(playerId: string) {
  const save = one("SELECT now FROM saves WHERE player_id = ? ORDER BY rowid DESC LIMIT 1", playerId);
  const parsed = new Date(save?.now ? String(save.now) : Date.now());
  const anchor = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const start = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - 5, 1)).toISOString();
  const rows = many(
    "SELECT amount, type, status, timestamp FROM transactions WHERE player_id = ? AND status = 'posted' AND timestamp >= ?",
    playerId,
    start,
  );
  return monthlySpendingFromRows(rows, anchor.toISOString());
}

/** Mark one notice, one app's notices, or every notice as read. */
export function markNotificationsRead(playerId: string, options: { id?: unknown; app?: unknown } = {}): number {
  const id = options.id;
  const app = options.app;
  if (typeof id === "string" && id) {
    return Number(run("UPDATE notifications SET read = 1 WHERE player_id = ? AND id = ?", playerId, id).changes);
  }
  if (typeof app === "string" && app.trim()) {
    return Number(
      run("UPDATE notifications SET read = 1 WHERE player_id = ? AND app = ?", playerId, app.trim()).changes,
    );
  }
  return Number(run("UPDATE notifications SET read = 1 WHERE player_id = ?", playerId).changes);
}

export function getState(playerId: string) {
  tickPlayerTime(playerId);
  syncNpcSchedules();
  const player = one("SELECT * FROM players WHERE id = ?", playerId)!;
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId)!;
  settleMedicalBills(playerId, save.now as string);
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId)!;
  // An older save may still share a flat. Move the couple to a free one.
  const home = ensurePlayerHome(playerId);
  if (home) character.household_id = home;
  ensureStarterTenancy(playerId, String(save.now));
  settlePendingLoans(playerId, save.now as string);
  serviceLoans(playerId, save.now as string);
  serviceCalendarReminders(playerId, save.now as string);
  applyBankMaintenance(playerId, save.now as string);
  attemptRobbery(playerId, save.now as string);
  processPoliceReports(playerId, save.now as string);
  maybeRemindWalletInsurance(playerId, save.now as string);
  maybeJailForDebt(playerId, save.now as string);
  releaseIfServed(playerId, save.now as string);
  const accounts = many("SELECT * FROM ledger_accounts WHERE player_id = ?", playerId).map((a) => ({
    ...a,
    balance: ledgerBalance(playerId, a.id as string),
    account_number: (a.account_number as string) ?? accountNumberFor(a.id as string),
  }));
  const employment = (() => {
    const row = one(
      `SELECT e.*, c.name AS company_name, c.industry, c.reputation AS company_reputation, c.headquarters AS company_location
       FROM employments e JOIN companies c ON c.id = e.company_id
       WHERE e.person_id = ? AND e.person_kind = 'player' ORDER BY e.start_date DESC LIMIT 1`,
      playerId,
    );
    if (!row) return undefined;
    const active = String(row.status ?? "") === "active" || String(row.status ?? "") === "probation";
    if (active) {
      // The month bar is always read from this month's tasks.
      const performance = monthlyPerformanceFor(playerId, row, String(save.now));
      if (Number(row.performance) !== performance) {
        run("UPDATE employments SET performance = ? WHERE id = ?", performance, row.id);
        row.performance = performance;
      }
    }
    const ladder = promotionLadderFor(row.company_id, row.department);
    return { ...row, career_ladder: ladder, career_rung: ladderIndexFor(ladder, String(row.role ?? "")) };
  })();
  // Only companies this player founded or works for.
  const companies = many(
    `SELECT * FROM companies WHERE id IN (
       SELECT company_id FROM shareholdings WHERE shareholder_id = ?
     ) OR id IN (
       SELECT company_id FROM employments WHERE person_id = ? AND person_kind = 'player'
     )`,
    playerId,
    playerId,
  ).map((c) => {
    const shs = many("SELECT * FROM shareholdings WHERE company_id = ?", c.id);
    const stakeholders = shs.map((s) => {
      let name = String(s.shareholder_id);
      if (s.shareholder_id === playerId) {
        const ch = one("SELECT display_name FROM players WHERE id = ?", playerId);
        name = String(ch?.display_name ?? name);
      } else {
        const npc = one("SELECT name FROM npcs WHERE id = ?", s.shareholder_id);
        if (npc?.name) name = String(npc.name);
      }
      const position =
        s.shareholder_id === playerId
          ? "Founder"
          : (one("SELECT role FROM npcs WHERE id = ?", s.shareholder_id)?.role as string) || "Shareholder";
      return {
        id: s.id,
        shareholder_id: s.shareholder_id,
        name,
        pct: Number(s.pct),
        share_class: s.share_class,
        voting_rights: Number(s.voting_rights),
        position,
      };
    });
    return { ...c, stakeholders };
  });
  const myRank = playerRank(playerId);
  const closeKinds = new Set(["friend", "partner", "spouse", "family", "mother", "father", "sibling"]);
  const relationships = many(
         `SELECT r.*, n.name, n.role, n.age, n.personality, n.bio, n.location_id, n.neighbourhood_id, n.knowledge_scope, n.company_id, n.extra,
       n.routine_kind, n.shift_start, n.shift_end, n.sleep_start, n.sleep_end, n.birth_date, n.life_stage, n.gender,
       n.stamina, n.household_id, n.death_date, n.health_status, h.label AS household_label,
       c.name AS company_name
     FROM relationships r JOIN npcs n ON n.id = r.npc_id
     LEFT JOIN companies c ON c.id = n.company_id
     LEFT JOIN households h ON h.id = n.household_id
     WHERE r.player_id = ? ORDER BY n.name`,
    playerId,
  ).map((raw: any) => {
    const r = npcForPlayer(raw, playerId);
    const gender = genderForNpcRecord(String(r.name ?? ""), r.gender);
    return {
    ...r,
    rank: npcRank(r.role),
    // Children under 12 have no phone of their own.
    phone: (Number(r.age ?? 0) >= 12 || !Number(r.age)) && (Number(r.phone_shared) === 1 || closeKinds.has(String(r.kind ?? ""))) ? phoneForNpc(r.npc_id as string) : null,
    is_contact: (Number(r.age ?? 0) >= 12 || !Number(r.age)) && (Number(r.phone_shared) === 1 || closeKinds.has(String(r.kind ?? ""))),
    can_talk: npcRank(r.role) <= myRank + 3,
    current_location: npcLocationAt(r, save.now as string),
    current_activity: npcActivityAt(r, save.now as string),
    account_number: accountNumberFor(r.npc_id as string),
    ...(() => {
      const avail = npcAvailability(r, save.now as string);
      return { online: avail.online, busy: avail.busy, online_label: avail.label, next_online: avail.nextOnline };
    })(),
    neighbourhood_id: (r.neighbourhood_id as string) ?? null,
    school_id: (r.school_id as string) ?? null,
    education_level: (r.education_level as string) ?? null,
    health_facility_id: (r.health_facility_id as string) ?? null,
    health_status: (r.health_status as string) ?? "healthy",
    religion: (r.religion as string) ?? null,
    religious_institution_id: (r.religious_institution_id as string) ?? null,
    sport_facility_id: (r.sport_facility_id as string) ?? null,
    sport_interest: (r.sport_interest as string) ?? null,
    civic_institution_id: (r.civic_institution_id as string) ?? null,
    corporate_location_id: (r.corporate_location_id as string) ?? null,
    birth_date: (r.birth_date as string) ?? null,
    life_stage: (r.life_stage as string) ?? lifeStageFor(Number(r.age ?? 30)).id,
    life_stage_label: lifeStageFor(Number(r.age ?? 30)).label,
    gender,
    gender_label: gender === "female" ? "Woman" : "Man",
    stamina: Number(r.stamina ?? 100),
    household_label: (r.household_label as string) ?? null,
    deceased: Boolean(r.death_date),
    stage: (r.stage as string) ?? "stranger",
    last_npc_message_at: (r.last_npc_message_at as string) ?? null,
    extra: Number(r.extra ?? 0) === 1,
    };
  });
  const transactions = many(
    "SELECT * FROM transactions WHERE player_id = ? ORDER BY timestamp DESC LIMIT 40",
    playerId,
  );
  const events = many(
    "SELECT * FROM calendar_events WHERE player_id = ? ORDER BY start_time ASC",
    playerId,
  );
  const notifications = many(
    "SELECT * FROM notifications WHERE player_id = ? ORDER BY created_at DESC LIMIT 40",
    playerId,
  );
  // Life events of the player's relations, for the Life events view.
  const lifeEvents = many(
    "SELECT * FROM notifications WHERE player_id = ? AND app = 'world' ORDER BY created_at DESC",
    playerId,
  )
    .filter((row) => isLifeEventNotification({ app: "world", title: String(row.title) }))
    .slice(0, 40);
  const posts = many(
    `SELECT p.*, CASE WHEN l.post_id IS NULL THEN 0 ELSE 1 END AS liked,
            (SELECT id FROM npcs WHERE name = p.author_name LIMIT 1) AS author_npc_id
     FROM posts p LEFT JOIN post_likes l ON l.post_id = p.id AND l.player_id = p.player_id
     WHERE p.player_id = ? ORDER BY p.created_at DESC, p.rowid DESC LIMIT 40`,
    playerId,
  );
  const vacancies = many(
    `SELECT v.*, c.name AS company_name, c.industry, c.reputation AS company_reputation
     FROM vacancies v JOIN companies c ON c.id = v.company_id ORDER BY v.level ASC, v.title ASC`,
  );
  const applications = many(
    `SELECT a.*, v.title AS vacancy_title, v.department, v.level, v.salary_min, v.salary_max, v.requirements,
            v.location_id, c.name AS company_name, c.industry,
            n.name AS interviewer_name, n.role AS interviewer_role
     FROM applications a
     JOIN vacancies v ON v.id = a.vacancy_id
     JOIN companies c ON c.id = a.company_id
     LEFT JOIN npcs n ON n.id = a.interviewer_id
     WHERE a.player_id = ? ORDER BY a.created_at DESC`,
    playerId,
  ).map((a) => ({
    ...a,
    questions:
      a.status === "interview" && a.interviewer_id
        ? publicQuestions(
            buildInterviewQuestions(
              {
                id: a.vacancy_id as string,
                title: a.vacancy_title as string,
                department: a.department as string,
                level: Number(a.level),
                salary_min: Number(a.salary_min),
                salary_max: Number(a.salary_max),
                requirements: a.requirements as string,
                company_name: a.company_name as string,
                industry: a.industry as string,
              },
              {
                name: (a.interviewer_name as string) ?? "Recruiter",
                role: (a.interviewer_role as string) ?? "Hiring manager",
              },
            ),
          )
        : undefined,
  }));
  pruneInPersonMessages(playerId, String(save.now));
  trimThreadMessages(playerId, String(save.now));
  expireNpcState(playerId, String(save.now));
  settleInProgressActions(playerId, String(save.now));
  // A reply that is still waiting for the person to wake up stays hidden.
  const messages = many(
    "SELECT * FROM messages WHERE player_id = ? AND (deliver_at IS NULL OR deliver_at <= ?) ORDER BY created_at ASC, rowid ASC",
    playerId,
    String(save.now),
  );
  abandonStaleInPersonTalks(playerId);
  // Messages still waiting for a sleeping or busy person. The chat shows these.
  const pendingReplies = many(
    `SELECT npc_id, channel, COUNT(*) AS count, MIN(created_at) AS since
     FROM pending_replies WHERE player_id = ? GROUP BY npc_id, channel`,
    playerId,
  );

  // Work that waited on a manager settles as soon as its decision time passes.
  resolveWorkSubmissions(playerId, String(save.now));
  // Trading months close, and a business reaches the market when its premises
  // and licences are ready. Both run on the one game clock.
  runBusinessCycle(playerId, String(save.now));
  ensureBoardMeetings(playerId);
  const workTasks = many(
    `SELECT * FROM work_tasks WHERE player_id = ?
     ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'submitted' THEN 1 ELSE 2 END, due_at ASC LIMIT 30`,
    playerId,
  ).map((task) => ({
    ...task,
    workflow: (() => {
      try {
        const steps = JSON.parse(String(task.workflow ?? "[]"));
        return Array.isArray(steps) ? steps : [];
      } catch {
        return [];
      }
    })(),
    score_breakdown: (() => {
      try {
        const parts = JSON.parse(String(task.score_breakdown ?? "[]"));
        return Array.isArray(parts) ? parts : [];
      } catch {
        return [];
      }
    })(),
  }));
  const reviews = many(
    "SELECT * FROM performance_reviews WHERE player_id = ? ORDER BY created_at DESC LIMIT 12",
    playerId,
  );
  const ownedCompany = playerOwnedCompany(playerId);
  if (ownedCompany) ensureSecretaryDepartment(String(ownedCompany.id));
  const departments = ownedCompany
    ? many("SELECT * FROM company_departments WHERE company_id = ? ORDER BY name", ownedCompany.id)
    : [];
  const projects = ownedCompany
    ? many("SELECT * FROM company_projects WHERE company_id = ? ORDER BY started_at DESC LIMIT 20", ownedCompany.id).map((p) => ({
        ...p,
        requirements: cleanRequirements(p.requirements, String(p.department ?? "")),
      }))
    : [];
  const worldEvents = many(
    "SELECT * FROM game_events WHERE player_id = ? ORDER BY created_at DESC LIMIT 30",
    playerId,
  );
  const loans = many("SELECT * FROM loans WHERE player_id = ? ORDER BY disbursed_at DESC", playerId).map(
    (loan) => ({ ...loan, outstanding: loanOutstanding(loan) }),
  );
  const assets = many("SELECT * FROM player_assets WHERE player_id = ? ORDER BY acquired_at DESC", playerId);
  const cash = accounts.reduce((sum, a) => sum + Number(a.balance), 0);
  const assetValue = assets
    .filter((a) => a.status === "owned")
    .reduce((sum, a) => sum + Number(a.value), 0);
  const debtValue = loans
    .filter((l) => l.status === "active" || l.status === "overdue")
    .reduce((sum, l) => sum + Number(l.outstanding), 0);
  const netWorth = {
    cash,
    assets: assetValue,
    debts: debtValue,
    total: cash + assetValue - debtValue,
  };
  const shareholdings = many("SELECT * FROM shareholdings WHERE shareholder_id = ?", playerId);
  const nowText = String(save.now);
  const robberyRow = one(
    "SELECT last_robbery_at, last_robbery_amount, wallet_insurance_until, wallet_insurance_payout, police_report_status, police_report_at, police_report_due_at, police_report_payout FROM saves WHERE player_id = ?",
    playerId,
  ) ?? save;
  const robbery = (() => {
    const lastAt = robberyRow.last_robbery_at ? String(robberyRow.last_robbery_at) : null;
    const rawStatus = String(robberyRow.police_report_status ?? "");
    const reportStatus =
      rawStatus === "pending" || rawStatus === "recovered" || rawStatus === "closed" ? rawStatus : "none";
    const lastAmount = Math.max(0, Number(robberyRow.last_robbery_amount ?? 0));
    const insurancePayout = Math.max(0, Number(robberyRow.wallet_insurance_payout ?? 0));
    const insuranceUntil = robberyRow.wallet_insurance_until ? String(robberyRow.wallet_insurance_until) : null;
    const insuranceActive = Boolean(insuranceUntil && Date.parse(insuranceUntil) > Date.parse(nowText));
    return {
      lastAt,
      lastAmount,
      reportStatus,
      reportAt: robberyRow.police_report_at ? String(robberyRow.police_report_at) : null,
      reportDueAt: robberyRow.police_report_due_at ? String(robberyRow.police_report_due_at) : null,
      reportPayout: Math.max(0, Number(robberyRow.police_report_payout ?? 0)),
      insuranceUntil,
      insuranceActive,
      insurancePremium: WALLET_INSURANCE_PREMIUM,
      insuranceDays: WALLET_INSURANCE_DAYS,
      insuranceCoverPct: Math.round(WALLET_INSURANCE_COVER * 100),
      insurancePayout,
    };
  })();
  // Older saves have no case rows yet. Fill one from the last robbery.
  if (robbery.lastAt && !one("SELECT id FROM police_cases WHERE player_id = ? AND robbery_at = ?", playerId, robbery.lastAt)) {
    run(
      "INSERT INTO police_cases (id, player_id, robbery_at, amount, status, reported_at, due_at, payout, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      randomUUID(),
      playerId,
      robbery.lastAt,
      robbery.lastAmount,
      robbery.reportStatus,
      robbery.reportAt,
      robbery.reportDueAt,
      robbery.reportPayout,
      robbery.lastAt,
    );
  }
  const policeCases = many(
    "SELECT id, robbery_at, amount, status, reported_at, due_at, payout FROM police_cases WHERE player_id = ? ORDER BY robbery_at DESC LIMIT 20",
    playerId,
  ).map((row) => {
    const robberyAt = String(row.robbery_at);
    const amount = Math.max(0, Number(row.amount ?? 0));
    const status = ["pending", "recovered", "closed"].includes(String(row.status)) ? String(row.status) : "none";
    const days = (Date.parse(nowText) - Date.parse(robberyAt)) / 86400_000;
    return {
      id: String(row.id),
      robberyAt,
      amount,
      status,
      reportedAt: row.reported_at ? String(row.reported_at) : null,
      dueAt: row.due_at ? String(row.due_at) : null,
      payout: Math.max(0, Number(row.payout ?? 0)),
      canReport: status === "none" && amount > 0 && days >= 0 && days <= 7,
      latest: robberyAt === robbery.lastAt,
    };
  });
  const bills = listBills(playerId, nowText);
  const weekly = weeklySummaryFor(playerId, nowText);
  const weather = weatherFor(nowText);
  const sports = sportWorld(nowText);
  const market = marketPrices(nowText);
  const holdings = many("SELECT * FROM player_trades WHERE player_id = ? ORDER BY ticker", playerId).map((h) => {
    const quote = market.find((m) => m.ticker === h.ticker);
    const price = quote?.price ?? Number(h.avg_price);
    return {
      ...h,
      price,
      value: price * Number(h.quantity),
      gain: (price - Number(h.avg_price)) * Number(h.quantity),
    };
  });
  const portfolioValue = holdings.reduce((sum, h) => sum + h.value, 0);
  const skills = skillsFor(playerId);
  // Jail may have started in this very call, so read the row again.
  const jailRow = one("SELECT jail_until, jail_reason FROM characters WHERE player_id = ?", playerId) ?? character;
  const jail = jailStatus(jailRow, nowText);
  const payroll = (() => {
    const status = String(employment?.status ?? "");
    if (!employment || (status !== "active" && status !== "probation")) return null;
    const gross = Number(employment.salary);
    const deduction = Math.max(0, Math.min(gross, Number(employment.salary_deduction ?? 0)));
    return {
      payday: new Date(nextPaydayMs(Date.parse(nowText))).toISOString(),
      gross,
      deduction,
      net: gross - deduction,
      company: (employment.company_name as string) ?? null,
      role: String(employment.role ?? ""),
    };
  })();

  // Real people at the player's current place. A relationship row is not
  // needed for an NPC to be seen: anyone in the building appears here.
  const hereId = String(character.location_id);
  const linkedNpcIds = new Set(relationships.map((r: any) => String(r.npc_id)));
  const unlinkedHere: any[] = [];
  for (const rawNpc of many("SELECT * FROM npcs")) {
    const npcId = String(rawNpc.id);
    if (linkedNpcIds.has(npcId) || rawNpc.death_date) continue;
    const person = npcForPlayer(rawNpc, playerId);
    const routine = npcRoutine(person, String(save.now));
    if (routine.location !== hereId) continue;
    const avail = npcAvailability(person, String(save.now));
    const seed = NPCS.find((n) => n.id === npcId);
    const base = seed?.base ?? { trust: 6, respect: 18, loyalty: 0, affection: 4, fear: 0, rivalry: 0, influence: 10 };
    const role = String(person.role ?? "");
    const company = person.company_id ? one("SELECT name FROM companies WHERE id = ?", person.company_id) : null;
    unlinkedHere.push({
      id: `seen-${npcId}`,
      player_id: playerId,
      npc_id: npcId,
      name: person.name,
      role,
      age: person.age,
      personality: person.personality,
      bio: person.bio,
      location_id: person.location_id,
      neighbourhood_id: person.neighbourhood_id ?? null,
      school_id: person.school_id ?? null,
      education_level: person.education_level ?? null,
      health_facility_id: person.health_facility_id ?? null,
      religion: person.religion ?? null,
      religious_institution_id: person.religious_institution_id ?? null,
      sport_facility_id: person.sport_facility_id ?? null,
      sport_interest: person.sport_interest ?? null,
      civic_institution_id: person.civic_institution_id ?? null,
      corporate_location_id: person.corporate_location_id ?? null,
      company_id: person.company_id ?? null,
      company_name: (company?.name as string) ?? null,
      knowledge_scope: String(person.knowledge_scope ?? ""),
      rank: npcRank(role),
      phone: null,
      is_contact: false,
      can_talk: npcRank(role) <= myRank + 3,
      current_location: routine.location,
      current_activity: routine.activity,
      account_number: accountNumberFor(npcId),
      online: avail.online,
      busy: avail.busy,
      online_label: avail.label,
      next_online: avail.nextOnline,
      birth_date: person.birth_date ?? null,
      life_stage: person.life_stage ?? null,
      life_stage_label: person.life_stage ? lifeStageFor(Number(person.age ?? 30)).label : null,
      gender: genderForNpcRecord(String(person.name ?? ""), person.gender),
      gender_label: genderForNpcRecord(String(person.name ?? ""), person.gender) === "female" ? "Woman" : "Man",
      stamina: Number(person.stamina ?? 100),
      household_label: person.household_label ?? null,
      deceased: false,
      stage: "stranger",
      last_npc_message_at: null,
      extra: Number(person.extra ?? 0) === 1,
      trust: base.trust,
      respect: base.respect,
      loyalty: base.loyalty,
      affection: base.affection,
      fear: base.fear,
      rivalry: base.rivalry,
      influence: base.influence,
      summary: "",
      updated_at: String(save.now),
      kind: "stranger",
    });
  }
  const locationPeople = [
    ...relationships.filter((r: any) => r.current_location === hereId && !r.deceased),
    ...unlinkedHere,
  ];
  // Fake crowd for the place the player is standing in right now.
  const presentHere = locationPeople.length;
  const locationCrowd = locationCrowdAt(
    hereId,
    String(save.now),
    presentHere,
    isHoliday(String(save.now)),
  );

  return {
    player: { id: player.id, displayName: player.display_name, createdAt: player.created_at, hasPassword: Boolean(player.password_hash) },
    save: {
      id: save.id,
      worldId: save.world_id,
      now: save.now,
      day: save.day,
      objective: save.objective,
      version: save.save_version,
    },
    character: { ...character, rank: myRank, age: characterAge(character, save.now as string) },
    accounts,
    employment,
    payroll,
    companies,
    relationships,
    locationPeople,
    locationCrowd,
    transactions,
    calendar: events,
    notifications: notifications.map(formatNotificationRow),
    lifeEvents: lifeEvents.map(formatNotificationRow),
    posts,
    vacancies,
    applications,
    messages,
    pendingReplies,
    npcActions: npcActionsFor(playerId),
    inProgressActions: inProgressActionsFor(playerId),
    actionReceipts: actionReceiptsFor(playerId, String(save.now)),
    workTasks,
    reviews,
    departments,
    projects,
    deals: dealOffersFor(playerId, String(save.now)),
    boughtBusinesses: boughtBusinessesOverview(playerId),
    worldEvents,
    loans,
    assets,
    netWorth,
    shareholdings,
    bills,
    weekly,
    weather,
    sports,
    market,
    holdings,
    portfolioValue,
    skills,
    jail,
    robbery,
    policeCases,
    business: businessOverview(playerId),
    boardroom: boardroomOverview(playerId),
    population: populationSummary(save.now as string),
    gym: gymOverview(playerId),
    adoption: adoptionOverview(playerId),
    facilities: facilityAudit(),
    housing: housingOverview(playerId),
    family: familyOverview(playerId),
    romance: romanceOverview(playerId),
    hospital: hospitalOverview(playerId),
    gameOver: character.game_over_at ? String(character.game_over_at) : null,
    terminalIllnessUntil: character.terminal_illness_until ? String(character.terminal_illness_until) : null,
    story: {
      year: storyYear(save.now as string),
      ...storyBeat(save.now as string),
      effect: storyEffect(save.now as string),
      effectLine: storyEffectLine(save.now as string),
    },
  };
}

// ---------------------------------------------------------------------------
// Work tasks and performance reviews
// ---------------------------------------------------------------------------

type TaskType =
  | "individual"
  | "delegation"
  | "senior_review"
  | "managerial"
  | "boss"
  | "team"
  | "administrative"
  | "decision"
  | "inspection"
  | "escalation";

type TaskAuthority = "self" | "senior" | "manager" | "boss" | "team";

interface TaskTemplate {
  title: string;
  detail: string;
  department: string;
  difficulty: number;
  priority: "low" | "normal" | "high" | "urgent";
  estimateMinutes: number;
  type?: TaskType;
}

const TASK_POOL: TaskTemplate[] = [
  // General office work that fits any role.
  { title: "Close the weekly report", detail: "Pull the numbers, note the two biggest moves and send a one-page summary to your manager.", department: "General", difficulty: 1, priority: "normal", estimateMinutes: 45 },
  { title: "Answer the client query queue", detail: "Clear the open tickets. Escalate anything that needs a credit or pricing call.", department: "General", difficulty: 1, priority: "high", estimateMinutes: 60 },
  { title: "Tidy the shared drive", detail: "Rename the loose files, archive last month's folder and leave a short index note.", department: "General", difficulty: 1, priority: "low", estimateMinutes: 30 },
  { title: "Book the meeting room", detail: "Find a slot that suits both teams and send the invite with an agenda.", department: "General", difficulty: 1, priority: "low", estimateMinutes: 15 },
  { title: "Update the team roster", detail: "Check leave, training and shift swaps, then post the week's roster.", department: "General", difficulty: 1, priority: "normal", estimateMinutes: 30 },
  { title: "Draft the weekly stand-up notes", detail: "Three wins, three blockers, three next steps. Keep it to one screen.", department: "General", difficulty: 1, priority: "normal", estimateMinutes: 20 },
  { title: "Chase the missing approvals", detail: "Find who is holding up the three pending sign-offs and get them moving.", department: "General", difficulty: 2, priority: "high", estimateMinutes: 40 },
  { title: "File the expense claims", detail: "Match receipts to claims, reject the ones without proof, and submit the batch.", department: "General", difficulty: 2, priority: "normal", estimateMinutes: 45 },
  { title: "Prepare the month-end pack", detail: "Reconcile the figures and flag any line that will not close on time.", department: "Finance", difficulty: 2, priority: "high", estimateMinutes: 90 },
  { title: "Review the overdue credit file", detail: "Read the file, write the exposure and the options, and send it to your manager.", department: "Finance", difficulty: 3, priority: "urgent", estimateMinutes: 120 },
  { title: "Reconcile the suspense account", detail: "Match the stray entries to a ledger line and clear the rest to a holding account.", department: "Finance", difficulty: 2, priority: "normal", estimateMinutes: 60 },
  { title: "Run the payroll check", detail: "Compare gross to net, confirm tax and pension, and flag any variance over one percent.", department: "Finance", difficulty: 2, priority: "urgent", estimateMinutes: 75 },
  { title: "Chase the late invoice", detail: "Call the client, agree a date, and log the promise in the receivables tracker.", department: "Finance", difficulty: 1, priority: "high", estimateMinutes: 30 },
  { title: "Update the cash-flow forecast", detail: "Refresh the next eight weeks from the latest receipts and payments.", department: "Finance", difficulty: 2, priority: "normal", estimateMinutes: 60 },
  { title: "Check the variance report", detail: "Explain the three largest gaps between budget and actual spend.", department: "Finance", difficulty: 2, priority: "normal", estimateMinutes: 45 },
  { title: "Fix the release blocker", detail: "Reproduce the fault, write the cause and ship the smallest safe fix.", department: "Technology", difficulty: 2, priority: "urgent", estimateMinutes: 90 },
  { title: "Test the new onboarding flow", detail: "Walk the flow as a new user and log every break with a screenshot.", department: "Technology", difficulty: 1, priority: "normal", estimateMinutes: 60 },
  { title: "Clear the bug backlog", detail: "Close the stale tickets, reproduce the rest and tag them by area.", department: "Technology", difficulty: 2, priority: "normal", estimateMinutes: 75 },
  { title: "Write the API change note", detail: "Document the new endpoint, the breaking change and the migration step.", department: "Technology", difficulty: 2, priority: "high", estimateMinutes: 45 },
  { title: "Review the pull request", detail: "Read the diff, run the tests and leave clear comments on the risky parts.", department: "Technology", difficulty: 2, priority: "normal", estimateMinutes: 40 },
  { title: "Fix the slow query", detail: "Find the query, add the missing index and check the plan again.", department: "Technology", difficulty: 3, priority: "high", estimateMinutes: 90 },
  { title: "Update the status page", detail: "Post the incident summary, the cause and the fix. Keep it plain.", department: "Technology", difficulty: 1, priority: "urgent", estimateMinutes: 20 },
  { title: "Cover the short shift", detail: "Two people called in sick. Keep the critical posts covered and record the gap.", department: "Operations", difficulty: 2, priority: "urgent", estimateMinutes: 120 },
  { title: "Check the supplier delivery", detail: "Count the delivery against the order and refuse short or damaged stock.", department: "Operations", difficulty: 1, priority: "high", estimateMinutes: 45 },
  { title: "Recount the warehouse stock", detail: "Spot-check the top twenty lines and log any variance over five percent.", department: "Operations", difficulty: 2, priority: "normal", estimateMinutes: 90 },
  { title: "Book the courier run", detail: "Group the urgent parcels, weigh them and print the labels before four.", department: "Operations", difficulty: 1, priority: "high", estimateMinutes: 30 },
  { title: "Fix the broken printer", detail: "Clear the jam, replace the drum and test on three different paper sizes.", department: "Operations", difficulty: 1, priority: "normal", estimateMinutes: 25 },
  { title: "Update the safety checklist", detail: "Walk the floor, tick the items and log the two things that need fixing.", department: "Operations", difficulty: 1, priority: "normal", estimateMinutes: 40 },
  { title: "Rebuild the pitch deck", detail: "Cut it to ten slides and put the ask on the first one.", department: "Sales", difficulty: 2, priority: "high", estimateMinutes: 90 },
  { title: "Call the three quiet accounts", detail: "Find out why they stopped buying and log one next step per account.", department: "Sales", difficulty: 1, priority: "high", estimateMinutes: 45 },
  { title: "Update the lead tracker", detail: "Add the new leads, drop the dead ones and note the next action for each.", department: "Sales", difficulty: 1, priority: "normal", estimateMinutes: 30 },
  { title: "Prepare the quote", detail: "Price the request, check the margin and send it with a clear expiry date.", department: "Sales", difficulty: 2, priority: "high", estimateMinutes: 45 },
  { title: "Follow up the proposal", detail: "Call the contact, ask for the decision date and note any new objection.", department: "Sales", difficulty: 1, priority: "normal", estimateMinutes: 25 },
  { title: "Log the lost deal", detail: "Record why it was lost and which competitor took it.", department: "Sales", difficulty: 1, priority: "low", estimateMinutes: 15 },
  { title: "Screen the new CVs", detail: "Shortlist five, reject the rest with a short reason and book the calls.", department: "Human Resources", difficulty: 2, priority: "normal", estimateMinutes: 60 },
  { title: "Book the training room", detail: "Confirm the trainer, the headcount and the catering, then send the invite.", department: "Human Resources", difficulty: 1, priority: "low", estimateMinutes: 25 },
  { title: "Update the staff handbook", detail: "Add the new leave rule and remove the two lines that no longer apply.", department: "Human Resources", difficulty: 2, priority: "normal", estimateMinutes: 45 },
  { title: "Run the attendance check", detail: "Match the clock-in log to the roster and flag the gaps.", department: "Human Resources", difficulty: 1, priority: "normal", estimateMinutes: 30 },
  { title: "Draft the job advert", detail: "Write the role, the pay band and the three must-have skills.", department: "Human Resources", difficulty: 2, priority: "high", estimateMinutes: 40 },
  { title: "Plan the campaign brief", detail: "Set the goal, the audience, the budget and the one number that decides success.", department: "Marketing", difficulty: 2, priority: "high", estimateMinutes: 75 },
  { title: "Write the newsletter", detail: "One story, one offer, one call to action. Keep it under two hundred words.", department: "Marketing", difficulty: 1, priority: "normal", estimateMinutes: 45 },
  { title: "Review the ad spend", detail: "Cut the channel that is not paying and move the budget to the one that is.", department: "Marketing", difficulty: 2, priority: "normal", estimateMinutes: 40 },
  { title: "Update the website copy", detail: "Fix the three typos, update the price and check the links.", department: "Marketing", difficulty: 1, priority: "low", estimateMinutes: 25 },
  { title: "Check the contract clause", detail: "Read the termination line and note the notice period and the penalty.", department: "Legal", difficulty: 2, priority: "high", estimateMinutes: 45 },
  { title: "File the compliance return", detail: "Complete the form, attach the supporting documents and submit before the deadline.", department: "Legal", difficulty: 2, priority: "urgent", estimateMinutes: 60 },
  { title: "Log the customer complaint", detail: "Record the issue, the channel and the promised fix date.", department: "Customer Service", difficulty: 1, priority: "high", estimateMinutes: 20 },
  { title: "Clear the support backlog", detail: "Answer the oldest twenty tickets and escalate the three that need a refund.", department: "Customer Service", difficulty: 2, priority: "high", estimateMinutes: 90 },
  { title: "Write the FAQ entry", detail: "Answer the top recurring question in plain language.", department: "Customer Service", difficulty: 1, priority: "low", estimateMinutes: 25 },
  { title: "Review the dashboard numbers", detail: "Check the five headline metrics and note anything that moved more than ten percent.", department: "Data", difficulty: 1, priority: "normal", estimateMinutes: 30 },
  { title: "Fix the broken report", detail: "Find the null in the source data and rerun the extract.", department: "Data", difficulty: 2, priority: "high", estimateMinutes: 60 },
  { title: "Build the weekly extract", detail: "Pull the records, check the row count and drop the file in the shared folder.", department: "Data", difficulty: 1, priority: "normal", estimateMinutes: 30 },
  // Task types that need other people. They test more than one skill.
  { title: "Brief the clerk on the filing run", detail: "Hand the filing to a junior clerk, set the order and check the first shelf.", department: "General", difficulty: 1, priority: "normal", estimateMinutes: 30, type: "delegation" },
  { title: "Send the credit paper to a senior analyst", detail: "Finish the paper, add the two risk lines and pass it to a senior analyst for a read.", department: "Finance", difficulty: 2, priority: "high", estimateMinutes: 60, type: "senior_review" },
  { title: "Get the leave request approved", detail: "Fill the form, attach the roster cover and send it to your manager.", department: "General", difficulty: 1, priority: "normal", estimateMinutes: 25, type: "administrative" },
  { title: "Take the supplier choice to your manager", detail: "Compare the three quotes, pick one and put the choice to your manager.", department: "Operations", difficulty: 2, priority: "high", estimateMinutes: 45, type: "managerial" },
  { title: "Report the month-end result to the boss", detail: "Close the numbers, write one page and take it to the boss.", department: "Finance", difficulty: 3, priority: "high", estimateMinutes: 90, type: "boss" },
  { title: "Run the campaign handover", detail: "Brief the team, collect the copy and the artwork, then sign the pack off.", department: "Marketing", difficulty: 2, priority: "normal", estimateMinutes: 75, type: "team" },
  { title: "Choose the new support vendor", detail: "Read the three offers, weigh cost against cover and pick a route.", department: "Operations", difficulty: 2, priority: "normal", estimateMinutes: 50, type: "decision" },
  { title: "Inspect the closed tickets", detail: "Check a sample of closed tickets for a real fix and record what you find.", department: "Customer Service", difficulty: 2, priority: "normal", estimateMinutes: 45, type: "inspection" },
  { title: "Escalate the broken stock count", detail: "Log the mismatch, note the risk and send it up with two options.", department: "Operations", difficulty: 2, priority: "urgent", estimateMinutes: 40, type: "escalation" },
];

function taskPoolFor(department: string): TaskTemplate[] {
  const text = department.toLowerCase();
  const match = TASK_POOL.filter((t) => {
    if (t.department === "General") return true;
    const d = t.department.toLowerCase();
    if (d === "finance") return /finance|bank|credit|account|audit|treasury|risk/.test(text);
    if (d === "technology") return /technology|product|platform|software|data|it\b|engineering|digital/.test(text);
    if (d === "operations") return /operation|logistic|supply|warehouse|dispatch|facilit/.test(text);
    if (d === "sales") return /commercial|retail|sales|buying|category|market|growth/.test(text);
    if (d === "human resources") return /human resource|people|talent|hr\b/.test(text);
    if (d === "marketing") return /marketing|brand|communication|content/.test(text);
    if (d === "legal") return /legal|compliance|governance/.test(text);
    if (d === "customer service") return /customer|support|service|care/.test(text);
    if (d === "data") return /data|analytics|reporting/.test(text);
    return false;
  });
  return match.length > 0 ? match : TASK_POOL.filter((t) => t.department === "General");
}

// Each task type has its own route and completion authority.
const TASK_ROUTES: Record<TaskType, { authority: TaskAuthority; steps: { label: string; actor: "you" | "other" }[] }> = {
  individual: { authority: "self", steps: [{ label: "You do the work", actor: "you" }] },
  delegation: {
    authority: "team",
    steps: [
      { label: "You brief the person", actor: "you" },
      { label: "They do the work", actor: "other" },
      { label: "You check the result", actor: "you" },
    ],
  },
  senior_review: {
    authority: "senior",
    steps: [
      { label: "You prepare the work", actor: "you" },
      { label: "A senior colleague reviews it", actor: "other" },
    ],
  },
  managerial: {
    authority: "manager",
    steps: [
      { label: "You prepare the submission", actor: "you" },
      { label: "Your manager decides", actor: "other" },
    ],
  },
  boss: {
    authority: "boss",
    steps: [
      { label: "You finish the assignment", actor: "you" },
      { label: "The boss signs it off", actor: "other" },
    ],
  },
  team: {
    authority: "team",
    steps: [
      { label: "You brief the team", actor: "you" },
      { label: "The team adds their part", actor: "other" },
      { label: "You check and sign off", actor: "you" },
    ],
  },
  administrative: {
    authority: "senior",
    steps: [
      { label: "You complete the record", actor: "you" },
      { label: "A senior officer checks the entry", actor: "other" },
    ],
  },
  decision: {
    authority: "manager",
    steps: [
      { label: "You study the options", actor: "you" },
      { label: "You choose a route", actor: "you" },
      { label: "Your manager confirms it", actor: "other" },
    ],
  },
  inspection: {
    authority: "manager",
    steps: [
      { label: "You inspect the work", actor: "you" },
      { label: "You record the findings", actor: "you" },
      { label: "Your manager receives the report", actor: "other" },
    ],
  },
  escalation: {
    authority: "senior",
    steps: [
      { label: "You write the problem note", actor: "you" },
      { label: "A senior manager decides", actor: "other" },
    ],
  },
};

function taskTypeFor(template: TaskTemplate): TaskType {
  if (template.type) return template.type;
  const text = `${template.title} ${template.detail}`.toLowerCase();
  if (/inspect|audit|spot-check|recount|verify/.test(text)) return "inspection";
  if (/choose|decide|select|pick a route|plan the/.test(text)) return "decision";
  if (/file|submit|form|register|update the .*record|book/.test(text)) return "administrative";
  if (/review the pull request|review the credit|review the file/.test(text)) return "senior_review";
  return "individual";
}

/** The person who signs the task off. The closest rank above the player wins. */
function pickApprover(employment: Row, authority: TaskAuthority): Row | undefined {
  const myRank = playerRank(String(employment.person_id));
  const company = one("SELECT id FROM companies WHERE id = ?", employment.company_id);
  if (!company) return undefined;
  const rows = many("SELECT * FROM npcs WHERE company_id = ?", employment.company_id).filter(
    (npc) => npcRank(npc.role) > myRank,
  );
  if (rows.length === 0) return undefined;
  const target = authority === "boss" ? 100 : authority === "manager" ? myRank + 2 : myRank + 1;
  return rows.sort((a, b) => Math.abs(npcRank(a.role) - target) - Math.abs(npcRank(b.role) - target))[0];
}

function buildWorkflow(type: TaskType, approverName: string | null): { label: string; who: string }[] {
  const route = TASK_ROUTES[type] ?? TASK_ROUTES.individual;
  return route.steps.map((step) => ({
    label: step.actor === "you" ? step.label : approverName ? `${step.label} · ${approverName}` : step.label,
    who: step.actor === "you" ? "you" : approverName ?? "Someone senior",
  }));
}

function readWorkflow(task: Row): { label: string; who: string }[] {
  try {
    const parsed = JSON.parse(String(task.workflow ?? "[]"));
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // A task from an older save has no route. Treat it as a personal task.
  }
  return [{ label: "You do the work", who: "you" }];
}

function activeEmployment(playerId: string): Row | undefined {
  return one(
    `SELECT * FROM employments WHERE person_id = ? AND person_kind = 'player'
     AND status IN ('probation', 'active') ORDER BY start_date DESC LIMIT 1`,
    playerId,
  );
}

/**
 * The month performance bar is the average mark of the tasks closed in the
 * current calendar month. A done task adds its score; a failed, rejected or
 * missed task adds 0. With no closed tasks this month the bar is 0, so every
 * player starts each month from 0. A perfect 100 needs every task at 100/100.
 */
function monthlyPerformanceFor(playerId: string, employment: Row, now: string): number {
  const month = String(now ?? "").slice(0, 7);
  if (!month) return 0;
  const rows = many(
    `SELECT status, score, completed_at, due_at, created_at FROM work_tasks
     WHERE player_id = ? AND employment_id = ? AND status IN ('done','failed','rejected','missed')`,
    playerId,
    employment.id,
  );
  let count = 0;
  let sum = 0;
  for (const task of rows) {
    const closedAt = String(task.completed_at ?? task.due_at ?? task.created_at ?? "");
    if (closedAt.slice(0, 7) !== month) continue;
    count += 1;
    const status = String(task.status);
    if (status === "done") sum += clamp(Number(task.score ?? 0));
    else sum += status === "rejected" ? 30 : 40;
  }
  if (count === 0) return 0;
  return clamp(Math.round(sum / count));
}

/** Write the current month's bar back to the employment row. */
function refreshMonthlyPerformance(playerId: string, employmentId?: string, now?: string): void {
  const employment = employmentId
    ? one("SELECT * FROM employments WHERE id = ?", employmentId)
    : activeEmployment(playerId);
  if (!employment) return;
  const nowText = now ?? String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? "");
  if (!nowText) return;
  const performance = monthlyPerformanceFor(playerId, employment, nowText);
  run("UPDATE employments SET performance = ? WHERE id = ?", performance, employment.id);
}

/** Apply a salary fine. percent is a percent of monthly salary (e.g. 0.5 = 0.5%). */
function applySalaryFine(playerId: string, percent: number, reason: string, when: string) {
  const employment = activeEmployment(playerId);
  if (!employment) return;
  const personalAccount = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!personalAccount) return;
  const fine = Math.round((Number(employment.salary) * percent) / 100);
  if (fine <= 0) return;
  try {
    postTransaction({
      playerId,
      accountId: personalAccount.id as string,
      amount: -fine,
      type: "salary_fine",
      description: `Salary fine - ${reason}`,
      reference: `fine-${randomUUID().slice(0, 8)}`,
      timestamp: when,
    });
    notify(playerId, "bank", "Salary deduction", `₦${fine.toLocaleString("en-NG")} deducted: ${reason}.`, null, {
      sender: "Payroll",
      action: "/phone/bank",
      priority: "high",
    });
  } catch {
    // The fine must not stop the action that triggered it.
  }
}

function openTaskCount(playerId: string): number {
  const row = one("SELECT COUNT(*) AS n FROM work_tasks WHERE player_id = ? AND status = 'open'", playerId);
  return Number(row?.n ?? 0);
}

function createWorkTask(playerId: string, employment: Row, now: string, dueInDays: number): string {
  const pool = taskPoolFor(employment.department as string);
  const template = pool[Math.floor(Math.random() * pool.length)];
  const id = randomUUID();
  const dueAt = nextWeekdayIso(addDays(now, dueInDays));
  const type = taskTypeFor(template);
  const route = TASK_ROUTES[type];
  const workMode =
    type === "inspection" || type === "team" || type === "managerial" || type === "boss"
      ? "office"
      : "online";
  const needsPerson = route.authority !== "self" && route.authority !== "team";
  const approver = needsPerson ? pickApprover(employment, route.authority) : undefined;
  const teamName = route.authority === "team" ? "the team" : null;
  const workflow = buildWorkflow(type, approver ? String(approver.name) : teamName);
  run(
    `INSERT INTO work_tasks
      (id, player_id, employment_id, company_id, title, detail, department, difficulty, priority, estimate_minutes, status, due_at, created_at,
       task_type, authority, workflow, approver_id, stage, work_mode)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, 0, ?)`,
    id,
    playerId,
    employment.id,
    employment.company_id,
    template.title,
    template.detail,
    employment.department,
    template.difficulty,
    template.priority,
    template.estimateMinutes,
    dueAt,
    now,
    type,
    route.authority,
    JSON.stringify(workflow),
    approver ? approver.id : null,
    workMode,
  );
  notify(
    playerId,
    "calendar",
    `New task - ${template.title}`,
    `${template.detail} Due ${dueAt.slice(0, 10)}. Open Career to start it.`,
    null,
    { sender: approver ? String(approver.name) : "Your manager", action: "/career" },
  );
  return id;
}

export function seedWorkTasks(playerId: string, now: string) {
  const employment = activeEmployment(playerId);
  if (!employment) return;
  // Weekends add no new work. Existing Friday work stays open for the weekend.
  if (isWeekendIso(now)) return;
  for (let i = 0; i < 3; i++) {
    if (openTaskCount(playerId) >= 5) break;
    createWorkTask(playerId, employment, now, i + 1);
  }
}

function maybeCreateWorkTask(playerId: string, now: string) {
  const employment = activeEmployment(playerId);
  if (!employment) return;
  if (isWeekendIso(now)) return;
  if (openTaskCount(playerId) >= 5) return;
  if (Math.random() < 0.75) createWorkTask(playerId, employment, now, 1 + Math.floor(Math.random() * 3));
}

function markMissedTasks(playerId: string, now: string) {
  const overdue = many(
    "SELECT * FROM work_tasks WHERE player_id = ? AND status = 'open' AND due_at < ?",
    playerId,
    now,
  );
  if (overdue.length === 0) return;
  for (const task of overdue) {
    applySalaryFine(playerId, 0.2, `Task missed - ${task.title}`, now);
    run("UPDATE work_tasks SET status = 'missed', completed_at = ? WHERE id = ?", now, task.id);
    const eventId = recordEvent(
      playerId,
      "work.task_missed",
      { taskId: task.id, title: task.title },
      "simulation",
    );
    notify(
      playerId,
      "calendar",
      `Deadline missed - ${task.title}`,
      "The task went past its due date. Your performance score moved down.",
      eventId,
      { sender: "Your manager", action: "/career", priority: "high" },
    );
  }
  // A missed task adds a zero to the month average, so the bar moves down.
  refreshMonthlyPerformance(playerId, undefined, now);
}

const APPROACH: Record<string, { label: string; attributes: AttributeKey[]; quality: number }> = {
  careful: { label: "Careful and complete", attributes: ["intelligence", "discipline"], quality: 8 },
  fast: { label: "Fast and pragmatic", attributes: ["discipline", "creativity"], quality: 3 },
  delegate: { label: "Brief the team", attributes: ["leadership", "communication"], quality: 5 },
  escalate: { label: "Escalate with options", attributes: ["negotiation", "professionalism"], quality: 6 },
};

export function completeWorkTask(playerId: string, taskId: unknown, rawApproach: unknown) {
  tickPlayerTime(playerId);
  assertFree(playerId);
  const approachKey = typeof rawApproach === "string" ? rawApproach : "";
  const approach = APPROACH[approachKey];
  if (!approach) throw new GameError("Choose how you will do the task.");
  if (typeof taskId !== "string" || taskId.length < 8) throw new GameError("Task not found.", 404);

  const task = one("SELECT * FROM work_tasks WHERE id = ? AND player_id = ?", taskId, playerId);
  if (!task) throw new GameError("Task not found.", 404);
  if (task.status !== "open") throw new GameError("This task is already closed.");

  const employment = one("SELECT * FROM employments WHERE id = ?", task.employment_id);
  if (!employment || (employment.status !== "probation" && employment.status !== "active")) {
    throw new GameError("You no longer hold this role.");
  }

  const workMode = String(task.work_mode ?? "online");
  const saveRowForHour = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const nowForHour = String(saveRowForHour.now);
  const nowHour = new Date(nowForHour).getUTCHours();
  if (workMode === "online" && nowHour >= 20) {
    throw new GameError("Online tasks are only available until 8:00 p.m.");
  }
  if (workMode === "office") {
    const characterLoc = one("SELECT location_id FROM characters WHERE player_id = ?", playerId)!;
    if (String(characterLoc.location_id) !== String(employment.company_location)) {
      throw new GameError("This task requires office access. Travel to your workplace.");
    }
    if (nowHour < 8) {
      throw new GameError("Office tasks start at 8:00 a.m.");
    }
  }

  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId)!;
  const attrs = attributesOf(character);
  const saveRow = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const nowText = String(saveRow.now);
  if (employment.leave_until && Date.parse(String(employment.leave_until)) > Date.parse(nowText)) {
    throw new GameError(`You are on sick leave until ${String(employment.leave_until).slice(0, 10)}.`);
  }
  const skillKey = skillKeyFor(String(task.department), String(task.title));
  const skillBefore = skillLevel(playerId, skillKey, nowText);
  const difficulty = Number(task.difficulty);
  // Real complexity: harder tasks do not allow the quick turnaround approach.
  const allowedApproaches =
    difficulty >= 3
      ? ["careful", "delegate", "escalate"]
      : difficulty === 2
        ? ["careful", "fast", "delegate", "escalate"]
        : ["careful", "fast", "delegate", "escalate"];
  if (!allowedApproaches.includes(approachKey)) {
    throw new GameError("That approach does not fit a task of this complexity.");
  }
  const late = Date.parse(String(task.due_at)) < Date.parse(nowText);
  const energyNow = Number(character.energy ?? 100);
  const foodNow = Number(character.food ?? 100);
  const workload = openTaskCount(playerId);
  // The route says who does what and who signs the task off.
  const stage = Number(task.stage ?? 0);
  const workflow = readWorkflow(task);
  const playerSteps = workflow.filter((step) => step.who === "you").length || 1;
  const finalPlayerStep = stage >= playerSteps - 1;
  const authority = String(task.authority ?? "self") as TaskAuthority;
  const approver = task.approver_id ? one("SELECT * FROM npcs WHERE id = ?", task.approver_id) : undefined;
  const approverTrust = approver
    ? Number(
        one("SELECT trust FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, approver.id)?.trust ??
          50,
      )
    : 50;
  const monthsInRole = Math.max(
    0,
    Math.floor((Date.parse(nowText) - Date.parse(String(employment.start_date))) / 2_629_800_000),
  );
  // More than skills decide the result. Tired, hungry, loaded or hurried work
  // scores lower, and the person who signs it off counts too.
  const experienceBonus = Math.min(10, monthsInRole);
  const stress =
    (energyNow < 35 ? 6 : 0) +
    (foodNow < 40 ? 5 : 0) +
    Math.max(0, workload - 3) * 2 +
    (late ? 3 : 0);
  const factors: { label: string; points: number }[] = [
    { label: `${SKILL_LABELS[skillKey] ?? skillKey} skill`, points: Math.round(skillBefore * 0.35) },
    { label: "Intelligence", points: Math.round(attrs.intelligence * 0.1) },
    { label: "Attention to detail", points: Math.round(attrs.discipline * 0.1) },
    { label: "Professional judgement", points: Math.round(attrs.professionalism * 0.08) },
    { label: "Communication", points: Math.round(attrs.communication * 0.06) },
    { label: "Leadership", points: Math.round(attrs.leadership * 0.04) },
    { label: `Experience (${monthsInRole} mo in role)`, points: experienceBonus },
    { label: `How you worked (${approach.label})`, points: Math.round(approach.quality * 2.2) },
    { label: "Trust from the approver", points: Math.round((approverTrust - 50) * 0.08) },
    { label: `Difficulty ${difficulty}`, points: -Math.round(difficulty * 0.6) },
    { label: "Energy, food and workload", points: -stress },
  ];
  const score = clamp(24 + factors.reduce((sum, factor) => sum + factor.points, 0) + Math.random() * 6, 10, 100);
  const success = score >= 45;
  const gain = finalPlayerStep ? (success ? (score >= 80 ? 4 : 3) : 1) : 1;
  const skillAfter = gainSkill(playerId, skillKey, gain, nowText);
  // Work also shapes the underlying attributes, a little at a time.
  applyWorkAttributeGain(playerId, skillKey, approachKey, success, score);
  const skillNote = `${SKILL_LABELS[skillKey] ?? skillKey} ${skillAfter} (+${gain})`;
  const breakdown = JSON.stringify(factors);
  const taskMinutes =
    approachKey === "careful"
      ? 20 + difficulty * 5
      : approachKey === "delegate"
        ? 15 + difficulty * 3
        : approachKey === "escalate"
          ? 10
          : 12;
  // The task closes at game time, after its work minutes, not at real time.
  const stamp = addMinutes(nowText, taskMinutes);

  const advanceTaskClock = () => {
    const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
    const taskStart = String(save.now);
    const taskNow = addMinutes(taskStart, taskMinutes);
    run("UPDATE saves SET now = ?, day = ? WHERE player_id = ?", taskNow, dayOf(taskNow), playerId);
    runDaysBetween(playerId, taskStart, taskNow);
    maybePostNews(playerId, taskNow);
    return taskNow;
  };

  // Another player step comes first. The task stays open.
  if (!finalPlayerStep) {
    const nextStage = stage + 1;
    run(
      "UPDATE work_tasks SET stage = ?, approach = ?, score = ?, score_breakdown = ? WHERE id = ?",
      nextStage,
      approachKey,
      Math.round(score),
      breakdown,
      task.id,
    );
    advanceTaskClock();
    return {
      status: "open" as const,
      score: Math.round(score),
      bonus: 0,
      skill: { key: skillKey, label: SKILL_LABELS[skillKey] ?? skillKey, level: skillAfter, gained: gain },
      message: `Step ${stage + 1} of ${playerSteps} done. Next: ${workflow[stage + 1]?.label ?? "another step"}.`,
      state: getState(playerId),
    };
  }

  run(
    "UPDATE characters SET xp = xp + ?, energy = ?, food = ? WHERE player_id = ?",
    success ? 12 : 4,
    energyNow,
    foodNow,
    playerId,
  );
  collapseFromExhaustion(playerId, stamp);

  // The work is done. Now the result lands, here or with someone else.
  const settle = (ok: boolean, decidedBy: string | null) => {
    let bonus = 0;
    if (ok && score >= 85) {
      bonus = 5000;
      const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
      if (account) {
        try {
          postTransaction({
            playerId,
            accountId: account.id as string,
            amount: bonus,
            type: "performance_bonus",
            description: `Spot bonus - ${task.title}`,
            reference: `bonus-${String(task.id).slice(0, 8)}`,
            timestamp: stamp,
            idempotencyKey: `bonus-${task.id}`,
          });
        } catch {
          bonus = 0;
        }
      }
    }
    run(
      "UPDATE employments SET promotion_points = promotion_points + ?, last_review_at = COALESCE(last_review_at, start_date) WHERE id = ?",
      ok ? (score >= 85 ? 3 : 2) : 0,
      employment.id,
    );
    if (!ok) applySalaryFine(playerId, 0.1, `Task not completed in time - ${task.title}`, stamp);
    if (ok && score >= 85) {
      run("UPDATE companies SET reputation = MIN(100, reputation + 1) WHERE id = ?", employment.company_id);
    }
    run(
      "UPDATE work_tasks SET status = ?, completed_at = ?, decision = ?, feedback = ? WHERE id = ?",
      ok ? "done" : "failed",
      stamp,
      ok ? "approved" : "failed",
      `${decidedBy ? `${decidedBy}: ` : ""}${ok ? "approved" : "needs another pass"}`,
      task.id,
    );
    refreshMonthlyPerformance(playerId, String(employment.id), stamp);
    const note = ok
      ? `${task.title} delivered. ${approach.label}. Score ${Math.round(score)}. ${skillNote}${bonus ? `. Spot bonus ₦${bonus.toLocaleString("en-NG")}` : ""}${decidedBy ? `. Signed off by ${decidedBy}` : ""}.`
      : `${task.title} fell short. Score ${Math.round(score)}. The work needs another pass. ${skillNote}.`;
    const eventId = recordEvent(
      playerId,
      ok ? "work.task_done" : "work.task_failed",
      { taskId: task.id, score: Math.round(score), approach: approachKey, late, decidedBy },
      "player_action",
    );
    notify(
      playerId,
      "calendar",
      ok ? `Task complete - ${task.title}` : `Task needs work - ${task.title}`,
      note,
      eventId,
    );
    return { note, bonus };
  };

  // The player signs off alone, or the team does the shared part.
  if (authority === "self" || !approver) {
    const { note, bonus } = settle(success, null);
    advanceTaskClock();
    return {
      status: success ? ("done" as const) : ("failed" as const),
      score: Math.round(score),
      bonus,
      skill: { key: skillKey, label: SKILL_LABELS[skillKey] ?? skillKey, level: skillAfter, gained: gain },
      message: note,
      state: getState(playerId),
    };
  }

  if (authority === "team") {
    const department = one(
      "SELECT headcount, salary FROM company_departments WHERE company_id = ? AND name = ?",
      employment.company_id,
      employment.department,
    );
    const teamQuality = clamp(40 + Math.min(25, Number(department?.headcount ?? 2) * 4));
    const ok = score * 0.7 + teamQuality * 0.3 >= 45;
    const { note, bonus } = settle(ok, "the team");
    advanceTaskClock();
    return {
      status: ok ? ("done" as const) : ("failed" as const),
      score: Math.round(score),
      bonus,
      skill: { key: skillKey, label: SKILL_LABELS[skillKey] ?? skillKey, level: skillAfter, gained: gain },
      message: `${note} Team quality ${teamQuality}.`,
      state: getState(playerId),
    };
  }

  // A senior person, a manager or the boss decides. The decision waits for them.
  const waitMinutes = authority === "boss" ? 90 : authority === "manager" ? 60 : 40;
  const decisionAt = addMinutes(nowText, waitMinutes);
  run(
    `UPDATE work_tasks SET status = 'submitted', stage = ?, approach = ?, score = ?, score_breakdown = ?,
       submitted_at = ?, decision_at = ?, decision = 'pending', feedback = ? WHERE id = ?`,
    workflow.length - 1,
    approachKey,
    Math.round(score),
    breakdown,
    nowText,
    decisionAt,
    `With ${workflow[workflow.length - 1]?.who ?? "your senior"} for a decision.`,
    task.id,
  );
  const who = String(approver.name ?? "your senior");
  const eventId = recordEvent(
    playerId,
    "work.task_submitted",
    { taskId: task.id, score: Math.round(score), approver: approver.id, decisionAt },
    "player_action",
  );
  notify(
    playerId,
    "calendar",
    `Submitted - ${task.title}`,
    `${who} has your work. The decision is due around ${decisionAt.slice(11, 16)}.`,
    eventId,
    { sender: who, action: "/career" },
  );
  advanceTaskClock();
  return {
    status: "submitted" as const,
    score: Math.round(score),
    bonus: 0,
    skill: { key: skillKey, label: SKILL_LABELS[skillKey] ?? skillKey, level: skillAfter, gained: gain },
    message: `${task.title} is with ${who}. Decision expected around ${decisionAt.slice(11, 16)}.`,
    state: getState(playerId),
  };
}

/**
 * Decisions that come back from a manager, senior or the boss. Runs with the
 * game clock, so a long time jump settles every due submission in order.
 */
/** A returned task must settle after this many rework rounds. */
const MAX_REWORK_ROUNDS = 2;

function resolveWorkSubmissions(playerId: string, now: string): void {
  const due = many(
    `SELECT * FROM work_tasks WHERE player_id = ? AND status = 'submitted'
     AND decision_at IS NOT NULL AND decision_at <= ?`,
    playerId,
    now,
  );
  for (const task of due) {
    const employment = one("SELECT * FROM employments WHERE id = ?", task.employment_id);
    if (!employment || (employment.status !== "probation" && employment.status !== "active")) {
      run("UPDATE work_tasks SET status = 'cancelled', feedback = 'The role ended before a decision.' WHERE id = ?", task.id);
      continue;
    }
    const score = Number(task.score ?? 50);
    const approver = task.approver_id ? one("SELECT * FROM npcs WHERE id = ?", task.approver_id) : undefined;
    const trust = Number(
      one("SELECT trust FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, task.approver_id)?.trust ??
        50,
    );
    const authority = String(task.authority ?? "senior");
    const strictness = authority === "boss" ? 10 : authority === "manager" ? 6 : 3;
    const reworkCount = Number(task.rework_count ?? 0);
    const finalAttempt = reworkCount >= MAX_REWORK_ROUNDS;
    const reworked = reworkCount > 0 ? -5 : 0;
    const approveChance = clamp(score + (trust - 50) * 0.15 - strictness + reworked, 0, 100);
    const roll = Math.random() * 100;
    const who = String(approver?.name ?? "Your senior");
    let outcome: "approved" | "rework" | "rejected";
    // After the last allowed rework the work must settle. No third return.
    if (finalAttempt) outcome = score >= 40 ? "approved" : "rejected";
    else if (roll < approveChance && score >= 40) outcome = "approved";
    else if (roll < approveChance + 25 || score >= 35) outcome = "rework";
    else outcome = "rejected";
    const decidedAt = String(task.decision_at ?? now);

    if (outcome === "approved") {
      run(
        "UPDATE employments SET promotion_points = promotion_points + ? WHERE id = ?",
        score >= 85 ? 3 : 2,
        employment.id,
      );
      let bonus = 0;
      if (score >= 85) {
        bonus = 5000;
        const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
        if (account) {
          try {
            postTransaction({
              playerId,
              accountId: account.id as string,
              amount: bonus,
              type: "performance_bonus",
              description: `Approved work bonus - ${task.title}`,
              reference: `bonus-${String(task.id).slice(0, 8)}`,
              timestamp: decidedAt,
              idempotencyKey: `bonus-${task.id}`,
            });
          } catch {
            bonus = 0;
          }
        }
        run("UPDATE companies SET reputation = MIN(100, reputation + 1) WHERE id = ?", employment.company_id);
      }
      run(
        "UPDATE work_tasks SET status = 'done', completed_at = ?, decision = 'approved', feedback = ? WHERE id = ?",
        decidedAt,
        `${who} approved the work.${bonus ? ` Spot bonus ₦${bonus.toLocaleString("en-NG")}.` : ""}`,
        task.id,
      );
      refreshMonthlyPerformance(playerId, String(employment.id), now);
      const eventId = recordEvent(
        playerId,
        "work.task_done",
        { taskId: task.id, score, approver: task.approver_id, outcome },
        "simulation",
      );
      notify(
        playerId,
        "calendar",
        `Approved - ${task.title}`,
        `${who} signed off your work. Score ${score}.${bonus ? ` Spot bonus ₦${bonus.toLocaleString("en-NG")}.` : ""}`,
        eventId,
        { sender: who, action: "/career", priority: "high" },
      );
    } else if (outcome === "rework") {
      const difficulty = Math.min(5, Number(task.difficulty) + 1);
      run(
        `UPDATE work_tasks SET status = 'open', stage = 0, decision = 'rework', rework_count = rework_count + 1,
           difficulty = ?, due_at = ?, completed_at = NULL, decision_at = NULL, feedback = ? WHERE id = ?`,
        difficulty,
        nextWeekdayIso(addDays(now, 1)),
        reworkCount + 1 >= MAX_REWORK_ROUNDS
          ? `${who} sent it back once more. This is the final attempt: the next decision is final.`
          : `${who} sent it back: fix it and submit again. This is attempt ${reworkCount + 2} of ${MAX_REWORK_ROUNDS + 1}.`,
        task.id,
      );
      const eventId = recordEvent(
        playerId,
        "work.task_rework",
        { taskId: task.id, score, approver: task.approver_id },
        "simulation",
      );
      notify(
        playerId,
        "calendar",
        `Rework needed - ${task.title}`,
        reworkCount + 1 >= MAX_REWORK_ROUNDS
          ? `${who} sent the work back once more. The next decision is final.`
          : `${who} sent the work back. Fix it and submit it again.`,
        eventId,
        { sender: who, action: "/career", priority: "high" },
      );
    } else {
      run(
        "UPDATE work_tasks SET status = 'rejected', completed_at = ?, decision = 'rejected', feedback = ? WHERE id = ?",
        decidedAt,
        `${who} rejected the work. It is on your record.`,
        task.id,
      );
      refreshMonthlyPerformance(playerId, String(employment.id), now);
      const warnings = Number(employment.warnings ?? 0) + 1;
      run("UPDATE employments SET warnings = ? WHERE id = ?", warnings, employment.id);
      applySalaryFine(playerId, 0.2, `Rejected work - ${task.title}`, decidedAt);
      run("UPDATE companies SET reputation = MAX(0, reputation - 1) WHERE id = ?", employment.company_id);
      const eventId = recordEvent(
        playerId,
        "work.task_rejected",
        { taskId: task.id, score, approver: task.approver_id, warnings },
        "simulation",
      );
      notify(
        playerId,
        "calendar",
        `Rejected - ${task.title}`,
        `${who} rejected the work. Warning ${warnings} of 3 on your record.${warnings >= 3 ? " A disciplinary note is now on file." : ""}`,
        eventId,
        { sender: who, action: "/career", priority: "high" },
      );
    }
  }
}



// Every seeded business has its own leadership ladder. The entry role on the
// ladder matches the role the business hires for.
const COMPANY_LADDERS: Record<string, string[]> = {
  "co-meridian": ["Trainee", "Junior Officer", "Officer", "Senior Officer", "Assistant Manager", "Manager", "Senior Manager", "General Manager", "Director", "Executive Director"],
  "co-halcyon": ["Graduate Trainee", "Finance Analyst", "Senior Analyst", "Finance Manager", "Senior Finance Manager", "Head of Finance", "Finance Director", "CFO"],
  "co-orbit": ["Product Analyst", "Senior Product Analyst", "Product Manager", "Senior Product Manager", "Head of Product", "Director of Technology", "CTO"],
  "co-vantage": ["Operations Assistant", "Operations Officer", "Operations Supervisor", "Operations Manager", "Head of Operations", "Operations Director", "COO"],
  "co-adunni": ["Retail Assistant", "Category Analyst", "Retail Category Manager", "Senior Category Manager", "Head of Commercial", "Commercial Director", "Chief Commercial Officer"],
  "co-bastion": ["Site Assistant", "Site Supervisor", "Project Coordinator", "Project Manager", "Senior Project Manager", "Head of Projects", "Construction Director", "COO"],
};

// Fallback for a player-owned business or any other employer.
function departmentLadder(department: unknown): string[] {
  const d = String(department || "").toLowerCase();
  if (/corporate banking/.test(d))
    return ["Trainee", "Junior Officer", "Officer", "Senior Officer", "Assistant Manager", "Manager", "Senior Manager", "General Manager", "Director", "Executive Director"];
  if (/finance|bank|credit|account|audit/.test(d))
    return ["Graduate Trainee", "Analyst", "Senior Analyst", "Finance Manager", "Head of Finance", "CFO"];
  if (/tech|product|data|software|it\b/.test(d))
    return ["Graduate Trainee", "Junior Developer", "Developer", "Senior Developer", "Lead Engineer", "Engineering Manager", "Head of Engineering", "CTO"];
  if (/operation|logistics|delivery|dispatch|warehouse/.test(d))
    return ["Trainee", "Operator", "Supervisor", "Operations Manager", "Head of Operations", "COO"];
  if (/commercial|retail|category|sales|market/.test(d))
    return ["Assistant", "Category Analyst", "Category Manager", "Head of Commercial", "Commercial Director"];
  return ["Intern / Trainee", "Junior Officer", "Officer", "Senior Officer", "Assistant Manager", "Manager", "Senior Manager", "General Manager", "Director", "Executive Director", "CEO"];
}

function promotionLadderFor(companyId: unknown, department: unknown): string[] {
  return COMPANY_LADDERS[String(companyId ?? "")] ?? departmentLadder(department);
}

/** Find the rung for a role. An exact match wins, then the longest contained title. */
function ladderIndexFor(ladder: string[], role: string): number {
  const r = String(role ?? "").trim().toLowerCase();
  if (!r) return -1;
  const exact = ladder.findIndex((rung) => rung.toLowerCase() === r);
  if (exact >= 0) return exact;
  let best = -1;
  let bestLen = 0;
  ladder.forEach((rung, i) => {
    const g = rung.toLowerCase();
    if (r.includes(g) && g.length > bestLen) {
      best = i;
      bestLen = g.length;
    }
  });
  if (best >= 0) return best;
  ladder.forEach((rung, i) => {
    const g = rung.toLowerCase();
    if (g.includes(r) && r.length > bestLen) {
      best = i;
      bestLen = r.length;
    }
  });
  return best;
}

function maybeRunReview(playerId: string, now: string) {
  const employment = activeEmployment(playerId);
  if (!employment) return;
  // Reviews are weekday work. A weekend due date waits for Monday.
  if (isWeekendIso(now)) return;
  const since = (employment.last_review_at as string | null) ?? (employment.start_date as string);
  if (Date.parse(now) - Date.parse(since) < 30 * 86400_000) return;

  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  if (!character) return;
  const performance = monthlyPerformanceFor(playerId, employment, now);
  run("UPDATE employments SET performance = ? WHERE id = ?", performance, employment.id);
  const support = (Number(character.discipline) + Number(character.professionalism)) / 2;
  const score = clamp(performance * 0.7 + support * 0.3);
  const company = one("SELECT name FROM companies WHERE id = ?", employment.company_id);
  const companyName = (company?.name as string) ?? "The company";

  let outcome: string;
  let note: string;
  const onProbation = employment.status === "probation";
  if (onProbation && score < 30) {
    outcome = "probation_failed";
    note = `Probation review scored ${score}. The role is not confirmed.`;
    run("UPDATE employments SET status = 'terminated', last_review_at = ? WHERE id = ?", now, employment.id);
    run("UPDATE saves SET objective = ? WHERE player_id = ?", "Find a new role and rebuild your record.", playerId);
  } else if (onProbation && score < 40) {
    outcome = "probation_warning";
    note = `Probation review scored ${score}. Probation continues. Clear your open tasks before the next review.`;
    run("UPDATE employments SET last_review_at = ? WHERE id = ?", now, employment.id);
  } else if (score >= 65) {
    const PROMOTION_LADDER = promotionLadderFor(employment.company_id, employment.department);
    const currentIdx = ladderIndexFor(PROMOTION_LADDER, String(employment.role));
    const nextRole = currentIdx >= 0 && currentIdx < PROMOTION_LADDER.length - 1 ? PROMOTION_LADDER[currentIdx + 1] : null;
    const promoted = Boolean(nextRole) && score >= 75 && performance >= 60;
    const newRole = promoted ? (nextRole as string) : String(employment.role);
    const raiseFactor = promoted ? 1.15 : 1.08;
    const raised = Math.round((Number(employment.salary) * raiseFactor) / 1000) * 1000;
    outcome = promoted ? "promotion" : "exceeds";
    note = promoted
      ? `Review score ${score}. Promoted to ${newRole}. Salary moved from ₦${Number(employment.salary).toLocaleString("en-NG")} to ₦${raised.toLocaleString("en-NG")}.`
      : `Review score ${score}. Salary moved from ₦${Number(employment.salary).toLocaleString("en-NG")} to ₦${raised.toLocaleString("en-NG")}.`;
    run(
      "UPDATE employments SET role = ?, salary = ?, status = 'active', last_review_at = ? WHERE id = ?",
      newRole,
      raised,
      now,
      employment.id,
    );
    if (promoted) {
      notify(playerId, "mail", `Promotion - ${newRole}`, note, null);
    }
  } else if (score >= 40) {
    outcome = "meets";
    note = `Review score ${score}. The role continues on the same terms.`;
    run("UPDATE employments SET status = 'active', last_review_at = ? WHERE id = ?", now, employment.id);
  } else {
    outcome = "warning";
    note = `Review score ${score}. Performance is below the line. One more weak period risks the role.`;
    run("UPDATE employments SET status = 'active', last_review_at = ? WHERE id = ?", now, employment.id);
  }

  run(
    `INSERT INTO performance_reviews (id, player_id, employment_id, score, outcome, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    playerId,
    employment.id,
    score,
    outcome,
    note,
    now,
  );
  const eventId = recordEvent(
    playerId,
    "work.review",
    { employmentId: employment.id, score, outcome },
    "simulation",
  );
  notify(playerId, "mail", `${companyName} - performance review`, note, eventId);
}

// ---------------------------------------------------------------------------
// Company operations (owner only)
// ---------------------------------------------------------------------------

function ownedCompany(playerId: string): Row {
  const company = playerOwnedCompany(playerId);
  if (!company) throw new GameError("You do not own a company.", 403);
  const account = one("SELECT * FROM ledger_accounts WHERE player_id = ? AND kind = 'company' LIMIT 1", playerId);
  if (!account) throw new GameError("The company has no operating account.", 500);
  return { ...company, accountId: account.id as string };
}

function syncCompanyCash(playerId: string, companyId: string, accountId: string) {
  run("UPDATE companies SET cash = ? WHERE id = ?", ledgerBalance(playerId, accountId), companyId);
}

/**
 * Register a business. The player pays simulated registration and licence fees
 * plus the opening capital. This creates the company and its own account so the
 * player can fund it from the wallet, and pays its staff from that account.
 */
export function registerBusiness(
  playerId: string,
  input: { categoryId?: unknown; name?: unknown; structure?: unknown; capital?: unknown; locationId?: unknown; operatingLocationId?: unknown; ownership?: unknown },
) {
  tickPlayerTime(playerId);
  const result = startBusiness(playerId, input);
  return { message: result.message, state: getState(playerId) };
}

export function hireCompanyStaff(playerId: string, departmentName: unknown) {
  if (typeof departmentName !== "string") throw new GameError("Choose a department.");
  const company = ownedCompany(playerId);
  ensureSecretaryDepartment(String(company.id));
  const dept = one(
    "SELECT * FROM company_departments WHERE company_id = ? AND name = ?",
    company.id,
    departmentName,
  );
  if (!dept) throw new GameError("Department not found.", 404);

  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  // A tight job market makes recruitment dearer, and the reverse.
  const fee = Math.round(40000 / storyEffect(now).jobs);
  if (ledgerBalance(playerId, company.accountId as string) < fee) {
    throw new GameError("The company account cannot cover the hiring fee.");
  }
  postTransaction({
    playerId,
    accountId: company.accountId as string,
    amount: -fee,
    type: "hiring_fee",
    description: `Hiring fee - ${dept.name}`,
    reference: `hire-${randomUUID().slice(0, 8)}`,
    timestamp: now,
  });
  run("UPDATE company_departments SET headcount = headcount + 1 WHERE id = ?", dept.id);
  run("UPDATE companies SET employees = employees + 1 WHERE id = ?", company.id);
  syncCompanyCash(playerId, company.id as string, company.accountId as string);

  const eventId = recordEvent(
    playerId,
    "company.hire",
    { companyId: company.id, department: dept.name, monthlySalary: dept.salary, fee },
    "player_action",
  );
  notify(
    playerId,
    "business",
    `New hire - ${dept.name}`,
    `One person joined ${dept.name}. Salary ₦${Number(dept.salary).toLocaleString("en-NG")} per month, paid from the company account. Hiring fee ₦${fee.toLocaleString("en-NG")}.`,
    eventId,
  );
  return { message: `Hired one person in ${dept.name}.`, state: getState(playerId) };
}

function resolveCompanyProjects(playerId: string, now: string) {
  const company = playerOwnedCompany(playerId);
  if (!company) return;
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'company' LIMIT 1", playerId);
  if (!account) return;
  const due = many(
    "SELECT * FROM company_projects WHERE company_id = ? AND status = 'active' AND ends_at <= ?",
    company.id,
    now,
  );
  for (const project of due) {
    const staff = one(
      "SELECT COALESCE(SUM(headcount), 0) AS heads FROM company_departments WHERE company_id = ?",
      company.id,
    );
    const heads = Number(staff?.heads ?? 0);
    const chance = Math.max(0.4, Math.min(0.95, 0.5 + Number(company.reputation) / 400 + heads * 0.03));
    const success = Math.random() < chance;
    const payout = Number(project.payout);
    const result = success
      ? `Delivered. ₦${payout.toLocaleString("en-NG")} received.`
      : "The client rejected the delivery. The cost is lost.";
    if (success) {
      postTransaction({
        playerId,
        accountId: account.id as string,
        amount: payout,
        type: "project_revenue",
        description: `Contract revenue - ${project.name}`,
        reference: `proj-rev-${String(project.id).slice(0, 8)}`,
        timestamp: now,
        idempotencyKey: `project-${project.id}`,
      });
      run(
        "UPDATE companies SET reputation = ?, valuation = valuation + ? WHERE id = ?",
        clamp(Number(company.reputation) + 2),
        Math.round(payout * 0.4),
        company.id,
      );
    } else {
      run(
        "UPDATE companies SET reputation = ? WHERE id = ?",
        clamp(Number(company.reputation) - 3),
        company.id,
      );
    }
    run(
      "UPDATE company_projects SET status = ?, completed_at = ?, result = ? WHERE id = ?",
      success ? "completed" : "failed",
      now,
      result,
      project.id,
    );
    syncCompanyCash(playerId, company.id as string, account.id as string);
    const eventId = recordEvent(
      playerId,
      success ? "company.project_completed" : "company.project_failed",
      { projectId: project.id, payout: success ? payout : 0 },
      "simulation",
    );
    notify(playerId, "business", `${project.name} - ${success ? "delivered" : "failed"}`, result, eventId);
  }
}

function payCompanyPayroll(playerId: string, now: string) {
  const company = playerOwnedCompany(playerId);
  if (!company) return;
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'company' LIMIT 1", playerId);
  if (!account) return;
  const totals = one(
    "SELECT COALESCE(SUM(headcount * salary), 0) AS total FROM company_departments WHERE company_id = ?",
    company.id,
  );
  const total = Number(totals?.total ?? 0);
  if (total <= 0) return;
  try {
    postTransaction({
      playerId,
      accountId: account.id as string,
      amount: -total,
      type: "payroll",
      description: `Payroll - ${company.name}`,
      reference: `payroll-${now.slice(0, 7)}`,
      timestamp: now,
      idempotencyKey: `payroll-${company.id}-${now.slice(0, 7)}`,
    });
    syncCompanyCash(playerId, company.id as string, account.id as string);
    notify(playerId, "business", "Payroll paid", `₦${total.toLocaleString("en-NG")} left the company account for staff salaries.`, null);
  } catch {
    run("UPDATE companies SET reputation = ? WHERE id = ?", clamp(Number(company.reputation) - 5), company.id);
    notify(playerId, "business", "Payroll failed", "The company account could not cover staff salaries. Reputation fell.", null);
  }
}

// ---------------------------------------------------------------------------
// Time engine
// ---------------------------------------------------------------------------

const WORLD_EVENTS = [
  { title: "Lekota inflation holds at 14.2%", source: "NewsWire", body: "Lenders keep consumer credit tight. Retail volumes are flat." },
  { title: "Orbit Technologies opens a second engineering floor", source: "Orbit Technologies", body: "Hiring continues in product and platform teams." },
  { title: "Halcyon Energy refinances ₦40bn of debt", source: "NewsWire", body: "The group pushes maturities out by three years." },
  { title: "Vantage Logistics wins a port haulage contract", source: "Vantage Logistics", body: "Dispatch volumes rise. Operations hiring follows." },
  { title: "City registry slows company filings", source: "NewsWire", body: "Civic Square cites system maintenance. Expect two-week delays." },
  { title: "Adunni Retail renegotiates supplier terms", source: "Market Row", body: "Small suppliers report 60-day payment terms." },
  { title: "Summit Centre hosts the Lekota Capital Forum", source: "Summit Centre", body: "Investors are looking for services and logistics deals." },
  { title: "Bastion Construction faces a labour dispute", source: "NewsWire", body: "Two sites slow down. Contract penalties are possible." },
  { title: "Lekota inflation ticks up to 14.4%", source: "NewsWire", body: "Lenders keep consumer credit tight. Retail volumes are flat." },
  { title: "Lekota inflation eases to 13.9%", source: "NewsWire", body: "A small break for borrowers. Prices are still high." },
  { title: "Rainstorm floods two market roads", source: "NewsWire", body: "Traffic slows. Some shops close early." },
  { title: "Heatwave warning for Lekota", source: "NewsWire", body: "Stay hydrated. Outdoor work slows in the afternoon." },
  { title: "Cooler weather expected this week", source: "NewsWire", body: "A break from the heat. Foot traffic improves." },
  { title: "Road works on the ring road", source: "NewsWire", body: "Expect delays. Plan extra travel time." },
  { title: "Power outage in Industrial district", source: "NewsWire", body: "Factories pause. Generators run." },
  { title: "New bus route to Waterfront", source: "NewsWire", body: "Commutes get easier for evening events." },
  { title: "Market prices rise for staple foods", source: "NewsWire", body: "Household budgets feel the squeeze." },
  { title: "Fuel price adjusted upward", source: "NewsWire", body: "Transport costs rise across the city." },
  { title: "Fuel price drops slightly", source: "NewsWire", body: "A small relief for commuters and hauliers." },
  { title: "City registry reopens fully", source: "NewsWire", body: "Company filings move faster again." },
  { title: "Bank rates hold steady", source: "NewsWire", body: "Borrowers see no change this month." },
  { title: "School term begins", source: "NewsWire", body: "Traffic is heavier in the mornings." },
  { title: "Public holiday announced", source: "NewsWire", body: "Offices close. Shops keep reduced hours." },
];

function nextMonthSameDay(iso: string, targetDay: number): string {
  const d = new Date(iso);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth() + 1;
  if (m > 11) {
    m = 0;
    y += 1;
  }
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const day = Math.min(targetDay, lastDay);
  return new Date(Date.UTC(y, m, day, 9, 0, 0)).toISOString();
}

function calendarEventExists(playerId: string, title: string, startTime: string): boolean {
  const row = one(
    "SELECT id FROM calendar_events WHERE player_id = ? AND title = ? AND start_time = ?",
    playerId,
    title,
    startTime,
  );
  return Boolean(row);
}

function maybePostNews(playerId: string, now: string) {
  const last = one("SELECT created_at FROM posts WHERE player_id = ? ORDER BY created_at DESC LIMIT 1", playerId);
  if (last && Date.parse(now) - Date.parse(String(last.created_at)) < 3600000) return;
  // Post this year's storyline beat once, then keep the hourly news flowing.
  const beat = storyBeat(now);
  const beatPosted = one("SELECT id FROM posts WHERE player_id = ? AND body LIKE ? || '%'", playerId, beat.body);
  const pick = beatPosted
    ? WORLD_EVENTS[Math.floor(Math.random() * WORLD_EVENTS.length)]
    : { title: beat.headline, source: beat.source, body: `${beat.body} ${storyEffectLine(now)}` };
  const eventId = recordEvent(playerId, "world.news", pick, "world_simulation");
  addPost(playerId, pick.source, "News account", pick.body, eventId, now);
  if (!beatPosted || Math.random() < 0.35) notify(playerId, "newswire", pick.title, pick.body, eventId);
}

function processDay(playerId: string, now: string, i: number) {
  // The city ages, has children and buries its old, with or without the player.
  advanceLifeCycle(now);
  // Gym billing, rent changes and the family storyline move with it.
  advanceFitness(playerId, now);
  advanceHousing(playerId, now);
  advanceFamily(playerId, now);
  tickRomance(playerId, now);
  // Terminal illness countdown from unsafe intimacy.
  const termRow = one("SELECT terminal_illness_until, game_over_at FROM characters WHERE player_id = ?", playerId);
  if (termRow?.terminal_illness_until && !termRow.game_over_at && Date.parse(now) >= Date.parse(String(termRow.terminal_illness_until))) {
    run("UPDATE characters SET game_over_at = ? WHERE player_id = ?", now, playerId);
    notify(playerId, "hospital", "Game over", "The illness ran its course. The game ends here.", null, { priority: "high" });
  }
  advanceAdoption(playerId, now);
  settleMedicalBills(playerId, now);
  // Loan reviews and due reminders land while the player is away too.
  settlePendingLoans(playerId, now);
  serviceLoans(playerId, now);
  const date = new Date(now);
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  if (!character) return;
  const dayOfMonth = date.getUTCDate();
  const month = date.getUTCMonth();
  const personalAccount = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  const employment = activeEmployment(playerId);

  // Debt, skills and monthly bills move with the clock.
  maybeJailForDebt(playerId, now);
  releaseIfServed(playerId, now);
  decaySkills(playerId, now);
  applyPendingTrainings(playerId, now);
  advanceHustleTrainings(playerId, now);
  if (dayOfMonth === 1) seedMonthlyBills(playerId, now);
  markLateBills(playerId, now);

  if (employment && personalAccount) {
    // Pay every payday that has passed, including any day the wall clock skipped.
    settleSalary(playerId, now);
  }

  seedMonthlyBills(playerId, now);

  // Work tasks appear on weekdays only, and late tasks cost performance.
  maybeCreateWorkTask(playerId, now);
  maybeRunReview(playerId, now);

  // Simulate NPC commerce demand for open businesses.
  const bizRows = many("SELECT id, opening_hours, rest_day, holiday_open, condition, inventory FROM businesses WHERE status = 'active'");
  for (const b of bizRows) {
    if (!businessOpen(b, now)) continue;
    const inv = JSON.parse((b.inventory as string) || "[]");
    let changed = false;
    let addedRevenue = 0;
    for (const item of inv) {
      if (item.quantity <= item.minThreshold) continue;
      if (Math.random() < 0.35) {
        const sell = 1 + Math.floor(Math.random() * 3);
        const amt = Math.min(sell, item.quantity - item.minThreshold);
        if (amt > 0) {
          item.quantity -= amt;
          addedRevenue += amt * item.price;
          changed = true;
        }
      }
    }
    if (changed) {
      run("UPDATE businesses SET inventory = ?, revenue = revenue + ? WHERE id = ?", JSON.stringify(inv), addedRevenue, b.id);
    }
  }

  if (dayOfMonth === 25) payCompanyPayroll(playerId, now);

  // A house the player owns removes the monthly rent.
  if (personalAccount && dayOfMonth === 1 && !ownsPropertyKind(playerId, "house")) {
    const homeNb = (character.home_neighbourhood as string) || "new-market-gardens";
    const rentInfo = rentForNeighbourhood(homeNb);
    // The storyline changes what a home costs.
    const rent = Math.round(rentInfo.amount * storyEffect(now).cost);
    try {
      postTransaction({
        playerId,
        accountId: personalAccount.id as string,
        amount: -rent,
        type: "rent",
        description: `Monthly rent - ${rentInfo.name}`,
        reference: `rent-${now.slice(0, 7)}`,
        timestamp: now,
        idempotencyKey: `rent-${playerId}-${now.slice(0, 7)}`,
      });
      notify(playerId, "bank", "Rent paid", `₦${rent.toLocaleString()} debited for ${rentInfo.name}.`, null, {
        sender: rentInfo.name,
        action: "/phone/bills",
      });
      // The Bills app shows the rent as paid by standing order.
      run(
        `INSERT OR IGNORE INTO player_bills (id, player_id, kind, title, provider, amount, period, due_at, status, paid_at, note)
         VALUES (?, ?, 'rent', 'Rent', ?, ?, ?, ?, 'paid', ?, 'Paid automatically by standing order.')`,
        randomUUID(),
        playerId,
        rentInfo.name,
        rent,
        currentPeriod(now),
        `${currentPeriod(now)}-01T00:00:00.000Z`,
        now,
      );
    } catch {
      // The standing order bounced. Put the rent in the Bills app so it can be paid there.
      run(
        `INSERT OR IGNORE INTO player_bills (id, player_id, kind, title, provider, amount, period, due_at, status, note)
         VALUES (?, ?, 'rent', 'Rent', ?, ?, ?, ?, 'late', 'The standing order failed. Pay it here.')`,
        randomUUID(),
        playerId,
        rentInfo.name,
        rent,
        currentPeriod(now),
        now,
      );
      notify(
        playerId,
        "bills",
        "Rent failed",
        `Your wallet could not cover the ₦${rent.toLocaleString()} rent for ${rentInfo.name}. Pay it in the Bills app.`,
        null,
        { sender: rentInfo.name, action: "/phone/bills", priority: "high" },
      );
    }
    const nextRentDate = nextMonthSameDay(now, 1);
    if (!calendarEventExists(playerId, `Rent due - ${rentInfo.name}`, nextRentDate)) {
      run(
        `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status)
         VALUES (?, ?, 'payment', ?, ?, ?, ?, NULL, 'scheduled')`,
        randomUUID(),
        playerId,
        `Rent due - ${rentInfo.name}`,
        `Monthly rent of ₦${rent.toLocaleString()} for ${rentInfo.name}.`,
        nextRentDate,
        nextRentDate,
      );
    }
  }

  // Property income and upkeep settle once a month.
  if (personalAccount && dayOfMonth === 5) {
    runBoughtBusinessCycle(playerId, personalAccount.id as string, now);
    const assets = many("SELECT * FROM player_assets WHERE player_id = ? AND status = 'owned'", playerId);
    if (assets.length > 0) {
      const income = assets.reduce((sum, a) => sum + Number(a.monthly_income), 0);
      const upkeep = assets.reduce((sum, a) => sum + Number(a.monthly_upkeep), 0);
      const net = Math.round(income - upkeep);
      if (net !== 0) {
        try {
          postTransaction({
            playerId,
            accountId: personalAccount.id as string,
            amount: net,
            type: net > 0 ? "property_income" : "property_cost",
            description: net > 0 ? "Property income after upkeep" : "Property upkeep",
            reference: `property-${now.slice(0, 7)}`,
            timestamp: now,
            idempotencyKey: `property-${playerId}-${now.slice(0, 7)}`,
          });
        } catch {
          // A failed upkeep charge must not stop the rest of the day.
        }
      }
      notify(
        playerId,
        "mail",
        "Property month",
        net >= 0
          ? `Your properties earned ₦${Math.round(income).toLocaleString("en-NG")} and cost ₦${Math.round(upkeep).toLocaleString("en-NG")} in upkeep. Net ₦${net.toLocaleString("en-NG")}.`
          : `Your properties earned ₦${Math.round(income).toLocaleString("en-NG")} but upkeep was ₦${Math.round(upkeep).toLocaleString("en-NG")}. Net loss ₦${Math.abs(net).toLocaleString("en-NG")}.`,
        null,
      );
    }
  }

  // Recurring corporate deadlines: quarterly AGM, annual tax filing.
  if (dayOfMonth === 1 && (month === 0 || month === 3 || month === 6 || month === 9)) {
    const quarter = Math.floor(month / 3) + 1;
    const agmDate = addDays(now, 14);
    const agmTitle = `AGM - Q${quarter}`;
    if (!calendarEventExists(playerId, agmTitle, agmDate)) {
      run(
        `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status)
         VALUES (?, ?, 'meeting', ?, ?, ?, ?, 'summit-centre', 'scheduled')`,
        randomUUID(),
        playerId,
        agmTitle,
        "Annual general meeting. Review performance, budgets and board questions.",
        agmDate,
        agmDate,
      );
      notify(playerId, "calendar", `AGM scheduled - Q${quarter}`, "The annual general meeting is in two weeks.", null);
    }
  }
  if (dayOfMonth === 1 && month === 2) {
    const taxDate = addDays(now, 30);
    if (!calendarEventExists(playerId, "Tax filing deadline", taxDate)) {
      run(
        `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status)
         VALUES (?, ?, 'deadline', ?, ?, ?, ?, NULL, 'scheduled')`,
        randomUUID(),
        playerId,
        "Tax filing deadline",
        "File the annual tax return. Late filing draws penalties.",
        taxDate,
        taxDate,
      );
      notify(playerId, "mail", "Tax deadline set", "Your annual tax filing is due in 30 days.", null);
    }
  }

  // Keep overdue items current as the clock moves.
  run(
    `UPDATE calendar_events SET status = 'overdue'
     WHERE player_id = ? AND status = 'scheduled' AND deadline IS NOT NULL AND deadline < ?`,
    playerId,
    now,
  );
  run(
    `UPDATE applications SET status = 'expired', updated_at = ?
     WHERE player_id = ? AND status = 'offered' AND offer_expires_at IS NOT NULL AND offer_expires_at < ?`,
    now,
    playerId,
    now,
  );

  maybePostNews(playerId, now);

  // Part 2 (relationships): trust and respect drift toward baseline when there
  // has been no contact for a week, so relationships need upkeep.
  const relationships = many("SELECT * FROM relationships WHERE player_id = ?", playerId);
  for (const rel of relationships) {
    const updatedMs = Date.parse(String(rel.updated_at ?? now));
    const daysSince = Number.isFinite(updatedMs) ? (Date.parse(now) - updatedMs) / 86400_000 : 0;
    const weeks = Math.floor(daysSince / 7);
    if (weeks < 1) continue;
    const step = Math.min(weeks, 3);
    const trust = Number(rel.trust);
    const respect = Number(rel.respect);
    const newTrust = trust > 50 ? Math.max(50, trust - step) : trust < 50 ? Math.min(50, trust + step) : trust;
    const newRespect = respect > 50 ? Math.max(50, respect - step) : respect < 50 ? Math.min(50, respect + step) : respect;
    run(
      "UPDATE relationships SET trust = ?, respect = ?, updated_at = ?, stage = ? WHERE player_id = ? AND npc_id = ?",
      newTrust,
      newRespect,
      now,
      computeRelationshipStage(newTrust, Number(rel.affection), Number(rel.loyalty), Number(rel.fear), rel.kind as string),
      playerId,
      rel.npc_id,
    );
  }

  // Keep memory stores bounded: retain the 12 most important memories per NPC.
  const memoryNpcs = many("SELECT DISTINCT npc_id FROM memories WHERE player_id = ?", playerId);
  for (const row of memoryNpcs) {
    const all = many(
      "SELECT id FROM memories WHERE player_id = ? AND npc_id = ? ORDER BY importance DESC, created_at DESC",
      playerId,
      row.npc_id,
    );
    for (const stale of all.slice(12)) {
      run("DELETE FROM memories WHERE id = ?", stale.id);
    }
  }

  // An occasional check-in from someone the player is close to. No scripted reply.
  if (Math.random() < 0.15) {
    const warm = relationships.filter((r) => Number(r.trust) >= 60);
    if (warm.length > 0) {
      const pick = warm[Math.floor(Math.random() * warm.length)];
      const npc = one("SELECT name FROM npcs WHERE id = ?", pick.npc_id);
      if (npc) {
        notify(playerId, "messages", String(npc.name), `${npc.name} sent you a short note.`, null);
      }
    }
  }
}

/** Run each calendar day the clock enters between two timestamps, in order. */
function runDaysBetween(playerId: string, fromIso: string, toIso: string): number {
  const fromMs = Date.parse(fromIso);
  const toMs = Date.parse(toIso);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) return 0;
  const msPerDay = 86400000;
  const fromDay = Math.floor(fromMs / msPerDay);
  const toDay = Math.floor(toMs / msPerDay);
  if (toDay <= fromDay) return 0;
  let days = 0;
  for (let d = fromDay + 1; d <= toDay; d += 1) {
    const atMs = Math.min((d + 1) * msPerDay - 1, toMs);
    processDay(playerId, new Date(atMs).toISOString(), days);
    days += 1;
  }
  if (days > 0) {
    markMissedTasks(playerId, toIso);
    resolveCompanyProjects(playerId, toIso);
  }
  return days;
}

export function advanceTime(playerId: string, days: unknown): { now: string; days: number } {
  tickPlayerTime(playerId);
  const requested = Number(days ?? 1);
  if (!Number.isInteger(requested) || requested < 1 || requested > 30) {
    throw new GameError("Advance between 1 and 30 days.");
  }
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);

  let now = save.now as string;
  for (let i = 0; i < requested; i++) {
    const before = Date.parse(now);
    now = addDays(now, 1);
    processDay(playerId, now, i);
    // A skipped day still costs energy and food.
    drainEnergy(playerId, before, Date.parse(now));
  }

  markMissedTasks(playerId, now);
  resolveCompanyProjects(playerId, now);

  run("UPDATE saves SET now = ?, day = ? WHERE player_id = ?", now, dayOf(now), playerId);
  refreshMonthlyPerformance(playerId, undefined, now);
  pruneInPersonMessages(playerId, now);
  run(
    `UPDATE calendar_events SET status = 'overdue'
     WHERE player_id = ? AND status = 'scheduled' AND deadline IS NOT NULL AND deadline < ?`,
    playerId,
    now,
  );
  run(
    `UPDATE applications SET status = 'expired', updated_at = ?
     WHERE player_id = ? AND status = 'offered' AND offer_expires_at IS NOT NULL AND offer_expires_at < ?`,
    now,
    playerId,
    now,
  );
  // A contact may start a chat at the new time, not the time before the jump.
  scheduleNpcInitiatedMessages(playerId, now);
  return { now, days: requested };
}

function clockTextOf(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** What to tell the player when a place is shut at this hour. */
function closedNoticeFor(locationId: string, name: string, iso: string): string | null {
  if (locationOpen(locationId, new Date(iso))) return null;
  const isHolidayAt = (dayIso: string) => PUBLIC_HOLIDAYS.has(dayIso.slice(0, 10));
  const hours = locationHoursAt(locationId, iso, isHolidayAt(iso));
  const mins = new Date(iso).getUTCHours() * 60 + new Date(iso).getUTCMinutes();
  if (hours && mins < hours.open) return `${name} is not open yet. It opens at ${clockTextOf(hours.open)}.`;
  for (let d = 1; d <= 7; d += 1) {
    const nextIso = addDays(iso, d);
    const next = locationHoursAt(locationId, nextIso, isHolidayAt(nextIso));
    if (next) return `${name} is closed now. It opens ${d === 1 ? "tomorrow" : `in ${d} days`} at ${clockTextOf(next.open)}.`;
  }
  return `${name} is closed now.`;
}

export function visitLocation(playerId: string, locationId: unknown) {
  tickPlayerTime(playerId);
  assertFree(playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  const location = LOCATIONS.find((l) => l.id === locationId);
  if (!location) throw new GameError("Unknown location.");
  const character = one("SELECT location_id, energy, hunger, food FROM characters WHERE player_id = ?", playerId)!;
  const fromId = character.location_id;
  // Leaving the place ends any in-progress face-to-face action there.
  const inProgressHere = many(
    "SELECT * FROM npc_actions WHERE player_id = ? AND status = 'in_progress' AND channel = 'face_to_face'",
    playerId,
  );
  for (const r of inProgressHere) {
    const channel: "phone" | "face_to_face" = "face_to_face";
    const label = String(r.label ?? "");
    declineNpcAction(playerId, r, {
      now: String(save.now),
      reason: "The player left before finishing.",
      log: "Left before finishing",
      resultReason: "left",
      detail: "The player left before finishing.",
      channel,
    });
  }
  void flushPendingActionReplies(playerId).catch(() => {});
  const employment = activeEmployment(playerId);
  const company = employment ? one("SELECT headquarters FROM companies WHERE id = ?", employment.company_id) : null;
  const workLocation = (company?.headquarters as string) ?? null;
  const hour = new Date(save.now as string).getUTCHours();
  // Leaving the workplace during work hours costs a fine.
  if (employment && workLocation && fromId === workLocation && hour >= 8 && hour < 17 && location.id !== workLocation) {
    applySalaryFine(playerId, 0.5, "Left work during work hours", save.now as string);
  }
  // Arriving late to work costs a fine per hour late.
  if (employment && workLocation && location.id === workLocation && hour > 8) {
    const lateHours = Math.min(9, hour - 8);
    if (lateHours > 0) applySalaryFine(playerId, 0.05 * lateHours, `Late to work by ${lateHours} hour${lateHours === 1 ? "" : "s"}`, save.now as string);
  }
  // A car halves the fare. The garage keeps the rest of the cost.
  const fare = ownsPropertyKind(playerId, "car")
    ? Math.round(transportFare(fromId, location.id, save.now as string) / 2)
    : transportFare(fromId, location.id, save.now as string);
  const personalAccount = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (fare > 0 && personalAccount) {
    if (ledgerBalance(playerId, personalAccount.id as string) < fare) {
      throw new GameError("You cannot afford the transport fare.");
    }
    postTransaction({
      playerId,
      accountId: personalAccount.id as string,
      amount: -fare,
      type: "transport",
      description: `Transport to ${location.name}`,
      reference: `transport-${randomUUID().slice(0, 8)}`,
      timestamp: save.now as string,
    });
  }
  // A move inside one community is a VISIT of 2 to 11 minutes. A trip between
  // communities or districts uses the district travel time.
  const travel = visitMinutes(String(fromId), location.id);
  const visitStart = String(save.now);
  const now = addMinutes(visitStart, travel + 30);
  run("UPDATE saves SET now = ?, day = ? WHERE player_id = ?", now, dayOf(now), playerId);
  runDaysBetween(playerId, visitStart, now);
  const rainExtra = weatherFor(String(save.now)).current.rain >= 70 ? 3 : 0;
  run(
    "UPDATE characters SET location_id = ?, energy = ?, food = ? WHERE player_id = ?",
    location.id,
    Number(character.energy ?? 100),
    Number(character.food ?? 100),
    playerId,
  );

  const tone: Record<string, string> = {
    "crown-district": "You spend two hours in the lobby. Two meetings run late, one recruiter takes your name.",
    "market-row": "You walk the rows. Prices are up, foot traffic is thin, and two shop owners complain about supplier terms.",
    "vault-quarter": "The queue at the counter is long. You hear a credit officer refuse a small business loan.",
    "foundry-belt": "Forklifts, diesel fumes and a shift supervisor who says capacity is at 70%.",
    "ogene-villa": "You walk around Ogene Villa and the estate shops.",
    "civic-square": "Forty minutes of queue, then a clerk tells you the registry system is slow today.",
    "summit-centre": "A panel on capital in African cities. Half the room is looking for deal flow.",
    "airport-hub": "Departures board flickers. Regional travel is possible but expensive.",
  };
  const collapseMessage = collapseFromExhaustion(playerId, now);
  const sameCommunity = communityOf(String(fromId)) && communityOf(String(fromId)) === communityOf(location.id);
  const atOwnHome = homeLocationFor(playerId) === location.id;
  const homeSummary = atOwnHome
    ? `You go home to ${location.name}, cook, and sleep properly for the first time this week.`
    : null;
  const closedNote = closedNoticeFor(location.id, location.name, now);
  const summary =
    closedNote ? `${closedNote} You can wait here until it opens.` :
    collapseMessage ??
    homeSummary ??
    tone[location.id] ??
    (sameCommunity
      ? `You visit ${location.name}. The walk took ${travel} minutes.`
      : `You travel to ${location.name} and look around.`);
  // Late-night travel raises the robbery risk. The loss is a share of the wallet.
  const robbery = attemptRobbery(playerId, now, { travel: true });
  const robbedNote = robbery
    ? ` On the way, robbers took ₦${robbery.amount.toLocaleString("en-NG")} from your wallet.${robbery.beatUp ? " You were beaten and wake in hospital." : ""}`
    : "";
  const finalSummary = `${summary}${robbedNote}`;
  const eventId = recordEvent(playerId, "location.visited", { locationId: location.id, summary: finalSummary }, "player_action");
  notify(playerId, "world", `Visited ${location.name}`, finalSummary, eventId);
  maybePostNews(playerId, now);
  return { now, summary: finalSummary };
}

/** Wait at the current place until it opens, or wait for the evening. */
export function waitUntil(playerId: string, rawTarget: unknown) {
  tickPlayerTime(playerId);
  assertFree(playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  const start = String(save.now);
  const startMs = Date.parse(start);
  const target = String(rawTarget ?? "opening");
  let targetIso: string | null = null;
  let message = "";
  if (target === "evening") {
    const startHour = new Date(start).getUTCHours();
    if (startHour < 10 || startHour >= 19) throw new GameError("You can only wait for the evening between 10:00 and 19:00.");
    const day = new Date(start);
    const evening = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 19, 0, 0, 0);
    const at = evening > startMs ? evening : evening + 86400000;
    targetIso = new Date(at).toISOString();
    message = `You wait until 19:00${at === evening ? "" : " tomorrow"}. The lounges open now.`;
  } else if (target === "opening") {
    const character = one("SELECT location_id FROM characters WHERE player_id = ?", playerId)!;
    const locationId = String(character.location_id);
    const name = LOCATIONS.find((l) => l.id === locationId)?.name ?? locationId;
    if (locationOpen(locationId, new Date(start))) throw new GameError(`${name} is already open.`);
    for (let d = 0; d <= 7 && !targetIso; d += 1) {
      const dayIso = addDays(start, d);
      const hours = locationHoursAt(locationId, dayIso, PUBLIC_HOLIDAYS.has(dayIso.slice(0, 10)));
      if (!hours) continue;
      const openMs = Date.parse(`${dayIso.slice(0, 10)}T00:00:00.000Z`) + hours.open * 60000;
      if (openMs > startMs) {
        targetIso = new Date(openMs).toISOString();
        message = `You wait until ${name} opens${d === 0 ? "" : d === 1 ? " tomorrow" : ` in ${d} days`} at ${clockTextOf(hours.open)}.`;
      }
    }
    if (!targetIso) throw new GameError(`${name} does not open in the next week.`);
  } else {
    throw new GameError("Choose what to wait for.");
  }
  // Settle each day crossed, then land on the target time.
  const toMs = Date.parse(targetIso);
  const oldDay = Math.floor(startMs / 86400000);
  const newDay = Math.floor(toMs / 86400000);
  let crossed = 0;
  for (let d = oldDay + 1; d <= newDay; d += 1) {
    const atMs = Math.min((d + 1) * 86400000 - 1, toMs);
    processDay(playerId, new Date(atMs).toISOString(), crossed);
    crossed += 1;
  }
  drainEnergy(playerId, startMs, toMs);
  run("UPDATE saves SET now = ?, day = ? WHERE player_id = ?", targetIso, dayOf(targetIso), playerId);
  runDaysBetween(playerId, start, targetIso);
  const eventId = recordEvent(playerId, "life.waited", { until: target, at: targetIso }, "player_action");
  notify(playerId, "world", "Waited", message, eventId);
  return { message };
}

// Sleep at home (free, up to 5 hours, energy up to 65) or at a hotel (a fee
// per night, up to 8 hours, energy up to 100).
// Where the player stands decides what they can do. Meals and sleep only work
// inside the right building: home, a restaurant or a hotel.
type MealPlace = "home" | "restaurant" | "hotel";

function mealPlaceFor(playerId: string, locationId: string): MealPlace | null {
  if (locationId === homeLocationFor(playerId)) return "home";
  if (HOTEL_IDS.includes(locationId)) return "hotel";
  const shop = many("SELECT * FROM businesses WHERE centre_id = ? AND status = 'active'", locationId).find(
    (b) => b.type === "restaurant" || b.type === "food vendor",
  );
  return shop ? "restaurant" : null;
}

function menuFor(place: MealPlace, now: string) {
  const meals: MealDef[] = place === "home" ? HOME_RECIPES : place === "hotel" ? HOTEL_MEALS : RESTAURANT_MEALS;
  return meals.map((meal) => {
    if (place === "home") {
      // Cooking at home uses what is already in the kitchen. No payment and
      // no shop stock is consumed; payment happens only where food is sold.
      return { id: meal.id, name: meal.name, price: 0, nutrition: meal.nutrition, hydration: meal.hydration, available: true };
    }
    return {
      id: meal.id,
      name: meal.name,
      price: Math.round(meal.price * storyEffect(now).cost),
      nutrition: meal.nutrition,
      hydration: meal.hydration,
      available: true,
    };
  });
}

const DELIVERY_FEE = 500;

/** Meals the player can order where they stand, or by phone delivery. */
export function listMeals(playerId: string, options: { delivery?: boolean } = {}) {
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  if (options.delivery) {
    const now = String(save.now);
    return {
      place: "delivery" as const,
      deliveryFee: Math.round(DELIVERY_FEE * storyEffect(now).cost),
      meals: menuFor("restaurant", now),
    };
  }
  const character = one("SELECT location_id FROM characters WHERE player_id = ?", playerId);
  const place = mealPlaceFor(playerId, String(character?.location_id ?? ""));
  if (!place) throw new GameError("You can eat at home, a restaurant or a hotel.");
  return { place, meals: menuFor(place, String(save.now)) };
}

export function orderMeal(playerId: string, rawMealId: unknown, delivery = false) {
  tickPlayerTime(playerId);
  assertFree(playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  const character = one("SELECT location_id, energy, food, hydration FROM characters WHERE player_id = ?", playerId)!;
  const place = delivery ? null : mealPlaceFor(playerId, String(character.location_id));
  if (!delivery && !place) throw new GameError("You can eat at home, a restaurant or a hotel.");
  const now = String(save.now);
  const meals = menuFor(delivery ? "restaurant" : place!, now);
  const meal = meals.find((m) => m.id === rawMealId);
  if (!meal) throw new GameError(delivery ? "That meal is not on the delivery menu." : "That meal is not on the menu here.");
  if (!meal.available) throw new GameError("A shop is out of an ingredient for this meal.");
  const deliveryFee = delivery ? Math.round(DELIVERY_FEE * storyEffect(now).cost) : 0;
  const total = meal.price + deliveryFee;
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!account) throw new GameError("No personal wallet.");
  if (ledgerBalance(playerId, account.id as string) < total) {
    throw new GameError(
      delivery
        ? `You cannot afford this order. Meal and delivery come to ₦${total.toLocaleString("en-NG")}.`
        : "You cannot afford this meal.",
    );
  }
  if (total > 0) {
    postTransaction({
      playerId,
      accountId: account.id as string,
      amount: -total,
      type: "food",
      description: delivery ? `Delivery: ${meal.name}` : `${meal.name}${place === "home" ? " (groceries)" : ""}`,
      reference: `meal-${randomUUID().slice(0, 8)}`,
      timestamp: now,
    });
  }
  // Eating does not fast-forward the clock. Only sleep and work move it ahead.
  const energy = Math.min(100, Number(character.energy ?? 100) + (place === "home" ? 4 : 6));
  const food = Math.min(100, Number(character.food ?? 100) + meal.nutrition);
  const hydrate = Math.min(100, Number(character.hydration ?? 100) + meal.hydration);
  run(
    "UPDATE characters SET energy = ?, food = ?, hydration = ? WHERE player_id = ?",
    energy,
    food,
    hydrate,
    playerId,
  );
  const eventId = recordEvent(
    playerId,
    "life.ate",
    { mealId: meal.id, place: delivery ? "delivery" : place, cost: total },
    "player_action",
  );
  notify(
    playerId,
    "world",
    "Meal",
    delivery
      ? `You had ${meal.name} delivered. Food +${meal.nutrition}, water +${meal.hydration}.`
      : `You had ${meal.name}. Food +${meal.nutrition}, water +${meal.hydration}.`,
    eventId,
  );
  const collapsed = collapseFromExhaustion(playerId, now);
  return {
    message:
      collapsed ??
      (delivery
        ? `${meal.name} delivered. Food +${meal.nutrition}, water +${meal.hydration}, energy +6.`
        : `${meal.name}. Food +${meal.nutrition}, water +${meal.hydration}, energy +${place === "home" ? 4 : 6}.`),
    state: getState(playerId),
  };
}

/** A simple cafeteria lunch: only 12:00-13:00, once per day, about a quarter food bar. */
export function cafeteriaMeal(playerId: string) {
  tickPlayerTime(playerId);
  assertFree(playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  const employment = activeEmployment(playerId);
  if (!employment) throw new GameError("You need a workplace before you can use its cafeteria.");
  const company = one("SELECT headquarters FROM companies WHERE id = ?", employment.company_id);
  const workLocation = String(company?.headquarters ?? "");
  const now = new Date(save.now as string);
  const hour = now.getUTCHours();
  if (hour !== 12) throw new GameError("The cafeteria serves lunch from 12:00 to 1:00 p.m. only.");
  const character = one("SELECT energy, food, cafeteria_meal_on, location_id FROM characters WHERE player_id = ?", playerId)!;
  if (String(character.location_id) !== workLocation) {
    throw new GameError("The cafeteria is at your workplace. Go to work to have lunch.");
  }
  const today = String(save.now).slice(0, 10);
  if (String(character.cafeteria_meal_on ?? "") === today) {
    throw new GameError("You already had your cafeteria lunch today.");
  }
  const food = Math.min(100, Number(character.food ?? 100) + 25);
  const energy = Math.min(100, Number(character.energy ?? 100) + 5);
  run("UPDATE characters SET energy = ?, food = ?, cafeteria_meal_on = ? WHERE player_id = ?", energy, food, today, playerId);
  const eventId = recordEvent(playerId, "life.ate", { meal: "cafeteria", food: 25 }, "player_action");
  notify(playerId, "world", "Cafeteria lunch", "You had a quick cafeteria lunch. Food +25.", eventId);
  return { message: "Cafeteria lunch. Food +25.", state: getState(playerId) };
}

// A hotel bed or the bed at home. The player must stand in that building.
export function sleepRest(playerId: string, rawHours: unknown) {
  tickPlayerTime(playerId);
  assertFree(playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  const character = one("SELECT location_id, energy, food, hydration FROM characters WHERE player_id = ?", playerId)!;
  const locationId = String(character.location_id);
  const place: MealPlace | null =
    locationId === homeLocationFor(playerId) ? "home" : HOTEL_IDS.includes(locationId) ? "hotel" : null;
  if (!place) throw new GameError("You can only sleep at home or in a hotel.");
  const cap = place === "hotel" ? 8 : 5;
  const hours = Math.max(1, Math.min(cap, Math.floor(Number(rawHours) || 1)));
  const fee = place === "hotel" ? HOTEL_FEE : 0;
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (fee > 0) {
    if (!account || ledgerBalance(playerId, account.id as string) < fee) {
      throw new GameError("You cannot afford the hotel.");
    }
    postTransaction({
      playerId,
      accountId: account.id as string,
      amount: -fee,
      type: "lodging",
      description: "Hotel room",
      reference: `sleep-${randomUUID().slice(0, 8)}`,
      timestamp: save.now as string,
    });
  }
  const gain = hours * (place === "hotel" ? 16 : 13);
  // A full night restores the player at home or in a hotel.
  const ceiling = 100;
  const energy = Math.max(
    Number(character.energy ?? 100),
    Math.min(ceiling, Number(character.energy ?? 100) + gain),
  );
  const food = Math.max(0, Number(character.food ?? 100) - hours * SIM.foodPerHour);
  const hydration = Math.min(100, Number(character.hydration ?? 100) + hours * SIM.hydrationRestPerHour);
  const sleepStart = String(save.now);
  const now = addMinutes(sleepStart, hours * 60);
  run(
    "UPDATE characters SET energy = ?, food = ?, hydration = ? WHERE player_id = ?",
    energy,
    food,
    hydration,
    playerId,
  );
  run("UPDATE saves SET now = ?, day = ? WHERE player_id = ?", now, dayOf(now), playerId);
  runDaysBetween(playerId, sleepStart, now);
  const where = place === "hotel" ? "the hotel" : "home";
  const eventId = recordEvent(playerId, "life.slept", { place, hours, fee }, "player_action");
  notify(playerId, "world", "Sleep", `You slept ${hours}h at ${where}.`, eventId);
  return {
    message: `Slept ${hours}h at ${where}. Energy ${Math.round(energy)}%.${fee ? ` Fee ${fee.toLocaleString("en-NG")}.` : ""}`,
    state: getState(playerId),
  };
}

/** Energy at zero means a collapse: one day in hospital, a bill and time off work. */
function collapseFromExhaustion(playerId: string, when: string): string | null {
  const character = one("SELECT energy FROM characters WHERE player_id = ?", playerId);
  if (!character || Number(character.energy ?? 100) > 0) return null;
  const employment = activeEmployment(playerId);
  const bill = SIM.collapseBill;
  const relief = employment ? Math.round(bill * SIM.collapseEmployerShare) : 0;
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (account && relief > 0) {
    postTransaction({
      playerId,
      accountId: account.id as string,
      amount: relief,
      type: "welfare",
      description: "Employer welfare and relief",
      reference: `welfare-${randomUUID().slice(0, 8)}`,
      timestamp: when,
    });
  }
  const playerShare = bill - relief;
  const balance = account ? ledgerBalance(playerId, account.id as string) : 0;
  const paid = Math.min(balance, playerShare);
  if (account && paid > 0) {
    postTransaction({
      playerId,
      accountId: account.id as string,
      amount: -paid,
      type: "hospital",
      description: "Hospital bill after collapse",
      reference: `hospital-${randomUUID().slice(0, 8)}`,
      timestamp: when,
    });
  }
  const shortfall = playerShare - paid;
  if (shortfall > 0) {
    if (employment) {
      // The rest comes out of the next salary.
      run(
        "UPDATE employments SET salary_deduction = salary_deduction + ? WHERE id = ?",
        shortfall,
        employment.id,
      );
    } else if (account) {
      postTransaction({
        playerId,
        accountId: account.id as string,
        amount: -shortfall,
        type: "hospital_debt",
        description: "Hospital debt",
        reference: `debt-${randomUUID().slice(0, 8)}`,
        timestamp: when,
        allowDebt: true,
      });
    }
  }
  const leaveDays = 2 + (npcSeed(playerId) % 3);
  const leaveUntil = addDays(when, leaveDays);
  if (employment) {
    run("UPDATE employments SET leave_until = ? WHERE id = ?", leaveUntil, employment.id);
  }
  const next = addDays(when, SIM.collapseDays);
  run("UPDATE saves SET now = ?, day = ? WHERE player_id = ?", next, dayOf(next), playerId);
  run(
    "UPDATE characters SET location_id = 'meridian-general-hospital', energy = ?, food = 50, hydration = 60, hospital_until = ? WHERE player_id = ?",
    SIM.collapseEnergyAfter,
    next,
    playerId,
  );
  const eventId = recordEvent(playerId, "life.collapsed", { bill, relief, shortfall }, "world_simulation");
  notify(
    playerId,
    "hospital",
    "Collapse",
    `You collapsed from empty energy. One day passed. Hospital bill ₦${bill.toLocaleString("en-NG")}; employer relief ₦${relief.toLocaleString("en-NG")}.`,
    eventId,
    { sender: "Meridian General Hospital", action: "/phone/hospital", priority: "high" },
  );
  if (employment) {
    const leaveEvent = recordEvent(playerId, "employment.sick_leave", { until: leaveUntil, days: leaveDays }, "world_simulation");
    notify(
      playerId,
      "mail",
      "Sick leave",
      `Your workplace placed you on sick leave for ${leaveDays} days, until ${dateLabel(leaveUntil)}. Work tasks wait until you return.`,
      leaveEvent,
      { sender: "Human resources", action: "/notifications", priority: "high" },
    );
  }
  const leaveLine = employment ? `, and ${leaveDays} days of sick leave` : "";
  return `You collapsed from empty energy. You wake in Meridian General Hospital one day later. Bill ₦${bill.toLocaleString("en-NG")}, relief ₦${relief.toLocaleString("en-NG")}${leaveLine}.`;
}

// ---------------------------------------------------------------------------
// Shopping: businesses, inventory, purchases
// ---------------------------------------------------------------------------

export function listBusinesses(centreId?: unknown) {
  const rows = centreId
    ? many("SELECT * FROM businesses WHERE centre_id = ? AND status = 'active'", centreId)
    : many("SELECT * FROM businesses WHERE status = 'active'");
  return rows.map((r: any) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    centreId: r.centre_id,
    ownerNpcId: r.owner_npc_id,
    openingHours: r.opening_hours,
    restDay: r.rest_day,
    holidayOpen: Boolean(r.holiday_open),
    condition: r.condition,
    reputation: Number(r.reputation),
    revenue: Number(r.revenue),
    expenses: Number(r.expenses),
    openNow: businessOpen(r, nowIso()),
    inventory: JSON.parse(r.inventory || "[]"),
  }));
}

export function purchaseFromBusiness(playerId: string, businessId: unknown, category: unknown, quantity: unknown) {
  tickPlayerTime(playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!save) throw new GameError("Save not found.", 404);
  const biz = one("SELECT * FROM businesses WHERE id = ?", businessId);
  if (!biz) throw new GameError("Business not found.", 404);
  if (!businessOpen(biz, save.now as string)) throw new GameError("This business is closed.");
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const inventory = JSON.parse((biz.inventory as string) || "[]");
  const item = inventory.find((i: any) => i.category === category);
  if (!item) throw new GameError("That item is not sold here.");
  if (item.quantity < qty) throw new GameError("Not enough stock.");
  const total = Math.round(Number(item.price) * qty * storyEffect(save.now as string).cost);
  const personalAccount = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!personalAccount) throw new GameError("No personal wallet.");
  if (ledgerBalance(playerId, personalAccount.id as string) < total) {
    throw new GameError("You cannot afford this purchase.");
  }
  postTransaction({
    playerId,
    accountId: personalAccount.id as string,
    amount: -total,
    type: "purchase",
    description: `${biz.name} - ${category} x${qty}`,
    reference: `purchase-${randomUUID().slice(0, 8)}`,
    timestamp: save.now as string,
  });
  item.quantity -= qty;
  run("UPDATE businesses SET inventory = ?, revenue = revenue + ? WHERE id = ?", JSON.stringify(inventory), total, businessId);
  const eventId = recordEvent(playerId, "commerce.purchase", { businessId, category, quantity: qty, total }, "player_action");
  notify(playerId, "bank", "Purchase", `₦${total.toLocaleString()} spent at ${biz.name}.`, eventId);
  return { message: `Purchased ${category} x${qty} for ₦${total.toLocaleString()}.`, state: getState(playerId) };
}

// ---------------------------------------------------------------------------
// Career: application, interview, offer, acceptance
// ---------------------------------------------------------------------------

function attributesOf(character: Row): Record<AttributeKey, number> {
  return {
    intelligence: Number(character.intelligence),
    communication: Number(character.communication),
    leadership: Number(character.leadership),
    negotiation: Number(character.negotiation),
    creativity: Number(character.creativity),
    networking: Number(character.networking),
    discipline: Number(character.discipline),
    professionalism: Number(character.professionalism),
  };
}

function vacancyFor(vacancyId: string): Row {
  const vacancy = one(
    `SELECT v.*, c.name AS company_name, c.industry, c.reputation AS company_reputation
     FROM vacancies v JOIN companies c ON c.id = v.company_id WHERE v.id = ?`,
    vacancyId,
  );
  if (!vacancy) throw new GameError("Vacancy not found.", 404);
  return vacancy;
}

function toVacancyInfo(vacancy: Row): VacancyInfo {
  return {
    id: vacancy.id as string,
    title: vacancy.title as string,
    department: vacancy.department as string,
    level: Number(vacancy.level),
    salary_min: Number(vacancy.salary_min),
    salary_max: Number(vacancy.salary_max),
    requirements: vacancy.requirements as string,
    company_name: vacancy.company_name as string,
    industry: vacancy.industry as string,
  };
}

const INTERVIEWERS: Record<string, string> = {
  "co-meridian": "npc-adaeze",
  "co-orbit": "npc-tunde",
  "co-halcyon": "npc-ifeoma",
  "co-adunni": "npc-kunle",
  "co-vantage": "npc-ngozi",
};

function interviewerFor(companyId: string): Row {
  const npc = one("SELECT * FROM npcs WHERE id = ?", INTERVIEWERS[companyId] ?? "npc-ngozi");
  if (!npc) throw new GameError("No interviewer is available.", 500);
  return npc;
}

function applicationFor(playerId: string, applicationId: unknown): Row {
  if (typeof applicationId !== "string" || applicationId.length < 8) {
    throw new GameError("Application not found.", 404);
  }
  const application = one("SELECT * FROM applications WHERE id = ? AND player_id = ?", applicationId, playerId);
  if (!application) throw new GameError("Application not found.", 404);
  return application;
}

function interviewQuestionsFor(application: Row): InterviewQuestion[] {
  const vacancy = vacancyFor(application.vacancy_id as string);
  const interviewer = one("SELECT * FROM npcs WHERE id = ?", application.interviewer_id) ?? {
    name: "Recruiter",
    role: "Hiring manager",
    personality: "",
  };
  return buildInterviewQuestions(toVacancyInfo(vacancy), {
    name: interviewer.name as string,
    role: interviewer.role as string,
    personality: (interviewer.personality as string) ?? "",
  });
}

export function applyToVacancy(playerId: string, vacancyId: unknown) {
  if (typeof vacancyId !== "string") throw new GameError("Choose a vacancy.");
  const vacancy = vacancyFor(vacancyId);
  if (vacancy.status !== "open") throw new GameError("This vacancy is closed.");

  // A closed attempt does not block a new one. A live application does.
  const existing = one(
    `SELECT id, status FROM applications WHERE player_id = ? AND vacancy_id = ?
     AND status IN ('interview', 'offered', 'accepted') ORDER BY created_at DESC LIMIT 1`,
    playerId,
    vacancyId,
  );
  if (existing) throw new GameError("You already applied for this role. Open it to see the status.");

  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  if (!character || !save) throw new GameError("Save not found.", 404);
  if (Number(character.age) < 21) throw new GameError("You must be 21 or older to apply.");
  if (isWeekendIso(String(save.now))) {
    throw new GameError("No new job applications on weekends. Applications open again on Monday.");
  }

  const interviewer = interviewerFor(vacancy.company_id as string);
  const stamp = nowIso();
  const id = randomUUID();

  // Pre-interview screening: weak profiles are stopped here. No panel time is booked.
  // The year's job market moves the bar: hiring ×0.90 is a much harder field.
  const jobsMultiplier = storyEffect(save.now as string).jobs;
  let screening = screenApplication(attributesOf(character), toVacancyInfo(vacancy));
  if (jobsMultiplier !== 1) {
    const bar = Math.min(95, Math.max(1, Math.round(screening.required / jobsMultiplier)));
    if (screening.passed && screening.score < bar) {
      screening = {
        ...screening,
        passed: false,
        required: bar,
        note: `Screening not passed. Hiring is ×${jobsMultiplier.toFixed(2)} this year, so the role needs ${bar}; your profile scores ${screening.score}. Build a stronger record or try in a better year.`,
      };
    } else {
      screening = { ...screening, note: `${screening.note} Hiring ×${jobsMultiplier.toFixed(2)}.` };
    }
  }
  if (!screening.passed) {
    run(
      `INSERT INTO applications
        (id, player_id, vacancy_id, company_id, status, note, created_at, fit_score, rejection_stage, updated_at)
       VALUES (?, ?, ?, ?, 'rejected', ?, ?, ?, 'screening', ?)`,
      id,
      playerId,
      vacancyId,
      vacancy.company_id,
      screening.note,
      stamp,
      screening.score,
      stamp,
    );
    const eventId = recordEvent(
      playerId,
      "career.screened_out",
      { vacancyId, companyId: vacancy.company_id, score: screening.score, required: screening.required },
      "simulation",
    );
    notify(
      playerId,
      "linkedwork",
      `Screening result - ${vacancy.title}`,
      `${vacancy.company_name}: ${screening.note}`,
      eventId,
    );
    run(
      `INSERT INTO audit_log (id, player_id, action, detail, created_at)
       VALUES (?, ?, 'application.screened_out', ?, ?)`,
      randomUUID(),
      playerId,
      JSON.stringify({ vacancyId, score: screening.score, required: screening.required }),
      stamp,
    );
    return {
      applicationId: id,
      status: "rejected" as const,
      message: `${vacancy.company_name}: ${screening.note}`,
      state: getState(playerId),
    };
  }

  const interviewAt = nextWeekdayIso(addHours(save.now as string, 24));

  run(
    `INSERT INTO applications
      (id, player_id, vacancy_id, company_id, status, note, created_at, interview_at, interviewer_id, fit_score, rejection_stage, updated_at)
     VALUES (?, ?, ?, ?, 'interview', ?, ?, ?, ?, ?, NULL, ?)`,
    id,
    playerId,
    vacancyId,
    vacancy.company_id,
    screening.note,
    stamp,
    interviewAt,
    interviewer.id,
    screening.score,
    stamp,
  );

  run(
    `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status)
     VALUES (?, ?, 'interview', ?, ?, ?, ?, ?, 'scheduled')`,
    randomUUID(),
    playerId,
    `Interview - ${vacancy.title}`,
    `Meet ${interviewer.name}, ${interviewer.role}. Prepare evidence for each answer.`,
    interviewAt,
    addHours(interviewAt, 2),
    vacancy.location_id,
  );

  const eventId = recordEvent(
    playerId,
    "career.applied",
    { vacancyId, companyId: vacancy.company_id, interviewerId: interviewer.id },
    "player_action",
  );
  notify(
    playerId,
    "linkedwork",
    `Screening passed - ${vacancy.title}`,
    `${vacancy.company_name}: ${screening.note} The interview is on ${dateLabel(interviewAt)} and is in your Calendar.`,
    eventId,
  );
  run(
    `INSERT INTO audit_log (id, player_id, action, detail, created_at)
     VALUES (?, ?, 'application.created', ?, ?)`,
    randomUUID(),
    playerId,
    JSON.stringify({ vacancyId, interviewerId: interviewer.id }),
    stamp,
  );

  return {
    applicationId: id,
    interviewAt,
    status: "interview" as const,
    screening,
    message: `Screening passed. Interview with ${interviewer.name} on ${dateLabel(interviewAt)}.`,
  };
}

export function submitInterview(playerId: string, applicationId: unknown, answers: unknown) {
  const application = applicationFor(playerId, applicationId);
  if (application.status !== "interview") throw new GameError("This application is not waiting for an interview.");
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  if (isWeekendIso(now)) {
    throw new GameError("Interviews run on weekdays. The panel meets again on Monday.");
  }
  const interviewAt = application.interview_at as string | null;
  if (interviewAt && Date.parse(interviewAt) > Date.parse(now)) {
    throw new GameError(`The interview is scheduled for ${dateLabel(interviewAt)}. Advance time first.`);
  }
  if (!Array.isArray(answers) || answers.some((a) => typeof a !== "string")) {
    throw new GameError("Answer each question.");
  }

  const vacancyRow = vacancyFor(application.vacancy_id as string);
  const questions = interviewQuestionsFor(application);
  if (answers.length !== questions.length) throw new GameError("Answer each question.");

  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId)!;
  const relationship = one(
    "SELECT trust, respect FROM relationships WHERE player_id = ? AND npc_id = ?",
    playerId,
    application.interviewer_id,
  ) ?? { trust: 40, respect: 40 };

  let result: ReturnType<typeof scoreInterview>;
  try {
    result = scoreInterview(
      answers as string[],
      questions,
      attributesOf(character),
      toVacancyInfo(vacancyRow),
      { trust: Number(relationship.trust), respect: Number(relationship.respect) },
    );
  } catch {
    throw new GameError("Answer each question with a valid option.");
  }

  const stamp = nowIso();
  const passed = result.fit >= 45;
  const note = passed
    ? `Fit score ${result.fit}. ${result.strength}`
    : `Not selected. ${result.weakness} ${result.strength}`;

  if (!passed) {
    run(
      "UPDATE applications SET status = 'rejected', fit_score = ?, note = ?, updated_at = ?, answers = ? WHERE id = ?",
      result.fit,
      note,
      stamp,
      JSON.stringify(answers),
      application.id,
    );
    const eventId = recordEvent(
      playerId,
      "career.rejected",
      { applicationId: application.id, fitScore: result.fit },
      "simulation",
    );
    notify(
      playerId,
      "linkedwork",
      `Application update - ${vacancyRow.title}`,
      `${vacancyRow.company_name} did not make an offer. ${result.weakness}`,
      eventId,
    );
    return { status: "rejected" as const, fitScore: result.fit, message: note, state: getState(playerId) };
  }

  const salary = offerSalary(toVacancyInfo(vacancyRow), result.fit);
  const expiresAt = nextWeekdayIso(addDays(now, 5));
  run(
    `UPDATE applications
     SET status = 'offered', fit_score = ?, note = ?, offer_salary = ?, offer_expires_at = ?, answers = ?, updated_at = ?
     WHERE id = ?`,
    result.fit,
    note,
    salary,
    expiresAt,
    JSON.stringify(answers),
    stamp,
    application.id,
  );
  run(
    `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status)
     VALUES (?, ?, 'deadline', ?, ?, ?, ?, NULL, 'scheduled')`,
    randomUUID(),
    playerId,
    `Respond to offer - ${vacancyRow.title}`,
    `Offer expires on ${expiresAt.slice(0, 10)}. Accept, negotiate once, or decline.`,
    expiresAt,
    expiresAt,
  );

  const eventId = recordEvent(
    playerId,
    "career.offer",
    { applicationId: application.id, salary, fitScore: result.fit, expiresAt },
    "simulation",
  );
  notify(
    playerId,
    "mail",
    `Offer - ${vacancyRow.title} at ${vacancyRow.company_name}`,
    `Salary ₦${salary.toLocaleString("en-NG")} per month. Probation applies. Respond by ${expiresAt.slice(0, 10)}.`,
    eventId,
  );

  return {
    status: "offered" as const,
    fitScore: result.fit,
    salary,
    expiresAt,
    message: `Offer received: ₦${salary.toLocaleString("en-NG")} per month. ${result.strength}`,
    state: getState(playerId),
  };
}

export function respondToOffer(playerId: string, applicationId: unknown, action: unknown) {
  if (action !== "accept" && action !== "decline" && action !== "negotiate") {
    throw new GameError("Choose accept, decline or negotiate.");
  }
  const application = applicationFor(playerId, applicationId);
  if (application.status !== "offered") throw new GameError("There is no open offer on this application.");

  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  if (action === "accept" && isWeekendIso(now)) {
    throw new GameError("No new work on weekends. Accept the offer from Monday to start the job.");
  }
  const expiresAt = application.offer_expires_at as string | null;
  if (expiresAt && Date.parse(expiresAt) < Date.parse(now)) {
    run("UPDATE applications SET status = 'expired', updated_at = ? WHERE id = ?", nowIso(), application.id);
    throw new GameError("This offer has expired. Apply again or look for another role.");
  }

  const vacancy = vacancyFor(application.vacancy_id as string);
  const company = one("SELECT * FROM companies WHERE id = ?", application.company_id)!;
  const salary = Number(application.offer_salary);
  if (!Number.isFinite(salary) || salary <= 0) throw new GameError("The offer has no valid salary.", 500);

  if (action === "decline") {
    run(
      "UPDATE applications SET status = 'declined', note = ?, updated_at = ? WHERE id = ?",
      "Offer declined by the candidate.",
      nowIso(),
      application.id,
    );
    const eventId = recordEvent(playerId, "career.offer_declined", { applicationId: application.id }, "player_action");
    notify(playerId, "mail", `Offer declined - ${vacancy.title}`, `${company.name} has been told.`, eventId);
    return { status: "declined" as const, message: "Offer declined.", state: getState(playerId) };
  }

  if (action === "negotiate") {
    if (Number(application.negotiated) === 1) throw new GameError("You already negotiated this offer once.");
    const character = one("SELECT * FROM characters WHERE player_id = ?", playerId)!;
    const success = negotiationSucceeds(attributesOf(character), Number(application.fit_score));
    const raised = Math.min(Number(vacancy.salary_max), Math.round((salary * 1.08) / 1000) * 1000);
    const nextSalary = success && raised > salary ? raised : salary;
    const note = success
      ? `Negotiated once. Salary moved from ₦${salary.toLocaleString("en-NG")} to ₦${nextSalary.toLocaleString("en-NG")}.`
      : "Negotiation refused. The original offer stands.";
    run(
      "UPDATE applications SET offer_salary = ?, negotiated = 1, note = ?, updated_at = ? WHERE id = ?",
      nextSalary,
      note,
      nowIso(),
      application.id,
    );
    notify(playerId, "mail", `Negotiation - ${vacancy.title}`, note, null);
    return {
      status: "offered" as const,
      salary: nextSalary,
      message: note,
      state: getState(playerId),
    };
  }

  // Accept: close the old role and create the contract.
  run(
    `UPDATE work_tasks SET status = 'cancelled'
     WHERE player_id = ? AND status = 'open'`,
    playerId,
  );
  run(
    `UPDATE employments SET status = 'resigned'
     WHERE person_id = ? AND person_kind = 'player' AND status IN ('probation', 'active')`,
    playerId,
  );
  run(
    `INSERT INTO employments (id, company_id, person_id, person_kind, role, department, salary, start_date, status, performance)
     VALUES (?, ?, ?, 'player', ?, ?, ?, ?, 'probation', 0)`,
    randomUUID(),
    application.company_id,
    playerId,
    vacancy.title,
    vacancy.department,
    salary,
    now,
  );
  seedWorkTasks(playerId, now);
  run("UPDATE saves SET objective = ? WHERE player_id = ?", `Settle into your new role as ${vacancy.title}.`, playerId);
  run(
    `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status)
     VALUES (?, ?, 'meeting', ?, ?, ?, ?, ?, 'scheduled')`,
    randomUUID(),
    playerId,
    `Onboarding - ${company.name}`,
    `Meet your new manager, collect your access card, and confirm your probation terms.`,
    nextWeekdayIso(addDays(now, 1)),
    nextWeekdayIso(addDays(now, 2)),
    vacancy.location_id,
  );
  run(
    "UPDATE applications SET status = 'accepted', note = ?, updated_at = ? WHERE id = ?",
    `Offer accepted at ₦${salary.toLocaleString("en-NG")} per month. Three-month probation.`,
    nowIso(),
    application.id,
  );

  const eventId = recordEvent(
    playerId,
    "employment.started",
    { companyId: application.company_id, role: vacancy.title, salary },
    "player_action",
  );
  notify(
    playerId,
    "mail",
    `Welcome to ${company.name}`,
    `Your contract starts today as ${vacancy.title}. Salary ₦${salary.toLocaleString("en-NG")} per month, paid on the 25th. Probation is three months.`,
    eventId,
  );
  run(
    `INSERT INTO audit_log (id, player_id, action, detail, created_at)
     VALUES (?, ?, 'offer.accepted', ?, ?)`,
    randomUUID(),
    playerId,
    JSON.stringify({ applicationId: application.id, companyId: application.company_id, salary }),
    nowIso(),
  );

  return {
    status: "accepted" as const,
    salary,
    message: `You accepted ${vacancy.title} at ${company.name}.`,
    state: getState(playerId),
  };
}

// ---------------------------------------------------------------------------
// Messages (AI with scripted fallback)
// ---------------------------------------------------------------------------

// One place that turns a contact and the present moment into an AI context.
// The reply and any action must see the same facts and history.
export function dialogueContext(
  playerId: string,
  npc: Row,
  relationship: Row,
  character: Row,
  employment: Row | undefined,
  channelKey: "phone" | "face_to_face",
  now: string,
): AiContext {
  const viewNpc = npcForPlayer(npc, playerId);
  const spouseId = spouseNpcId(playerId);
  const recent = many(
    `SELECT sender, body, channel FROM messages WHERE player_id = ? AND npc_id = ? AND channel = ? ORDER BY created_at DESC, rowid DESC LIMIT 8`,
    playerId,
    npc.id as string,
    channelKey,
  ).reverse();
  const memories = many(
    `SELECT summary FROM memories WHERE player_id = ? AND npc_id = ? AND NOT (memory_type = 'suspicion' AND created_at < ?) ORDER BY importance DESC, created_at DESC LIMIT 6`,
    playerId,
    npc.id as string,
    affairClueCutoff(now),
  ).filter((m) => {
    const summary = String(m.summary ?? "");
    // Keep an in-person memory out of a phone chat, and vice versa.
    if (channelKey === "phone" && summary.startsWith("[in person]")) return false;
    if (channelKey === "face_to_face" && summary.startsWith("[phone]")) return false;
    return true;
  });
  // Kemi reads the live moment, bars and records from the prompt below.
  // Do not inject fixed late-night complaint memories: talk must match the
  // real bars and the present place.
  const company = npc.company_id ? one("SELECT name FROM companies WHERE id = ?", npc.company_id) : undefined;

  // Every NPC gets their own current status, about text and present state.
  // The model must read these before it answers questions about them.
  const bio = String(npc.bio ?? "");
  const npcGender = genderForNpcRecord(String(npc.name ?? ""), npc.gender);
  const lifeStage = npc.life_stage
    ? String(npc.life_stage).replace(/_/g, " ")
    : lifeStageFor(Number(npc.age ?? 30)).label;
  const health = String(npc.health_status ?? "healthy");
  const household = viewNpc.household_id ? one("SELECT label FROM households WHERE id = ?", viewNpc.household_id) : undefined;
  let npcEmp = one(
    `SELECT e.status, e.leave_reason, e.leave_until, e.maternity_until, e.role, c.name AS company_name
     FROM employments e LEFT JOIN companies c ON c.id = e.company_id
     WHERE e.person_id = ? AND e.person_kind = 'npc' ORDER BY e.start_date DESC LIMIT 1`,
    npc.id,
  );
  // A spouse's work record is shared, so her leave must be read for this player only.
  if (npcKey(npc) === spouseId) {
    const leave = kemiMaternity(playerId);
    if (leave.onLeave) {
      npcEmp = {
        ...(npcEmp ?? { role: npc.role, company_name: null }),
        status: "leave",
        leave_reason: "maternity",
        leave_until: null,
        maternity_until: leave.until,
      };
    } else if (npcEmp && String(npcEmp.status) === "leave") {
      npcEmp = { ...npcEmp, status: "active", leave_reason: null, leave_until: null, maternity_until: null };
    }
  }
  const preg =
    one(
      "SELECT stage, due_at FROM family_pregnancies WHERE player_id = ? AND mother_id = ? AND stage IN ('suspected','confirmed','first','second','third','labour','delivery','postpartum') ORDER BY number DESC LIMIT 1",
      playerId,
      npc.id,
    ) ??
    (npcKey(npc) === spouseId
      ? undefined
      : one("SELECT 'expecting' AS stage, due_at FROM npc_pregnancies WHERE mother_id = ? AND status = 'expecting' LIMIT 1", npc.id));
  const statusParts: string[] = [];
  if (npc.death_date) statusParts.push(`deceased (died ${String(npc.death_date).slice(0, 10)})`);
  statusParts.push(`health: ${health}`);
  statusParts.push(`age ${String(npc.age ?? "-")}, ${lifeStage}, gender: ${npcGender === "female" ? "woman (female)" : "man (male)"}`);
  if (household?.label) statusParts.push(`home: ${String(household.label)}`);
  {
    const children = many(
      "SELECT name, age FROM npcs WHERE death_date IS NULL AND household_id = ? AND (mother_id = ? OR father_id = 'player') ORDER BY age DESC",
      viewNpc.household_id ?? "",
      npcKey(npc),
    );
    if (children.length > 0) {
      statusParts.push(`children: ${children.map((c) => `${String(c.name)} (age ${String(c.age)})`).join(", ")}`);
    }
  }
  if (npcEmp) {
    const empStatus = String(npcEmp.status ?? "");
    let job = `${String(npcEmp.role ?? npc.role)}${npcEmp.company_name ? ` at ${String(npcEmp.company_name)}` : ""}`;
    if (empStatus === "leave") {
      const until = npcEmp.maternity_until ?? npcEmp.leave_until;
      job += ` (on ${String(npcEmp.leave_reason ?? "leave")} leave${until ? ` until ${String(until).slice(0, 10)}` : ""})`;
    } else if (empStatus) {
      job += ` (${empStatus})`;
    }
    statusParts.push(`work: ${job}`);
  }
  if (preg) statusParts.push(`pregnant (stage: ${String(preg.stage ?? "suspected")}, due ${String(preg.due_at ?? "").slice(0, 10)})`);
  const stateParts = [`at ${locationName(npcLocationAt(viewNpc, now))}`, `currently ${npcActivityAt(viewNpc, now)}`];
  if (npc.death_date) stateParts.push("deceased");

  // The player's live parameters: bars, health, conditions, job, training and licences.
  const playerStatusParts: string[] = [`location: ${locationName(character.location_id)}`];
  if (character.hospital_until && String(character.hospital_until) > now) {
    playerStatusParts.push(`in hospital until ${String(character.hospital_until).slice(0, 16).replace("T", " ")}`);
  }
  if (character.jail_until && String(character.jail_until) > now) {
    playerStatusParts.push(`in a police cell until ${String(character.jail_until).slice(0, 16).replace("T", " ")}`);
  }
  playerStatusParts.push(`fitness ${Math.round(Number(character.fitness ?? 0))}%`);
  if (employment) {
    let jobInfo = `${String(employment.role)}${employment.company_name ? ` at ${String(employment.company_name)}` : ""}`;
    if (employment.performance !== undefined && employment.performance !== null) jobInfo += `, performance ${Number(employment.performance)}/100`;
    if (employment.status && String(employment.status) !== "active") jobInfo += ` (${String(employment.status)})`;
    playerStatusParts.push(`work: ${jobInfo}`);
  }
  const playerTraining = one(
    "SELECT name, status, ends_at FROM hustle_trainings WHERE player_id = ? AND status IN ('active','exam') ORDER BY created_at DESC LIMIT 1",
    playerId,
  );
  if (playerTraining) {
    playerStatusParts.push(
      `training: ${String(playerTraining.name)} (${String(playerTraining.status) === "exam" ? "exam ready" : `ends ${String(playerTraining.ends_at).slice(0, 16).replace("T", " ")}`})`,
    );
  }
  const playerLicences = many("SELECT job_id FROM hustle_licenses WHERE player_id = ?", playerId);
  if (playerLicences.length > 0) {
    playerStatusParts.push(
      `hustle licences: ${playerLicences.map((l) => HUSTLE_JOBS.find((j) => j.id === String(l.job_id))?.name ?? String(l.job_id)).join(", ")}`,
    );
  }

  // Recent records: notices, game events and money movements, newest first.
  // Keep this short and compact so the prompt stays small. Close ties see all
  // records. Work contacts see work records only, so health, family and money
  // stay private.
  const tieKind = String(relationship.kind ?? "");
  const closeTies = new Set(["spouse", "wife", "husband", "partner", "friend", "family", "mother", "father", "sibling"]);
  const seesAllRecords = closeTies.has(tieKind);
  const workApps = new Set(["linkedwork", "training", "hustle"]);
  const workEventPrefixes = new Set([
    "work",
    "career",
    "hustle",
    "training",
    "licence",
    "license",
    "performance",
    "company",
    "business",
    "board",
    "project",
    "deal",
    "application",
  ]);
  const workTitle = /\b(offer|interview|application|task|review|onboarding|contract|probation|promotion|vacanc|hiring|work|job|career|training|licen[cs]e|hustle|shift)\b/i;
  const recentNotifs = many(
    "SELECT title, body, app, created_at FROM notifications WHERE player_id = ? AND app != 'notice' ORDER BY created_at DESC, rowid DESC LIMIT 10",
    playerId,
  );
  const recentEvents = many(
    "SELECT type, payload, created_at FROM game_events WHERE player_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 10",
    playerId,
  );
  const recentMoney = many(
    "SELECT description, amount, timestamp AS created_at FROM transactions WHERE player_id = ? AND status = 'posted' ORDER BY timestamp DESC, rowid DESC LIMIT 6",
    playerId,
  );
  const taggedRecords: { at: string; text: string; scope: "work" | "private" }[] = [
    ...recentNotifs.map((r) => {
      const app = String(r.app ?? "");
      const scope: "work" | "private" =
        workApps.has(app) || (app === "mail" && workTitle.test(String(r.title))) ? "work" : "private";
      return { at: String(r.created_at), text: `${String(r.title)}: ${String(r.body).slice(0, 90)}`, scope };
    }),
    ...recentEvents.map((r) => {
      const type = String(r.type ?? "");
      const prefix = type.split(".")[0] ?? "";
      const scope: "work" | "private" = workEventPrefixes.has(prefix) ? "work" : "private";
      return {
        at: String(r.created_at),
        text: `${type.replace(/[._]/g, " ")} ${String(r.payload).slice(0, 70)}`,
        scope,
      };
    }),
    ...recentMoney.map((r) => ({
      at: String(r.created_at),
      text: `${String(r.description).slice(0, 60)} (${Number(r.amount) >= 0 ? "+" : "-"}₦${Math.abs(Number(r.amount)).toLocaleString("en-NG")})`,
      scope: "private" as const,
    })),
  ];
  const recentRecords = taggedRecords
    .filter((r) => seesAllRecords || r.scope === "work")
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 6)
    .map((r) => `${r.at.slice(5, 16).replace("T", " ")} ${r.text}`);

  // Every NPC always knows about money the player sent them, whatever their tie.
  expireNpcState(playerId, now);
  const transferRows = many(
    "SELECT amount, purpose, agreed_amount, coverage, created_at FROM npc_transfers WHERE player_id = ? AND npc_id = ? ORDER BY created_at DESC LIMIT 3",
    playerId,
    npc.id,
  );
  const agreementRows = many(
    "SELECT id, title, kind, amount, status, due_at FROM agreements WHERE player_id = ? AND npc_id = ? ORDER BY updated_at DESC LIMIT 8",
    playerId,
    npc.id,
  );
  // Actions already done here, so a follow-up can come from context rather
  // than a script (for example continue eating after a short talk).
  const recentActionRows = many(
    "SELECT label, params, result, executed_at FROM npc_actions WHERE player_id = ? AND npc_id = ? AND channel = ? AND status = 'done' AND executed_at >= ? ORDER BY executed_at DESC LIMIT 4",
    playerId,
    npcKey(npc),
    channelKey,
    addMinutes(now, -24 * 60),
  );
  const inProgressRows = many(
    "SELECT label, started_at, completes_at FROM npc_actions WHERE player_id = ? AND npc_id = ? AND channel = ? AND status = 'in_progress'",
    playerId,
    npcKey(npc),
    channelKey,
  );
  const empNow = activeEmployment(playerId);
  const workplaceId = empNow
    ? ((one("SELECT headquarters FROM companies WHERE id = ?", empNow.company_id)?.headquarters as string | undefined) ?? null)
    : null;

  // Live records the person is expected to know: their own world (adoption
  // home, shop counter) and the household the player shares with close ties.
  const knownFacts: string[] = [];
  const npcRoleText = `${String(npc.role ?? "")} ${String(npc.bio ?? "")}`.toLowerCase();
  const npcPlaceNow = npcLocationAt(viewNpc, now);
  if (
    npcPlaceNow === "hope-harbour-orphanage" ||
    String(npc.location_id ?? "") === "hope-harbour-orphanage" ||
    /orphanage|adoption|children'?s home|nanny|caregiver/.test(npcRoleText)
  ) {
    const adoption = adoptionOverview(playerId);
    if (adoption.adoption) {
      const a = adoption.adoption;
      const child = a.childName
        ? `${String(a.childName)}${a.childAge !== null && a.childAge !== undefined ? ` (age ${String(a.childAge)})` : ""}`
        : "no child matched yet";
      knownFacts.push(
        `Player's adoption case at Hope Harbour: stage "${String(a.stageLabel)}"; child: ${child}` +
          `${a.waitUntil ? `; earliest court date ${String(a.waitUntil).slice(0, 10)}` : ""}` +
          `${a.courtAt ? `; court date ${String(a.courtAt).slice(0, 10)}` : ""}` +
          `${a.approved === true ? "; approved by the court" : a.approved === false ? "; refused by the court" : "; the court has not decided yet"}.` +
          `${a.note ? ` Record note: ${String(a.note)}` : ""}`,
      );
    } else {
      knownFacts.push("Player has no open adoption case at Hope Harbour.");
    }
    if (adoption.past.length > 0) {
      knownFacts.push(
        `Past adoption cases: ${adoption.past
          .map((p: any) => `${String(p.child_name ?? "no child")} - ${Number(p.approved) === 1 ? "approved" : "refused"}`)
          .join("; ")}.`,
      );
    }
  }
  const householdTie = ["spouse", "wife", "husband", "partner", "family", "mother", "father", "sibling"].includes(tieKind);
  if (householdTie) {
    const owned = many("SELECT kind, name FROM player_assets WHERE player_id = ? AND status = 'owned'", playerId);
    const cars = owned.filter((r) => String(r.kind) === "car").map((r) => String(r.name));
    const homes = owned.filter((r) => String(r.kind) === "house").map((r) => String(r.name));
    const others = owned
      .filter((r) => String(r.kind) !== "car" && String(r.kind) !== "house")
      .map((r) => `${String(r.name)} (${String(r.kind)})`);
    knownFacts.push(`Cars the player owns: ${cars.length}${cars.length ? ` (${cars.join(", ")})` : " (none)"}.`);
    knownFacts.push(`Homes the player owns: ${homes.length}${homes.length ? ` (${homes.join(", ")})` : " (none)"}.`);
    if (others.length > 0) knownFacts.push(`Other property the player owns: ${others.join(", ")}.`);
    const bought = many(
      "SELECT payload FROM game_events WHERE player_id = ? AND type = 'commerce.purchase' ORDER BY created_at DESC LIMIT 60",
      playerId,
    )
      .map((r) => {
        try {
          return JSON.parse(String(r.payload)) as Record<string, unknown>;
        } catch {
          return null;
        }
      })
      .filter((p): p is Record<string, unknown> => Boolean(p));
    if (bought.length > 0) {
      const counts = new Map<string, number>();
      for (const b of bought) {
        const cat = String(b.category ?? "items");
        counts.set(cat, (counts.get(cat) ?? 0) + 1);
      }
      knownFacts.push(
        `Items the player bought recently: ${[...counts.entries()]
          .slice(0, 6)
          .map(([k, v]) => `${v} × ${k}`)
          .join(", ")}.`,
      );
    }
  }
  // Shop and salon staff know a customer's visits and spending.
  const bizRows = many("SELECT id, name, centre_id FROM businesses WHERE status = 'active'");
  const vendorPlaces = new Set(
    bizRows
      .filter(
        (b) =>
          npcRoleText.includes(String(b.name).toLowerCase()) ||
          (String(npc.location_id ?? "") === String(b.centre_id) &&
            /shop|assistant|vendor|salon|stylist|cashier|barista|trader|staff|attendant|clerk|waiter|manager|owner|keeper/.test(npcRoleText)),
      )
      .map((b) => String(b.id)),
  );
  if (vendorPlaces.size > 0) {
    const purchases = many(
      "SELECT payload, created_at FROM game_events WHERE player_id = ? AND type = 'commerce.purchase' ORDER BY created_at DESC LIMIT 200",
      playerId,
    )
      .map((r) => {
        try {
          return { ...(JSON.parse(String(r.payload)) as Record<string, unknown>), at: String(r.created_at) };
        } catch {
          return null;
        }
      })
      .filter((r): r is Record<string, unknown> & { at: string } => Boolean(r && vendorPlaces.has(String(r.businessId))));
    if (purchases.length === 0) {
      knownFacts.push("Player has not bought anything from this shop yet. Do not invent a purchase history.");
    } else {
      const total = purchases.reduce((sum, p) => sum + Number(p.total ?? 0), 0);
      const nowMs = Date.parse(now);
      const week = purchases.filter((p) => nowMs - Date.parse(p.at) <= 7 * 86400000);
      const weekTotal = week.reduce((sum, p) => sum + Number(p.total ?? 0), 0);
      const perDay = new Map<string, number>();
      for (const p of purchases) perDay.set(p.at.slice(0, 10), (perDay.get(p.at.slice(0, 10)) ?? 0) + 1);
      const peakDay = Math.max(...perDay.values());
      const spree = peakDay >= 3 || week.length >= 5;
      knownFacts.push(
        `Player's record at this shop: ${purchases.length} purchase${purchases.length === 1 ? "" : "s"}, ${fmtNaira(total)} in total, last visit ${String(purchases[0].at).slice(0, 10)}. ` +
          `In the last 7 game days: ${week.length} purchase${week.length === 1 ? "" : "s"}, ${fmtNaira(weekTotal)}. ` +
          (spree ? `Spending spree noted: up to ${peakDay} purchase${peakDay === 1 ? "" : "s"} in one day.` : "No spending spree yet."),
      );
    }
  }
  // Medical staff know the player's visits to their own facility.
  const npcLocId = String(npc.location_id ?? "");
  const medicalNpc =
    /\b(doctor|nurse|physician|clinician|midwife|pharmacist|surgeon|dentist|paramedic|clinic|hospital|medical|maternity|pharmacy)\b/.test(
      npcRoleText,
    ) || /clinic|hospital|maternity|pharmacy|health/.test(`${npcLocId} ${String(npcPlaceNow ?? "")}`);
  if (medicalNpc) {
    const facilityIds = new Set([npcLocId, String(npcPlaceNow ?? "")].filter(Boolean));
    const facilityNames = [...facilityIds].map((id) => locationName(id).toLowerCase());
    const visits = many(
      "SELECT * FROM hospital_visits WHERE player_id = ? ORDER BY COALESCE(attended_at, scheduled_at) DESC LIMIT 12",
      playerId,
    );
    const mine = visits.filter((v) => {
      const hid = String(v.hospital_id ?? "");
      return facilityIds.has(hid) || facilityNames.some((n) => n && npcRoleText.includes(n));
    });
    if (mine.length === 0) {
      knownFacts.push(`Player has no hospital or clinic visits at ${locationName(npcLocId || String(npcPlaceNow ?? ""))} on record.`);
    } else {
      knownFacts.push(
        `Player's visits at ${locationName(String(mine[0].hospital_id ?? npcLocId))} on record: ` +
          mine
            .slice(0, 5)
            .map((v) => {
              const at = String(v.attended_at ?? v.scheduled_at ?? "").slice(0, 16).replace("T", " ");
              const bits = [
                `${at}: ${String(v.patient_name ?? "patient")}${v.relationship ? ` (${String(v.relationship)})` : ""} - ${String(v.type ?? "visit")} in ${String(v.department ?? "clinic")}`,
                `status ${String(v.status ?? "scheduled")}`,
              ];
              if (v.findings) bits.push(`findings: ${String(v.findings).slice(0, 120)}`);
              if (v.instructions) bits.push(`instructions: ${String(v.instructions).slice(0, 120)}`);
              if (v.follow_up_at) bits.push(`follow-up ${String(v.follow_up_at).slice(0, 10)}`);
              return bits.join("; ");
            })
            .join(" | ") +
          ".",
      );
    }
  }
  // The player's employer and workplace contacts know the job record, performance and tasks.
  const playerCompanyId = employment?.company_id
    ? String(employment.company_id)
    : employment?.company_name
      ? ((one("SELECT id FROM companies WHERE name = ?", employment.company_name)?.id as string | undefined) ?? null)
      : null;
  const workplaceTie = /^(boss|manager|supervisor|employer|line manager|hr|colleague|coworker|workmate)$/.test(tieKind);
  if (playerCompanyId && (String(npc.company_id ?? "") === playerCompanyId || workplaceTie)) {
    const empRow = one(
      `SELECT e.*, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id
       WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('probation','active')
       ORDER BY e.start_date DESC LIMIT 1`,
      playerId,
    );
    if (empRow) {
      const perf = monthlyPerformanceFor(playerId, empRow, now);
      knownFacts.push(
        `Player's work record at ${String(empRow.company_name ?? "the company")}: role "${String(empRow.role)}" in ${String(empRow.department ?? "general")}, status ${String(empRow.status ?? "active")}, monthly performance ${perf}/100, salary ${fmtNaira(Number(empRow.salary ?? 0))} per month.`,
      );
      const reviews = many(
        "SELECT score, outcome, note, created_at FROM performance_reviews WHERE player_id = ? AND employment_id = ? ORDER BY created_at DESC LIMIT 3",
        playerId,
        empRow.id,
      );
      if (reviews.length === 0) {
        knownFacts.push("Player has no performance reviews on record yet.");
      } else {
        knownFacts.push(
          `Player's performance reviews: ${reviews
            .map(
              (r) =>
                `${String(r.created_at).slice(0, 10)} scored ${Number(r.score)}/100, outcome "${String(r.outcome ?? "noted")}"${r.note ? ` (${String(r.note).slice(0, 100)})` : ""}`,
            )
            .join("; ")}.`,
        );
      }
      const tasks = many(
        "SELECT title, status, priority, due_at, score, completed_at FROM work_tasks WHERE player_id = ? AND employment_id = ? ORDER BY COALESCE(completed_at, due_at) DESC LIMIT 30",
        playerId,
        empRow.id,
      );
      const openTasks = tasks.filter((t) => !["done", "rejected", "missed", "cancelled"].includes(String(t.status ?? "")));
      const closedTasks = tasks.filter((t) => ["done", "rejected", "missed"].includes(String(t.status ?? "")));
      knownFacts.push(
        openTasks.length === 0
          ? "Player has no open work tasks on record."
          : `Player's open work tasks (${openTasks.length}): ${openTasks
              .slice(0, 5)
              .map(
                (t) =>
                  `"${String(t.title)}" (${String(t.status ?? "open")}${t.priority && String(t.priority) !== "normal" ? `, ${String(t.priority)} priority` : ""}, due ${String(t.due_at ?? "").slice(0, 10)})`,
              )
              .join("; ")}.`,
      );
      if (closedTasks.length > 0) {
        knownFacts.push(
          `Player's recent closed work tasks: ${closedTasks
            .slice(0, 4)
            .map(
              (t) =>
                `"${String(t.title)}" (${String(t.status ?? "done")}${t.score !== null && t.score !== undefined ? `, score ${Number(t.score)}` : ""}, ${String(t.completed_at ?? t.due_at ?? "").slice(0, 10)})`,
            )
            .join("; ")}.`,
        );
      }
    }
  }
  // Venue keepers know the player's bookings and meetings at their own place.
  const venueRole =
    /\b(manager|manag(e|er|ing)|reception|front desk|booking|chair|clerk|owner|keeper|guide|vendor|assistant|stylist|cashier|barista|attendant|waiter|host)\b/.test(
      npcRoleText,
    );
  const venueLoc = npcLocId || String(npcPlaceNow ?? "");
  if (venueRole && venueLoc) {
    const places = [...new Set([venueLoc, String(npcPlaceNow ?? "")].filter(Boolean))];
    const venueEvents = many(
      `SELECT type, title, start_time, status FROM calendar_events
       WHERE player_id = ? AND type IN ('booking','meeting','contract') AND location_id IN (${places.map(() => "?").join(",")})
       ORDER BY start_time ASC`,
      playerId,
      ...places,
    );
    const nowMs = Date.parse(now);
    const upcoming = venueEvents.filter(
      (e) => String(e.status) === "scheduled" && Date.parse(String(e.start_time)) >= nowMs,
    );
    const cancelledCount = venueEvents.filter((e) => String(e.status) === "cancelled").length;
    knownFacts.push(
      `Player's Calendar at ${locationName(venueLoc)}: ${upcoming.length} upcoming booking${upcoming.length === 1 ? "" : "s"} or meeting${upcoming.length === 1 ? "" : "s"}` +
        (upcoming.length > 0
          ? ` - ${upcoming
              .slice(0, 5)
              .map(
                (e) =>
                  `"${String(e.title)}" (${recordKindText(e.type)}, ${String(e.start_time).slice(0, 10)} ${String(e.start_time).slice(11, 16)})`,
              )
              .join("; ")}`
          : "") +
        `. Cancelled: ${cancelledCount}.`,
    );
  }

  return {
    npc: {
      id: npcKey(npc),
      name: npc.name as string,
      role: npc.role as string,
      company: (company?.name as string) ?? null,
      personality: npc.personality as string,
      bio,
      status: statusParts.join("; "),
      state: stateParts.join("; "),
      knowledge: npc.knowledge_scope as string,
      gender: npcGender,
      // Kemi keeps her own voice flag. Any spouse gets the spouse rules.
      isKemi: npcKey(npc) === "npc-kemi",
    },
    player: {
      name: (character.preferred_name as string) || `${character.first_name} ${character.surname}`,
      role: (employment?.role as string) ?? null,
      company: (employment?.company_name as string) ?? null,
      date: now.slice(0, 10),
      // The AI always reads the player's bars, on any channel.
      vitals: {
        energy: Math.round(Math.max(0, Math.min(100, Number(character.energy ?? 100)))),
        food: Math.round(Math.max(0, Math.min(100, Number(character.food ?? 100)))),
        water: Math.round(Math.max(0, Math.min(100, Number(character.hydration ?? 100)))),
      },
      status: playerStatusParts.join("; "),
    },
    relationship: {
      trust: Number(relationship.trust),
      respect: Number(relationship.respect),
      loyalty: Number(relationship.loyalty),
      affection: Number(relationship.affection),
      fear: Number(relationship.fear),
      rivalry: Number(relationship.rivalry),
    },
    tie: (relationship.kind as string) ?? "colleague",
    tango: tangoStateFor(playerId, npcKey(npc), now),
    romance: romanceContextFor(playerId, npcKey(npc), now),
    moment: (() => {
      const avail = npcAvailability(viewNpc, now);
      return {
        ...momentAt(now, character.location_id, npcLocationAt(viewNpc, now), npcActivityAt(viewNpc, now)),
        busy: avail.busy,
        accommodating: avail.busy && busyAccommodates(playerId, npcKey(npc), now),
      };
    })(),
    channel: channelKey,
    recent: recent.map((m) => ({
      sender: m.sender as string,
      body: `${m.channel === "face_to_face" ? "[in person] " : "[phone] "}${m.body}`,
    })),
    recentRecords,
    knownFacts,
    memories: memories.map((m) => m.summary as string),
    now,
    transfers: transferRows.map((t) => ({
      amount: Number(t.amount),
      purpose: t.purpose ? String(t.purpose) : null,
      agreedAmount: t.agreed_amount === null || t.agreed_amount === undefined ? null : Number(t.agreed_amount),
      coverage: String(t.coverage ?? "none"),
      at: String(t.created_at),
    })),
    agreements: agreementRows.map((a) => ({
      id: String(a.id),
      title: String(a.title),
      kind: String(a.kind ?? "agreement"),
      amount: a.amount === null || a.amount === undefined ? null : Number(a.amount),
      status: String(a.status),
      dueAt: a.due_at ? String(a.due_at) : null,
    })),
    places: LOCATIONS.map((l) => `${l.id} = ${l.name}`),
    home: placeRef(homeLocationFor(playerId)),
    workplace: placeRef(workplaceId),
    menu: localMenuFor(String(character.location_id), now),
    recentActions: recentActionRows.map((row) => {
      const params = actionParams(row.params);
      const info = actionParams(row.result);
      const place = info.locationId ? ` at ${locationName(String(info.locationId))}` : "";
      const actor = params.actor === "both" ? " with you" : "";
      const cost = Number(info.cost ?? 0);
      const paid = cost > 0 ? `, paid ${fmtNaira(cost)}` : "";
      const hoursAgo = Math.max(0, (Date.parse(now) - Date.parse(String(row.executed_at))) / 3600000);
      const age = hoursAgo < 1 ? `${Math.max(1, Math.round(hoursAgo * 60))}m ago` : `${Math.round(hoursAgo)}h ago`;
      return `${String(row.executed_at).slice(5, 16).replace("T", " ")} (${age}): ${String(row.label)}${actor}${place}${paid}`;
    }),
    inProgressActions: inProgressRows.map((row) => {
      const startedAt = String(row.started_at ?? now);
      const completesAt = String(row.completes_at ?? now);
      const elapsed = Math.max(0, Math.round((Date.parse(now) - Date.parse(startedAt)) / 60_000));
      const left = Math.max(0, Math.round((Date.parse(completesAt) - Date.parse(now)) / 60_000));
      return { label: String(row.label), startedAt, completesAt, minutesElapsed: elapsed, minutesLeft: left };
    }),
  };
}

// A short, busy line from a background person. Some of them are rude.
const EXTRA_DISMISSALS = [
  "Sorry, I am working. Not now.",
  "I do not know you. Please move.",
  "No time. Ask someone else.",
  "Are you buying? No? Then let me work.",
  "We are not talking. Have a good day.",
  "This is a busy place. Step aside.",
  "I have a queue. Go away.",
  "Not interested. Move on.",
];

function extraDismissLine(npc: Row): string {
  const seed = npcSeed(String(npc.id));
  return EXTRA_DISMISSALS[seed % EXTRA_DISMISSALS.length];
}

// Chat waits for the AI. When it is down the message stays unanswered and a
// background sweep keeps trying, so no fake reply ever reaches the player.
// The queue lives in the database, so a deploy or restart cannot lose it.
function queuePendingReply(item: { playerId: string; npcId: string; body: string; channel: "phone" | "face_to_face"; createdAt: string }): void {
  try {
    run(
      `INSERT OR IGNORE INTO pending_replies (id, player_id, npc_id, body, channel, created_at, real_created_at, attempts, last_try_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL)`,
      randomUUID(),
      item.playerId,
      item.npcId,
      item.body,
      item.channel,
      item.createdAt,
      item.channel === "face_to_face" ? nowIso() : null,
    );
  } catch (error) {
    console.error("Queue pending reply failed:", error instanceof Error ? error.message : error);
  }
}

const LATE_LINES = [
  "Sorry, the network here is bad. Just seeing this.",
  "I was in a meeting. Only reading this now.",
  "My phone was off all morning. Sorry.",
  "Busy day. I only got to this now.",
  "Network dropped. What did you need?",
];

// In person there is no phone and no network. Apologize for the pause, not the signal.
const LATE_LINES_IN_PERSON = [
  "Sorry, I was held up for a moment. What did you need?",
  "I was called away briefly. Go on.",
  "Sorry, I did not catch that at first. What did you say?",
  "My mind was elsewhere for a moment. What did you need?",
];

/**
 * Try every unanswered message again. The server calls this on a timer. When
 * the AI answers, the reply carries an apology for the wait now and then.
 */
// Shared NPC reply delivery: keeps sendMessage and retryPendingReplies in sync.
function deliverNpcReply(opts: {
  playerId: string;
  npcId: string;
  npc: any;
  relationship: Row;
  channel: "phone" | "face_to_face";
  now: string;
  result: NonNullable<Awaited<ReturnType<typeof generateNpcReply>>>;
  prefix?: string;
  delayed?: boolean;
  waitedMinutes?: number;
  answeredCount?: number;
  deliverAt?: string;
  /** What the player said, so cash flaunting can be checked. */
  playerText?: string;
}): { msgId: string; actionMeta: any } {
  const { playerId, npcId, npc, relationship, channel, now, result } = opts;
  // Cash flaunting does not raise feelings in the three old friends. They are used to it.
  // Shared moments and sweet talk still move them through the normal delta.
  if (opts.playerText && isOldFriend(npcId) && isMoneyFlaunt(opts.playerText)) {
    const d = result.relationshipDelta;
    result.relationshipDelta = {
      ...d,
      trust: Math.min(0, Number(d.trust ?? 0)),
      respect: Math.min(0, Number(d.respect ?? 0)),
      affection: Math.min(0, Number(d.affection ?? 0)),
    };
  }
  const msgId = randomUUID();
  const pendingAction = result.proposedAction
    ? createProposedAction(playerId, npcId, msgId, channel, result.proposedAction, now)
    : null;
  const actionMeta = pendingAction
    ? { ...result.proposedAction, id: pendingAction.id, agreementId: pendingAction.agreement_id }
    : null;
  const meta = JSON.stringify({
    provider: result.provider,
    intent: result.intent,
    proposedAction: actionMeta,
    uncertainty: result.uncertainty,
    fallback: result.provider === "scripted",
    relationshipDelta: result.relationshipDelta,
    ...(opts.delayed
      ? { delayed: true, answered: opts.answeredCount ?? 1, waitedMinutes: opts.waitedMinutes ?? 0 }
      : {}),
  });
  run(
    `INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, meta, channel, deliver_at) VALUES (?, ?, ?, 'npc', ?, ?, ?, ?, ?)`,
    msgId,
    playerId,
    npcId,
    `${opts.prefix ?? ""}${result.dialogue}`,
    now,
    meta,
    channel,
    opts.deliverAt ?? now,
  );
  run(
    "UPDATE messages SET answered_at = ? WHERE player_id = ? AND npc_id = ? AND channel = ? AND sender = 'player' AND answered_at IS NULL",
    now,
    playerId,
    npcId,
    channel,
  );
  consumeRaisedAffairClue(playerId, npcId, result.dialogue, now);
  applyAiRelationshipAndAgreements(playerId, npcId, relationship, result, now);
  offerRepairRoute(playerId, npcId, npc, msgId, channel, now);
  if (result.memoryCandidate) {
    const taggedMemory = `${channel === "face_to_face" ? "[in person] " : "[phone] "}${result.memoryCandidate}`;
    rememberNpc(playerId, npcId, taggedMemory, "conversation", 2, now);
  }
  return { msgId, actionMeta };
}

export async function retryPendingReplies(): Promise<number> {
  if (!aiEnabled) return 0;
  const rows = many("SELECT * FROM pending_replies ORDER BY created_at LIMIT 60");
  if (rows.length === 0) return 0;
  // One reply covers every message sent to the same person while they were away.
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = `${String(row.player_id)}|${String(row.npc_id)}|${String(row.channel ?? "phone")}`;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  let delivered = 0;
  let handled = 0;
  for (const group of groups.values()) {
    if (handled >= 4 || delivered >= 2) break;
    handled += 1;
    const first = group[0];
    const playerId = String(first.player_id);
    const npcId = String(first.npc_id);
    const lastTry = group.reduce((max, row) => Math.max(max, row.last_try_at ? Date.parse(String(row.last_try_at)) : 0), 0);
    if (Date.now() - lastTry < 20_000) continue;
    const rawNpc = one("SELECT * FROM npcs WHERE id = ?", npcId);
    const relationship = one("SELECT * FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
    const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
    const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
    const ids = group.map((row) => String(row.id));
    const npc = rawNpc ? npcForPlayer(rawNpc, playerId) : undefined;
    if (!npc || !relationship || !character || !save) {
      for (const id of ids) run("DELETE FROM pending_replies WHERE id = ?", id);
      continue;
    }
    const now = String(save.now);
    // Do not reply while the person is asleep, at work or in a meeting.
    const availability = npcAvailability(npc, now);
    if (availability.asleep || availability.busy) {
      for (const id of ids) run("UPDATE pending_replies SET last_try_at = ? WHERE id = ?", nowIso(), id);
      continue;
    }
    for (const id of ids) run("UPDATE pending_replies SET last_try_at = ?, attempts = attempts + 1 WHERE id = ?", nowIso(), id);
    try {
      const employment = one(
        `SELECT e.role, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id
         WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('probation','active')
         ORDER BY e.start_date DESC LIMIT 1`,
        playerId,
      );
      const channel = group.every((row) => String(row.channel) === "face_to_face") ? "face_to_face" : "phone";
      const context = dialogueContext(playerId, npc, relationship, character, employment, channel, now);
      const body = group.map((row) => String(row.body)).join("\n");
      const result = await generateNpcReply(context, body);
      if (!result) continue;
      const waitedMinutes = Math.max(0, Math.round((Date.parse(now) - Date.parse(String(first.created_at))) / 60_000));
      const apology = unitSeed(`${npcId}-${String(first.created_at)}`) > 0.5;
      const lateLines = channel === "face_to_face" ? LATE_LINES_IN_PERSON : LATE_LINES;
      const prefix = apology ? `${lateLines[Math.floor(unitSeed(String(first.created_at) + npcId) * lateLines.length)]} ` : "";
      deliverNpcReply({
        playerId,
        npcId,
        npc,
        relationship,
        channel,
        now,
        result,
        prefix,
        delayed: true,
        waitedMinutes,
        answeredCount: group.length,
        deliverAt: now,
        playerText: body,
      });
      for (const id of ids) run("DELETE FROM pending_replies WHERE id = ?", id);
      delivered += 1;
    } catch (error) {
      console.error("Pending reply retry failed:", error instanceof Error ? error.message : error);
    }
  }
  return delivered;
}

export async function sendMessage(playerId: string, npcId: unknown, rawBody: unknown, channel: unknown = "phone") {
  if (typeof npcId !== "string") throw new GameError("Choose a contact.");
  tickPlayerTime(playerId);
  syncNpcSchedules();
  const body = typeof rawBody === "string" ? rawBody.trim() : "";
  if (body.length < 1 || body.length > 500) throw new GameError("Message must be 1-500 characters.");
  const channelKey = channel === "face_to_face" ? "face_to_face" : "phone";

  const rawNpc = one("SELECT * FROM npcs WHERE id = ?", npcId);
  const relationship =
    rawNpc && channelKey === "face_to_face"
      ? ensureNpcRelationship(playerId, npcId)
      : one("SELECT * FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  if (!rawNpc || !relationship) throw new GameError("Contact not found.", 404);
  const npc = npcForPlayer(rawNpc, playerId);
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId)!;
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId)!;
  // Age rules for children: under 3 cannot speak, under 12 have no phone.
  // Age 0 or blank means the record has no age yet. Only known young ages count.
  const npcAge = Number((rawNpc as any).age ?? 0);
  const knownAge = npcAge > 0;
  if (knownAge && npcAge < 3) {
    throw new GameError(`${String(npc.name)} is under 3. A child that young cannot speak yet.`);
  }
  if (channelKey === "phone" && knownAge && npcAge < 12) {
    throw new GameError(`${String(npc.name)} is under 12 and does not have a phone.`);
  }
  // Phone chat needs the number. In-person chat needs the same room and standing.
  if (channelKey === "phone") {
    const closeKinds = ["friend", "partner", "spouse", "family", "mother", "father", "sibling"];
    if (Number(relationship.phone_shared) !== 1 && !closeKinds.includes(String(relationship.kind ?? ""))) {
      throw new GameError("You need their number first. Ask in person, then add it in Contacts.");
    }
  } else {
    const npcPlace = npcLocationAt(npc, save.now as string);
    if (npcPlace !== character.location_id) {
      throw new GameError(
        `${npc.name} is at ${locationName(npcPlace)} now. You are at ${locationName(character.location_id)}. In-person talk needs you both in the same place.`,
      );
    }
    if (npcRank(npc.role) > playerRank(playerId) + 3) {
      throw new GameError(`${npc.name} is too senior to speak with you here.`);
    }
    const bedtime = inPersonBlocked(npc, save.now as string);
    if (bedtime) throw new GameError(bedtime);
  }

  // Background people want nothing from the player. They cut the talk short
  // and never answer a phone message.
  if (Number(npc.extra ?? 0) === 1) {
    const stamp = save.now as string;
    run(
      `INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, channel, deliver_at) VALUES (?, ?, ?, 'player', ?, ?, ?, ?)`,
      randomUUID(),
      playerId,
      npcId,
      body,
      stamp,
      channelKey,
      stamp,
    );
    if (channelKey === "face_to_face") {
      const line = extraDismissLine(npc);
      run(
        `INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, meta, channel, deliver_at) VALUES (?, ?, ?, 'npc', ?, ?, ?, ?, ?)`,
        randomUUID(),
        playerId,
        npcId,
        line,
        stamp,
        JSON.stringify({ provider: "scripted", kind: "dismissal", fallback: true }),
        channelKey,
        stamp,
      );
      return {
        reply: line,
        replyAt: null,
        waiting: false,
        dismissed: true,
        availability: "in a hurry",
        now: stamp,
        fallback: true,
        proposedAction: null,
      };
    }
    return {
      reply: null,
      replyAt: null,
      waiting: true,
      dismissed: true,
      availability: "no answer ever",
      now: stamp,
      fallback: false,
      proposedAction: null,
      aiPending: true,
    };
  }

  const employment = one(
    `SELECT e.role, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id
     WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('probation','active')
     ORDER BY e.start_date DESC LIMIT 1`,
    playerId,
  );
  const now = save.now as string;
  pruneInPersonMessages(playerId, now);
  abandonStaleInPersonTalks(playerId);
  const availability = npcAvailability(npc, now);
  const delay = replyDelayMinutes(npc, availability, now, channelKey);
  const deliverAt = addMinutes(now, delay);

  // Phone chat waits while the person sleeps or works. In person, a busy
  // person still answers, but hurriedly (see the busy prompt in ai.ts).
  if (availability.asleep || (availability.busy && channelKey === "phone")) {
    run(
      `INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, channel, deliver_at) VALUES (?, ?, ?, 'player', ?, ?, ?, ?)`,
      randomUUID(),
      playerId,
      npcId,
      body,
      now,
      channelKey,
      now,
    );
    queuePendingReply({ playerId, npcId, body, channel: channelKey, createdAt: now });
    return {
      reply: null,
      replyAt: null,
      waiting: true,
      availability: availability.label,
      now,
      fallback: false,
      proposedAction: null,
      aiPending: true,
    };
  }

  run(
    `INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, channel, deliver_at) VALUES (?, ?, ?, 'player', ?, ?, ?, ?)`,
    randomUUID(),
    playerId,
    npcId,
    body,
    now,
    channelKey,
    now,
  );

  // The late-night close is part of Kemi's AI prompt, not a fixed script.
  touchRomance(playerId, npcId, now);
  const context = dialogueContext(playerId, npc, relationship, character, employment, channelKey, now);

  // Ask the AI. If it is off or busy the message stays unanswered. A background
  // sweep keeps retrying and the reply lands when the model is free again.
  let ai: Awaited<ReturnType<typeof generateNpcReply>> = null;
  try {
    ai = takeAiBudget(playerId) ? await generateNpcReply(context, body) : null;
  } catch (error) {
    console.error("AI reply failed:", error instanceof Error ? error.message : error);
    ai = null;
  }
  if (!ai) {
    queuePendingReply({ playerId, npcId, body, channel: channelKey, createdAt: now });
    return {
      reply: null,
      replyAt: null,
      waiting: true,
      availability: availability.label,
      now,
      fallback: false,
      proposedAction: null,
      aiPending: true,
    };
  }
  const result = ai;

  const { actionMeta } = deliverNpcReply({
    playerId,
    npcId,
    npc,
    relationship,
    channel: channelKey,
    now,
    result,
    deliverAt,
    playerText: body,
  });

  // The model calibrates the relationship change from what was said; the server applies bounded values.
  // (Relationship and repair route already applied inside deliverNpcReply.)
  const summary = result.memoryCandidate ?? (relationship.summary as string) ?? "";
  if (summary && summary !== String(relationship.summary ?? "")) {
    run(
      "UPDATE relationships SET summary = ? WHERE player_id = ? AND npc_id = ?",
      summary.slice(0, 300),
      playerId,
      npcId,
    );
  }

  const eventId = recordEvent(
    playerId,
    "conversation.npc",
    {
      npcId,
      intent: result.intent,
      provider: result.provider,
      fallback: result.provider === "scripted",
      proposedAction: result.proposedAction,
    },
    result.provider === "ai" ? "ai" : "simulation",
  );
  run(
    `INSERT INTO audit_log (id, player_id, action, detail, created_at)
     VALUES (?, ?, 'message.sent', ?, ?)`,
    randomUUID(),
    playerId,
    JSON.stringify({
      npcId,
      eventId,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      fallback: result.provider === "scripted",
      intent: result.intent,
      safetyFlags: result.safetyFlags,
    }),
    nowIso(),
  );

  return {
    // A person who is asleep or busy answers later. Their line lands when they are online.
    reply: delay <= 3 ? result.dialogue : null,
    replyAt: delay > 3 ? deliverAt : null,
    waiting: delay > 3,
    availability: availability.label,
    now,
    fallback: result.provider === "scripted",
    proposedAction: actionMeta as (ProposedAction & { id?: string; agreementId?: string }) | null,
  };
}

// ---------------------------------------------------------------------------
// Agreements, suggested actions and executable results
// ---------------------------------------------------------------------------

const fmtNaira = (value: number) => `₦${Math.round(value).toLocaleString("en-NG")}`;

function clockText(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

// Short date as DD/MM, e.g. 01/12 for 1 December.
function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function actionParams(raw: unknown): Record<string, unknown> {
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
}

function rememberNpc(playerId: string, npcId: string, summary: string, memoryType: string, importance: number, now: string) {
  const text = summary.replace(/\s+/g, " ").trim().slice(0, 300);
  if (text.length < 4) return;
  const dup = one("SELECT id FROM memories WHERE player_id = ? AND npc_id = ? AND summary = ? LIMIT 1", playerId, npcId, text);
  if (dup) return;
  run(
    `INSERT INTO memories (id, player_id, npc_id, event_id, memory_type, summary, importance, created_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?, ?)`,
    randomUUID(),
    playerId,
    npcId,
    memoryType,
    text,
    importance,
    now,
  );
}

// Intimacy rules (flirting, affection and Tango) live in romance.ts.

/** True when a busy person can spare one short stretch of time in this hour. */
function busyAccommodates(playerId: string, npcId: string, now: string): boolean {
  let hash = 2166136261;
  const text = `busy|${playerId}|${npcId}|${String(now).slice(0, 13)}`;
  for (const ch of text) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash % 100 < 35;
}

/** Expire overdue agreements, stale action buttons and finished NPC visits. */
function expireNpcState(playerId: string, now: string) {
  if (!now) return;
  run(
    "UPDATE agreements SET status = 'expired', updated_at = ? WHERE player_id = ? AND status = 'pending' AND due_at IS NOT NULL AND due_at <= ?",
    now,
    playerId,
    now,
  );
  // Receipts older than two game days move to the archive. The row stays.
  run(
    `UPDATE npc_actions SET archived_at = ?
     WHERE player_id = ? AND archived_at IS NULL AND status IN ('done', 'declined')
       AND executed_at IS NOT NULL AND executed_at < ?`,
    now,
    playerId,
    addMinutes(now, -ACTION_RECEIPT_LIVE_HOURS * 60),
  );
  // A button dies with its agreement, or after a day.
  run(
    `UPDATE npc_actions SET status = 'expired'
     WHERE player_id = ? AND status = 'proposed'
       AND (created_at < ?
         OR (agreement_id IS NOT NULL AND EXISTS (
           SELECT 1 FROM agreements a WHERE a.id = npc_actions.agreement_id AND a.status IN ('expired', 'broken'))))`,
    playerId,
    addMinutes(now, -24 * 60),
  );
  // Only the newest button stays on each thread. Older live proposals are cleared.
  run(
    `UPDATE npc_actions SET status = 'expired'
     WHERE player_id = ? AND status = 'proposed'
       AND EXISTS (
         SELECT 1 FROM npc_actions newer
         WHERE newer.player_id = npc_actions.player_id AND newer.npc_id = npc_actions.npc_id
           AND newer.channel = npc_actions.channel AND newer.status = 'proposed'
           AND (newer.created_at > npc_actions.created_at
             OR (newer.created_at = npc_actions.created_at AND newer.rowid > npc_actions.rowid)))`,
    playerId,
  );
  run("DELETE FROM npc_overrides WHERE player_id = ? AND until < ?", playerId, now);
  // An affair clue is a passing nudge. Drop it after its short life.
  run(
    "DELETE FROM memories WHERE player_id = ? AND memory_type = 'suspicion' AND created_at < ?",
    playerId,
    affairClueCutoff(now),
  );
}

function itemCategoryFor(text: string | null | undefined): string | null {
  const t = String(text ?? "").toLowerCase();
  if (!t) return null;
  if (/drink|beer|wine|cocktail|juice|soda|water|coffee|tea|beverage/.test(t)) return "drinks";
  if (/meal|food|lunch|dinner|breakfast|eat|suya|rice/.test(t)) return "meals";
  if (/snack|popcorn|chips|shawarma|pastry/.test(t)) return "snacks";
  if (/grocer|staple|produce|meat|fish/.test(t)) return "food staples";
  const cleaned = t.trim().slice(0, 40);
  return cleaned.length >= 3 ? cleaned : null;
}

function deriveItemFromText(text: string): string | null {
  const t = text.toLowerCase().replace(/_/g, " ");
  if (/drink|beer|wine|cocktail|coffee|tea|juice|soda/.test(t)) return "drinks";
  if (/lunch|dinner|breakfast|meal|food|eat/.test(t)) return "meals";
  if (/snack|popcorn|shawarma|chips/.test(t)) return "snacks";
  return null;
}

/** Businesses at the place, then in the same community, then in the same district. */
function businessesNear(locationId: string): Row[] {
  const all = many("SELECT * FROM businesses WHERE status = 'active'");
  const location = LOCATIONS.find((l) => l.id === locationId);
  const community = location?.communityId ?? null;
  const district = location?.districtId ?? null;
  const ids = new Set<string>([locationId]);
  for (const l of LOCATIONS) {
    if (community && l.communityId === community) ids.add(l.id);
    if (district && l.districtId === district) ids.add(l.id);
  }
  const direct = all.filter((b) => String(b.centre_id) === locationId);
  const nearby = all.filter((b) => String(b.centre_id) !== locationId && ids.has(String(b.centre_id)));
  return [...direct, ...nearby];
}

function priceForItemAt(locationId: string, itemText: string, now: string): { unit: number; category: string; shop: string } | null {
  const category = itemCategoryFor(itemText);
  if (!category) return null;
  const rows = businessesNear(locationId);
  const cost = storyEffect(now).cost;
  const pick = (biz: Row): number | null => {
    let inventory: any[] = [];
    try {
      inventory = JSON.parse(String(biz.inventory ?? "[]"));
    } catch {
      inventory = [];
    }
    if (!Array.isArray(inventory)) return null;
    let best: number | null = null;
    for (const item of inventory) {
      const cat = String(item?.category ?? "").toLowerCase();
      if (!cat) continue;
      if (cat !== category && !cat.includes(category) && !category.includes(cat)) continue;
      const price = Number(item.price);
      if (Number.isFinite(price) && price > 0 && (best === null || price < best)) best = price;
    }
    return best;
  };
  const open = rows.filter((b) => businessOpen(b, now));
  const ordered: Row[] = [];
  const seen = new Set<string>();
  for (const biz of [
    ...open.filter((b) => String(b.centre_id) === locationId),
    ...open,
    ...rows.filter((b) => String(b.centre_id) === locationId),
    ...rows,
  ]) {
    const id = String(biz.id);
    if (seen.has(id)) continue;
    seen.add(id);
    ordered.push(biz);
  }
  for (const biz of ordered) {
    const price = pick(biz);
    if (price !== null) return { unit: Math.round(price * cost), category, shop: String(biz.name) };
  }
  const base =
    category === "drinks" ? 1000 : category === "meals" ? 3500 : category === "snacks" ? 700 : category === "food staples" ? 3500 : null;
  if (base === null) return null;
  return { unit: Math.round(base * cost), category, shop: "standard city price" };
}

function placeRef(locationId: string | null | undefined): string | null {
  const place = LOCATIONS.find((l) => l.id === locationId);
  return place ? `${place.id} = ${place.name}` : null;
}

function localMenuFor(locationId: string, now: string): string[] {
  const cost = storyEffect(now).cost;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const biz of businessesNear(locationId)) {
    if (!businessOpen(biz, now)) continue;
    let inventory: any[] = [];
    try {
      inventory = JSON.parse(String(biz.inventory ?? "[]"));
    } catch {
      inventory = [];
    }
    if (!Array.isArray(inventory)) continue;
    for (const item of inventory) {
      const price = Number(item?.price);
      const cat = String(item?.category ?? "");
      if (!cat || !Number.isFinite(price) || price <= 0) continue;
      const key = `${cat}|${String(biz.id)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(`${cat} ${fmtNaira(Math.round(price * cost))} at ${String(biz.name)}`);
      if (out.length >= 8) return out;
    }
  }
  return out;
}

interface ResolvedPlan {
  type: string;
  label: string;
  actor: "player" | "both";
  locationId: string;
  moving: boolean;
  durationMinutes: number;
  fare: number;
  item: string | null;
  quantity: number;
  purchaseCost: number;
  transferAmount: number;
  totalCost: number;
  condition: string | null;
  requiresTrust: number | null;
  recordKind: RecordKind | null;
  recordStartAt: string | null;
  recordMinutes: number | null;
  params: Record<string, unknown>;
}

/** Turn a model action into real prices, travel and time. No invented costs. */
function resolveActionPlan(playerId: string, raw: ProposedAction, now: string, currentLocationId: string): ResolvedPlan {
  const actor: "player" | "both" = raw.actor === "both" ? "both" : "player";
  const label = String(raw.label ?? "").replace(/\s+/g, " ").trim().slice(0, 90) || "Do the agreed action";
  const type = String(raw.type ?? "custom").replace(/[^a-z0-9_]/gi, "_").slice(0, 40) || "custom";
  const rawLocation = typeof raw.location_id === "string" && LOCATIONS.some((l) => l.id === raw.location_id) ? raw.location_id : null;
  const here = LOCATIONS.some((l) => l.id === currentLocationId) ? currentLocationId : DEFAULT_HOME;
  const target = rawLocation ?? here;
  const wantsMove = target !== here;
  const actionText = `${type} ${label}`.replace(/_/g, " ").toLowerCase();
  const deliveryOrder =
    /\b(delivery|deliver|courier|dispatch)\b/.test(actionText) || /\border\b[^.]*\bfood\b|\bfood\b[^.]*\border\b/.test(actionText);
  // A walk, a home-cooked meal or another local activity never pays a fare.
  const noFareAction =
    /\b(walk|walking|stroll|strolling|jog|jogging|hike|hiking|sit|rest|relax|browse)\b/.test(actionText) ||
    /\b(cook|cooking|home cooked|home-cooked|home made|home-made|home meal|home food)\b/.test(actionText);
  // A delivery order stays where the player is. The fee covers the drop.
  const moving = wantsMove && !deliveryOrder;
  // A walk together is the only move that stays a timed action.
  const walkTogether =
    moving && actor === "both" && /\b(walk|walking|walks|stroll|strolling|strolls|hike|hiking)\b/.test(actionText);
  const fareBase = (moving && !noFareAction) || deliveryOrder ? transportFare(here, target, now) : 0;
  const fare = ownsPropertyKind(playerId, "car") ? Math.round(fareBase / 2) : fareBase;
  const travelMinutes = moving ? visitMinutes(here, target) : 0;
  // A continuation ("continue eating together") does not charge for the same
  // item again unless the action names a new item on purpose.
  const continuation = /\b(continue|resume|keep|carry on|back to)\b/i.test(`${type.replace(/_/g, " ")} ${label}`);
  const item = raw.item ? String(raw.item).slice(0, 40) : continuation ? null : deriveItemFromText(`${type} ${label}`);
  const priced = item ? priceForItemAt(target, item, now) : null;
  const quantity = Math.max(1, Math.min(20, Math.floor(Number(raw.quantity) || 1)));
  const people = actor === "both" ? 2 : 1;
  const purchaseCost = priced ? priced.unit * people * quantity : 0;
  const amountRaw = Number(raw.amount);
  const transferAmount = !priced && Number.isFinite(amountRaw) && amountRaw > 0 ? Math.min(50_000_000, Math.round(amountRaw)) : 0;
  const totalCost = fare + purchaseCost + transferAmount;
  const rawDurationMinutes = Math.max(0, Math.min(720, Math.round(Number(raw.duration_minutes) || 0)));
  // Heading to a place (go, head, drive, travel, commute) through an action is
  // instant, like tapping the travel button: visitLocation skips the travel
  // time at once. A walk together is the one heading that runs over time.
  const headingMove =
    moving &&
    /\b(go|goes|going|head|heading|heads|drive|driving|drives|travel|travelling|traveling|commute|commuting|return|returning|leave|leaving|walk|walking|walks|stroll|strolling|strolls|hike|hiking|ride|riding|move|moving|come|coming|arrive|arriving)\b/.test(
      actionText,
    );
  const instantMove = headingMove && !walkTogether;
  const durationMinutes = instantMove ? 0 : walkTogether && rawDurationMinutes === 0 ? 30 : rawDurationMinutes;
  const condition = raw.condition ? String(raw.condition).replace(/\s+/g, " ").trim().slice(0, 100) : null;
  const requiresRaw = raw.requires_trust;
  const requiresTrust =
    requiresRaw === null || requiresRaw === undefined || !Number.isFinite(Number(requiresRaw))
      ? null
      : Math.max(0, Math.min(100, Math.round(Number(requiresRaw))));
  // Bookings and meetings sit in the near future. A contract starts now.
  const recordKind = detectRecordKind(type, label);
  const recordMinutes =
    recordKind === "booking"
      ? Math.max(15, Math.round(durationMinutes || 60))
      : recordKind === "meeting"
        ? Math.max(15, Math.round(durationMinutes || 30))
        : recordKind === "contract"
          ? Math.max(0, Math.round(durationMinutes))
          : 0;
  const recordStartAt = recordKind === "booking" || recordKind === "meeting" ? addMinutes(now, 60) : recordKind ? now : null;
  const params: Record<string, unknown> = {
    actor,
    location_id: target,
    location_name: locationName(target),
    duration_minutes: durationMinutes > 0 ? durationMinutes : null,
    item,
    item_category: priced?.category ?? null,
    quantity,
    people,
    unit_price: priced?.unit ?? null,
    shop: priced?.shop ?? null,
    purchase_cost: purchaseCost,
    transfer_amount: transferAmount,
    fare,
    total_cost: totalCost,
    amount: raw.amount ?? null,
    condition,
    requires_trust: requiresTrust,
    record_kind: recordKind,
    record_title: recordKind ? label : null,
    record_start_at: recordStartAt,
    record_minutes: recordKind ? recordMinutes : null,
  };
  return {
    type,
    label,
    actor,
    locationId: target,
    moving,
    durationMinutes,
    fare,
    item,
    quantity,
    purchaseCost,
    transferAmount,
    totalCost,
    condition,
    requiresTrust,
    recordKind,
    recordStartAt,
    recordMinutes: recordKind ? recordMinutes : null,
    params,
  };
}

/** Check the slot the player picked in the approval pop-up. */
function normalizeActionSlot(
  raw: unknown,
  now: string,
  plan: ResolvedPlan,
): { startAt: string; minutes: number } | null {
  if (!raw || typeof raw !== "object") return null;
  if (plan.recordKind !== "booking" && plan.recordKind !== "meeting") return null;
  const obj = raw as Record<string, unknown>;
  const nowMs = Date.parse(now);
  const startMs = typeof obj.startAt === "string" ? Date.parse(obj.startAt) : NaN;
  if (!Number.isFinite(startMs) || !Number.isFinite(nowMs)) return null;
  // The slot must sit in the future, at most 30 game days ahead.
  if (startMs <= nowMs || startMs > nowMs + 30 * 86400000) return null;
  const rawMin = Number(obj.minutes);
  const minutes =
    Number.isFinite(rawMin) && rawMin > 0
      ? Math.max(15, Math.min(480, Math.round(rawMin)))
      : (plan.recordMinutes ?? 60);
  return { startAt: new Date(startMs).toISOString(), minutes };
}

/** Store a new action button and the agreement it carries. Replaces older live buttons on this thread. */
function createProposedAction(
  playerId: string,
  npcId: string,
  messageId: string | null,
  channel: string,
  raw: ProposedAction,
  now: string,
): Row | null {
  // While an attempt is running on this thread, only a continuation of that
  // same action may be offered, and only for the time left on the attempt.
  const running = one(
    "SELECT id, kind, label, completes_at FROM npc_actions WHERE player_id = ? AND npc_id = ? AND channel = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1",
    playerId,
    npcId,
    channel,
  );
  let validUntil: string | null = null;
  if (running) {
    if (
      !continuesSameAction(
        { kind: String(running.kind ?? ""), label: String(running.label ?? "") },
        { type: raw.type, label: raw.label },
      )
    ) {
      return null;
    }
    validUntil = running.completes_at ? String(running.completes_at) : null;
  }
  // A busy person in person can only spare a short stretch of time.
  if (channel === "face_to_face") {
    const npcRow = one("SELECT * FROM npcs WHERE id = ?", npcId);
    if (npcRow && npcAvailability(npcForPlayer(npcRow, playerId), now).busy) {
      const minutes = Number(raw.duration_minutes ?? 0) || 15;
      raw = { ...raw, duration_minutes: Math.min(minutes, 15) };
    }
  }
  const character = one("SELECT location_id FROM characters WHERE player_id = ?", playerId);
  const plan = resolveActionPlan(playerId, raw, now, String(character?.location_id ?? DEFAULT_HOME));
  // One gate for flirting, affection and Tango. A blocked action gets no button.
  if (!intimacyCheck(playerId, npcId, plan.type, plan.label, now, plan.locationId).allowed) return null;
  const old = many(
    "SELECT id, agreement_id FROM npc_actions WHERE player_id = ? AND npc_id = ? AND channel = ? AND status = 'proposed'",
    playerId,
    npcId,
    channel,
  );
  for (const row of old) {
    run("UPDATE npc_actions SET status = 'expired' WHERE id = ?", row.id);
    if (row.agreement_id) {
      run("UPDATE agreements SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'pending'", now, row.agreement_id);
    }
  }
  const actionId = randomUUID();
  const agreementId = randomUUID();
  const initiator = raw.initiator === "player" ? "player" : "npc";
  run(
    `INSERT INTO npc_actions (id, player_id, npc_id, message_id, channel, kind, label, params, status, agreement_id, created_at, initiator)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'proposed', ?, ?, ?)`,
    actionId,
    playerId,
    npcId,
    messageId,
    channel,
    plan.type,
    plan.label,
    JSON.stringify(plan.params),
    agreementId,
    now,
    initiator,
  );
  run(
    `INSERT INTO agreements (id, player_id, npc_id, action_id, title, kind, amount, status, due_at, detail, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
    agreementId,
    playerId,
    npcId,
    actionId,
    plan.label.slice(0, 160),
    plan.transferAmount > 0 && plan.purchaseCost === 0 ? "money" : "agreement",
    plan.totalCost > 0 ? plan.totalCost : null,
    validUntil ?? addMinutes(now, 6 * 60),
    "Proposed in conversation",
    now,
    now,
  );
  return one("SELECT * FROM npc_actions WHERE id = ?", actionId) ?? null;
}

function postNpcMessage(
  playerId: string,
  npcId: string,
  body: string,
  now: string,
  meta: Record<string, unknown>,
  channel: "phone" | "face_to_face",
  deliverAt = now,
): string {
  const id = randomUUID();
  run(
    `INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, meta, channel, deliver_at) VALUES (?, ?, ?, 'npc', ?, ?, ?, ?, ?)`,
    id,
    playerId,
    npcId,
    body.slice(0, 700),
    now,
    JSON.stringify(meta),
    channel,
    deliverAt,
  );
  return id;
}

/** At an all-time-low relationship, the NPC offers one route back: an apology in person. */
function offerRepairRoute(
  playerId: string,
  npcId: string,
  npc: Row,
  messageId: string | null,
  channel: "phone" | "face_to_face",
  now: string,
) {
  if (channel !== "face_to_face") return;
  const rel = one("SELECT trust, respect, loyalty FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npcId);
  if (!rel) return;
  const low = relationshipAllTimeLow({ trust: Number(rel.trust), respect: Number(rel.respect), loyalty: Number(rel.loyalty) });
  if (!low) return;
  const first = String(npc.name).split(" ")[0] || "them";
  createProposedAction(
    playerId,
    npcId,
    messageId,
    channel,
    { type: "repair_apology", label: `Apologise to ${first} and try to rebuild trust`, actor: "player" },
    now,
  );
}

/** Apply the model's bounded bar changes and persist agreements it made or closed. */
function applyAiRelationshipAndAgreements(
  playerId: string,
  npcId: string,
  relationship: Row,
  result: {
    provider: string;
    relationshipDelta: RelationshipDelta;
    newAgreements: NewAgreement[];
    agreementUpdates: AgreementUpdate[];
  },
  now: string,
  applyBars = true,
) {
  if (result.provider !== "ai") return;
  if (applyBars) {
    const d = result.relationshipDelta;
    const next = {
      trust: clamp(Number(relationship.trust) + Number(d.trust || 0)),
      respect: clamp(Number(relationship.respect) + Number(d.respect || 0)),
      loyalty: clamp(Number(relationship.loyalty) + Number(d.loyalty || 0)),
      affection: 0,
      fear: clamp(Number(relationship.fear) + Number(d.fear || 0)),
      rivalry: clamp(Number(relationship.rivalry) + Number(d.rivalry || 0)),
    };
    // Affection uses the shared writer: daily consistency limit, privacy trait
    // and the stage cap (79 other, 89 childhood friend, 100 wife).
    next.affection = applyAffectionChange(playerId, npcId, Number(d.affection || 0), now);
    run(
      `UPDATE relationships SET trust = ?, respect = ?, loyalty = ?, affection = ?, fear = ?, rivalry = ?, updated_at = ?, stage = ?
       WHERE player_id = ? AND npc_id = ?`,
      next.trust,
      next.respect,
      next.loyalty,
      next.affection,
      next.fear,
      next.rivalry,
      now,
      computeRelationshipStage(next.trust, next.affection, next.loyalty, next.fear, relationship.kind as string),
      playerId,
      npcId,
    );
  }
  for (const ag of result.newAgreements ?? []) {
    const dueAt = ag.dueMinutes ? addMinutes(now, ag.dueMinutes) : null;
    run(
      `INSERT INTO agreements (id, player_id, npc_id, action_id, title, kind, amount, status, due_at, detail, created_at, updated_at)
       VALUES (?, ?, ?, NULL, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
      randomUUID(),
      playerId,
      npcId,
      ag.summary.slice(0, 160),
      ag.kind,
      ag.amount,
      dueAt,
      "Noted from conversation",
      now,
      now,
    );
  }
  for (const up of result.agreementUpdates ?? []) {
    const ag = one("SELECT id FROM agreements WHERE id = ? AND player_id = ? AND npc_id = ?", up.id, playerId, npcId);
    if (!ag) continue;
    run(
      "UPDATE agreements SET status = ?, detail = ?, updated_at = ? WHERE id = ?",
      up.status,
      up.note ?? (up.status === "fulfilled" ? "Kept" : "Broken"),
      now,
      ag.id,
    );
  }
}

function advanceWorldClock(playerId: string, fromIso: string, minutes: number): string {
  if (minutes <= 0) return fromIso;
  const to = addMinutes(fromIso, minutes);
  run("UPDATE saves SET now = ?, day = ? WHERE player_id = ?", to, dayOf(to), playerId);
  runDaysBetween(playerId, fromIso, to);
  drainEnergy(playerId, Date.parse(fromIso), Date.parse(to));
  refreshMonthlyPerformance(playerId, undefined, to);
  pruneInPersonMessages(playerId, to);
  return to;
}

/**
 * The player clicked an action button. The click is approval: the server checks
 * the world, charges the real price, moves people, advances the clock, updates
 * the agreement ledger, records a receipt and tells witnesses. A second click
 * returns the same receipt and never charges again.
 */
/**
 * Calendar reminders for bookings, meetings and contracts: one 3 game days
 * before the start, then one 3 hours before. Each reminder fires once.
 */
export function serviceCalendarReminders(playerId: string, now: string): void {
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) return;
  const rows = many(
    "SELECT id, type, title, detail, start_time, reminder_flags FROM calendar_events WHERE player_id = ? AND status = 'scheduled' AND type IN ('booking','meeting','contract') ORDER BY start_time ASC",
    playerId,
  );
  for (const row of rows) {
    const startMs = Date.parse(String(row.start_time));
    if (!Number.isFinite(startMs) || startMs <= nowMs) continue;
    const flags = String(row.reminder_flags ?? "")
      .split(",")
      .filter(Boolean);
    const key = String(row.start_time).slice(0, 16);
    const addFlag = (flag: string) => {
      flags.push(flag);
      run("UPDATE calendar_events SET reminder_flags = ? WHERE id = ?", flags.join(","), row.id);
    };
    const msLeft = startMs - nowMs;
    const dayFlag = `d3@${key}`;
    const hourFlag = `h3@${key}`;
    const when = `${String(row.start_time).slice(0, 10)} at ${clockText(String(row.start_time))}`;
    const kindText = recordKindText(row.type);
    const daySent = flags.includes(dayFlag);
    const hourSent = flags.includes(hourFlag);
    if (!daySent && !hourSent && msLeft <= 3 * 3600000) {
      // Booked inside the last 3 hours: one reminder covers both windows.
      notify(
        playerId,
        "calendar",
        `Reminder: ${String(row.title)}`,
        `${kindText} is coming up soon: ${when}. That is within 3 game days and within 3 game hours of the start. ${String(row.detail ?? "")}`.trim(),
        null,
        { sender: "Calendar", action: "/phone/calendar", calendarEventId: String(row.id), priority: "high" },
      );
      addFlag(dayFlag);
      addFlag(hourFlag);
    } else {
      if (!daySent && msLeft <= 3 * 86400000) {
        notify(
          playerId,
          "calendar",
          `Reminder: ${String(row.title)}`,
          `${kindText} coming up in 3 game days or less: ${when}. ${String(row.detail ?? "")}`.trim(),
          null,
          { sender: "Calendar", action: "/phone/calendar", calendarEventId: String(row.id), priority: "high" },
        );
        addFlag(dayFlag);
      }
      if (!hourSent && msLeft <= 3 * 3600000) {
        notify(
          playerId,
          "calendar",
          `Reminder: ${String(row.title)}`,
          `${kindText} starts within 3 game hours: ${when}. ${String(row.detail ?? "")}`.trim(),
          null,
          { sender: "Calendar", action: "/phone/calendar", calendarEventId: String(row.id), priority: "high" },
        );
        addFlag(hourFlag);
      }
    }
  }
}

/** Move a booking or meeting to a new slot. Reminders start again for the new time. */
export function rescheduleCalendarEvent(playerId: string, rawEventId: unknown, rawSlot: unknown) {
  tickPlayerTime(playerId);
  if (typeof rawEventId !== "string" || rawEventId.length < 4) throw new GameError("Choose an event.");
  const event = one("SELECT * FROM calendar_events WHERE id = ? AND player_id = ?", rawEventId, playerId);
  if (!event) throw new GameError("Event not found.", 404);
  if (event.status !== "scheduled") throw new GameError("This event is no longer scheduled.");
  if (event.type !== "booking" && event.type !== "meeting") {
    throw new GameError("Only a booking or a meeting has a slot to change.");
  }
  const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? nowIso());
  const nowMs = Date.parse(now);
  const slot = rawSlot && typeof rawSlot === "object" ? (rawSlot as Record<string, unknown>) : {};
  const startMs = typeof slot.startAt === "string" ? Date.parse(slot.startAt) : NaN;
  if (!Number.isFinite(startMs) || !Number.isFinite(nowMs)) throw new GameError("Choose a new time.");
  if (startMs <= nowMs) throw new GameError("Choose a time in the future.");
  if (startMs > nowMs + 30 * 86400000) throw new GameError("Choose a time within 30 game days.");
  const startIso = new Date(startMs).toISOString();
  const oldMinutes = Number(/About (\d+) min/.exec(String(event.detail ?? ""))?.[1] ?? 0) || 60;
  const rawMin = Number(slot.minutes);
  const minutes =
    Number.isFinite(rawMin) && rawMin > 0 ? Math.max(15, Math.min(480, Math.round(rawMin))) : oldMinutes;
  let detail = String(event.detail ?? "");
  if (/About \d+ min/.test(detail)) detail = detail.replace(/About \d+ min/, `About ${minutes} min`);
  else detail = detail.replace(/ Reminders come/, ` About ${minutes} min. Reminders come`);
  run(
    "UPDATE calendar_events SET start_time = ?, detail = ?, reminder_flags = '' WHERE id = ? AND status = 'scheduled'",
    startIso,
    detail,
    event.id,
  );
  if (event.source_id) {
    const action = one("SELECT params FROM npc_actions WHERE id = ? AND player_id = ?", event.source_id, playerId);
    if (action) {
      const params = actionParams(action.params);
      params.record_start_at = startIso;
      params.record_minutes = minutes;
      run("UPDATE npc_actions SET params = ? WHERE id = ?", JSON.stringify(params), event.source_id);
    }
  }
  return {
    message: `Moved: ${String(event.title)} to ${startIso.slice(0, 10)} at ${clockText(startIso)}`,
    state: getState(playerId),
  };
}

/** Cancel a calendar event. A linked chat booking is cancelled with it. */
export function cancelCalendarEvent(playerId: string, rawEventId: unknown) {
  tickPlayerTime(playerId);
  if (typeof rawEventId !== "string" || rawEventId.length < 4) throw new GameError("Choose an event.");
  const event = one("SELECT * FROM calendar_events WHERE id = ? AND player_id = ?", rawEventId, playerId);
  if (!event) throw new GameError("Event not found.", 404);
  if (event.status !== "scheduled") throw new GameError("This event is no longer scheduled.");
  if (event.source_id) {
    const action = one("SELECT * FROM npc_actions WHERE id = ? AND player_id = ?", event.source_id, playerId);
    if (action && (action.status === "proposed" || action.status === "in_progress")) {
      try {
        cancelNpcAction(playerId, String(action.id));
      } catch {
        run(
          "UPDATE npc_actions SET status = 'declined', executed_at = ?, receipt = ? WHERE id = ? AND status IN ('proposed','in_progress')",
          String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? nowIso()),
          `Cancelled from Calendar: ${String(event.title)}`,
          action.id,
        );
      }
    }
  }
  run(
    "UPDATE calendar_events SET status = 'cancelled', detail = detail || ? WHERE id = ? AND status = 'scheduled'",
    " (Cancelled from Calendar)",
    event.id,
  );
  return { message: `Cancelled: ${String(event.title)}`, state: getState(playerId) };
}

export function cancelNpcAction(playerId: string, rawActionId: unknown) {
  tickPlayerTime(playerId);
  syncNpcSchedules();
  if (typeof rawActionId !== "string" || rawActionId.length < 4) throw new GameError("Choose an action.");
  const action = one("SELECT * FROM npc_actions WHERE id = ? AND player_id = ?", rawActionId, playerId);
  if (!action) throw new GameError("Action not found.", 404);
  if (action.status !== "proposed" && action.status !== "in_progress") {
    throw new GameError("This action is no longer available.");
  }
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId)!;
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId)!;
  const rawNpc = one("SELECT * FROM npcs WHERE id = ?", action.npc_id);
  if (!rawNpc) throw new GameError("Contact not found.", 404);
  const npc = npcForPlayer(rawNpc, playerId);
  const npcFirst = String(npc.name).split(" ")[0] || "They";
  const playerFirst = String(character.preferred_name || character.first_name || "The player");
  const now = String(save.now);
  const channel: "phone" | "face_to_face" = action.channel === "face_to_face" ? "face_to_face" : "phone";
  const npcId = String(action.npc_id);
  const label = String(action.label);
  // A running action can always be stopped with the cancel x.
  if (action.status === "in_progress") {
    const log = `${playerFirst} stopped: ${label} · ${clockText(now)}`;
    declineNpcAction(playerId, action, {
      now,
      reason: `${playerFirst} stopped it`,
      log,
      resultReason: "player_stopped",
      detail: `${playerFirst} stopped it`,
      channel,
      rememberText: `${channel === "face_to_face" ? "[in person] " : "[phone] "}${shortDate(now)} Stopped: ${label}.`,
    });
    cancelCalendarForAction(playerId, String(action.id), "Stopped by player");
    return { ok: true as const, status: "cancelled" as const, message: `You stopped: ${label}`, state: getState(playerId) };
  }
  if (action.initiator !== "npc") throw new GameError("Only actions the other person suggested can be cancelled this way.");
  run(
    "UPDATE npc_actions SET status = 'declined', executed_at = ?, receipt = ?, result = ? WHERE id = ?",
    now,
    `${playerFirst} declined: ${label} · ${clockText(now)}`,
    JSON.stringify({ ok: false, reason: "player_cancelled" }),
    action.id,
  );
  cancelCalendarForAction(playerId, String(action.id), "Declined by player");
  const agreementId = action.agreement_id ? String(action.agreement_id) : null;
  if (agreementId) run("UPDATE agreements SET status = 'broken', detail = ?, updated_at = ? WHERE id = ?", "Player declined", now, agreementId);
  postNpcMessage(playerId, npcId, `"Fair enough, ${playerFirst}. We will leave it."`, now, { provider: "scripted", kind: "action_cancelled", actionId: action.id }, channel, now);
  rememberNpc(playerId, npcId, `${channel === "face_to_face" ? "[in person] " : "[phone] "}${shortDate(now)} Player declined: ${label}.`, "action", 2, now);
  return { ok: true as const, status: "cancelled" as const, message: `You declined: ${label}`, state: getState(playerId) };
}

export async function executeNpcAction(playerId: string, rawActionId: unknown, rawSlot?: unknown) {
  tickPlayerTime(playerId);
  syncNpcSchedules();
  const clockSave = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  if (clockSave) expireNpcState(playerId, String(clockSave.now));
  if (typeof rawActionId !== "string" || rawActionId.length < 4) throw new GameError("Choose an action.");
  const action = one("SELECT * FROM npc_actions WHERE id = ? AND player_id = ?", rawActionId, playerId);
  if (!action) throw new GameError("Action not found.", 404);
  if (action.status === "done") {
    return {
      ok: true as const,
      status: "duplicate" as const,
      message: String(action.receipt ?? "This action is already done."),
      receipt: String(action.receipt ?? ""),
      duplicate: true,
      moved: false,
      cost: 0,
      together: null,
      locationId: String(one("SELECT location_id FROM characters WHERE player_id = ?", playerId)?.location_id ?? ""),
      state: getState(playerId),
    };
  }
  if (action.status === "in_progress") {
    const params = actionParams(action.params);
    const character = one("SELECT location_id FROM characters WHERE player_id = ?", playerId);
    const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
    const now = String(save?.now ?? "");
    const reason = midActionRefusalReason(playerId, action, now);
    if (reason) {
      const log = `${String(action.label)} stopped: ${reason}`;
      declineNpcAction(playerId, action, { now, reason, log, channel: action.channel === "face_to_face" ? "face_to_face" : "phone" });
      await flushActionRepliesSoon(playerId);
      return {
        ok: false as const,
        status: "refused" as const,
        message: log,
        receipt: log,
        cost: 0,
        moved: false,
        together: null,
        locationId: String(character?.location_id ?? ""),
        state: getState(playerId),
      };
    }
    return {
      ok: true as const,
      status: "in_progress" as const,
      message: `In progress: ${String(action.label)}`,
      receipt: null,
      cost: Number(params.total_cost ?? 0),
      moved: false,
      together: null,
      locationId: String(character?.location_id ?? ""),
      completesAt: action.completes_at ? String(action.completes_at) : null,
      state: getState(playerId),
    };
  }
  if (action.status !== "proposed") throw new GameError("This action is no longer available.");
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  const personal = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  const rawNpc = one("SELECT * FROM npcs WHERE id = ?", action.npc_id);
  const relationship =
    rawNpc && action.channel === "face_to_face"
      ? ensureNpcRelationship(playerId, String(action.npc_id))
      : one("SELECT * FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, action.npc_id);
  if (!save || !character || !personal || !rawNpc || !relationship) throw new GameError("Action not found.", 404);
  const npc = npcForPlayer(rawNpc, playerId);
  const now = String(save.now);
  const npcId = String(action.npc_id);
  const channel: "phone" | "face_to_face" = action.channel === "face_to_face" ? "face_to_face" : "phone";
  const npcFirst = String(npc.name).split(" ")[0] || "They";
  const playerFirst = String(character.preferred_name || character.first_name || "The player");
  const params = actionParams(action.params);
  const actor: "player" | "both" = params.actor === "both" ? "both" : "player";
  const label = String(action.label);
  const condition = params.condition ? String(params.condition) : null;
  const agreementId = action.agreement_id ? String(action.agreement_id) : null;

  const fail = (status: "insufficient" | "refused" | "unavailable", message: string, extra: Record<string, unknown> = {}) => ({
    ok: false as const,
    status,
    message,
    receipt: null as string | null,
    moved: false,
    cost: 0,
    together: null,
    locationId: String(character.location_id),
    state: getState(playerId),
    ...extra,
  });

  if (npc.death_date) {
    run("UPDATE npc_actions SET status = 'declined' WHERE id = ?", action.id);
    if (agreementId) run("UPDATE agreements SET status = 'broken', detail = ?, updated_at = ? WHERE id = ?", "The person is gone", now, agreementId);
    return fail("unavailable", `${npcFirst} is no longer here.`);
  }
  const npcPlaceNow = npcLocationAt(npc, now);
  if (channel === "face_to_face" && actor === "both" && npcPlaceNow !== String(character.location_id)) {
    return fail("unavailable", `${npcFirst} is at ${locationName(npcPlaceNow)} now, not with you.`);
  }
  const availability = npcAvailability(npc, now);
  if (actor === "both" && availability.asleep) {
    return fail("unavailable", `${npcFirst} is asleep now. Try again when they are awake.`);
  }
  if (isIntimateAction(action.kind, label) || isTangoAction(action.kind, label)) {
    const gate = intimacyCheck(
      playerId,
      npcId,
      action.kind,
      label,
      now,
      params.location_id ? String(params.location_id) : String(character.location_id),
    );
    if (!gate.allowed) {
      const reason = gate.reason ?? "Not now.";
      const log = `${npcFirst} refused: ${label} · ${clockText(now)}`;
      const comment = `"${reason}"`;
      run("UPDATE npc_actions SET status = 'declined', executed_at = ?, receipt = ?, result = ? WHERE id = ?", now, log, JSON.stringify({ ok: false, reason: "intimacy", detail: reason }), action.id);
      if (agreementId) run("UPDATE agreements SET status = 'broken', detail = ?, updated_at = ? WHERE id = ?", reason, now, agreementId);
      postNpcMessage(playerId, npcId, comment, now, { provider: "scripted", kind: "action_refused", actionId: action.id }, channel, now);
      return fail("refused", log, { receipt: log });
    }
  }
  const requiresTrust =
    params.requires_trust === null || params.requires_trust === undefined ? null : Number(params.requires_trust);
  if (requiresTrust !== null && Number.isFinite(requiresTrust) && Number(relationship.trust) < requiresTrust) {
    // Log the refusal first, then the NPC gives their spoken comment.
    const log = `${npcFirst} refused: ${label} · ${clockText(now)}`;
    const comment = condition
      ? `"${condition}"`
      : `"Not yet, ${playerFirst}. I do not trust you enough for that."`;
    run(
      "UPDATE npc_actions SET status = 'declined', executed_at = ?, receipt = ?, result = ? WHERE id = ?",
      now,
      log,
      JSON.stringify({ ok: false, reason: "trust", requiresTrust, trust: Number(relationship.trust) }),
      action.id,
    );
    postNpcMessage(playerId, npcId, comment, now, { provider: "scripted", kind: "action_refused", actionId: action.id }, channel, now);
    if (agreementId) run("UPDATE agreements SET status = 'broken', detail = ?, updated_at = ? WHERE id = ?", condition ?? "Trust too low", now, agreementId);
    return fail("refused", log, { requiresTrust, receipt: log });
  }

  // Rock bottom has one way back: a sincere apology in person.
  if (String(action.kind) === "repair_apology") {
    if (npcPlaceNow !== String(character.location_id)) {
      return fail("unavailable", `${npcFirst} is at ${locationName(npcPlaceNow)} now. Find them in person to apologise.`);
    }
    if (availability.asleep) {
      return fail("unavailable", `${npcFirst} is asleep now. Try again when they are awake.`);
    }
    const nextTrust = Math.max(Number(relationship.trust), 25);
    const nextRespect = Math.max(Number(relationship.respect), 22);
    const nextLoyalty = Math.max(Number(relationship.loyalty), 20);
    const nextRivalry = clamp(Number(relationship.rivalry ?? 0) - 15);
    run(
      "UPDATE relationships SET trust = ?, respect = ?, loyalty = ?, rivalry = ?, updated_at = ?, stage = ? WHERE player_id = ? AND npc_id = ?",
      nextTrust,
      nextRespect,
      nextLoyalty,
      nextRivalry,
      now,
      computeRelationshipStage(nextTrust, Number(relationship.affection ?? 0), nextLoyalty, Number(relationship.fear ?? 0), relationship.kind as string),
      playerId,
      npcId,
    );
    const receipt = `Apologised to ${npcFirst} and asked to rebuild trust · ${clockText(now)}`;
    rememberNpc(playerId, npcId, `${channel === "face_to_face" ? "[in person] " : "[phone] "}${shortDate(now)} Apology accepted; rebuild trust.`, "action", 4, now);
    postNpcMessage(
      playerId,
      npcId,
      `${npcFirst} listens. "An apology is a start, ${playerFirst}. I will watch what you do next."`,
      now,
      { provider: "scripted", kind: "repair_accepted", actionId: action.id },
      channel,
      now,
    );
    if (agreementId) {
      run("UPDATE agreements SET status = 'fulfilled', detail = ?, updated_at = ? WHERE id = ?", receipt.slice(0, 200), now, agreementId);
    }
    run(
      "UPDATE npc_actions SET status = 'done', executed_at = ?, receipt = ?, result = ? WHERE id = ?",
      now,
      receipt,
      JSON.stringify({ ok: true, kind: "repair_apology" }),
      action.id,
    );
    recordEvent(playerId, "npc.action", { actionId: action.id, npcId, kind: "repair_apology", label, receipt }, "player_action");
    const state = getState(playerId);
    const relNow = state.relationships.find((r: any) => r.npc_id === npcId);
    return {
      ok: true as const,
      status: "done" as const,
      message: receipt,
      receipt,
      cost: 0,
      balance: ledgerBalance(playerId, String(personal.id)),
      moved: false,
      locationId: String(character.location_id),
      together: Boolean(relNow && relNow.current_location === state.character.location_id),
      state,
    };
  }

  // A relationship at rock bottom refuses to do anything together.
  if (
    actor === "both" &&
    relationshipAllTimeLow({
      trust: Number(relationship.trust),
      respect: Number(relationship.respect),
      loyalty: Number(relationship.loyalty),
    })
  ) {
    const log = `${npcFirst} refused: ${label} · ${clockText(now)}`;
    const comment = `"With you? Not a chance, ${playerFirst}. Do it alone."`;
    run(
      "UPDATE npc_actions SET status = 'declined', executed_at = ?, receipt = ?, result = ? WHERE id = ?",
      now,
      log,
      JSON.stringify({ ok: false, reason: "hostile" }),
      action.id,
    );
    postNpcMessage(playerId, npcId, comment, now, { provider: "scripted", kind: "action_refused", actionId: action.id }, channel, now);
    if (agreementId) run("UPDATE agreements SET status = 'broken', detail = ?, updated_at = ? WHERE id = ?", "Refused to cooperate", now, agreementId);
    return fail("refused", log, { receipt: log });
  }

  // Recompute the real cost at the click, so the current place, price and transport apply.
  const rawPlan: ProposedAction = { ...(params as ProposedAction), type: String(action.kind), label, initiator: (action.initiator === "player" ? "player" : "npc") };
  const plan = resolveActionPlan(playerId, rawPlan, now, String(character.location_id));
  // The player can pick a different slot and length in the approval pop-up.
  const slot = normalizeActionSlot(rawSlot, now, plan);
  if (slot) {
    plan.recordStartAt = slot.startAt;
    plan.recordMinutes = slot.minutes;
    plan.params.record_start_at = slot.startAt;
    plan.params.record_minutes = slot.minutes;
    run("UPDATE npc_actions SET params = ? WHERE id = ?", JSON.stringify(plan.params), action.id);
  }
  const balanceBefore = ledgerBalance(playerId, String(personal.id));

  if (plan.totalCost > 0 && balanceBefore < plan.totalCost) {
    const shortfall = Math.round(plan.totalCost - balanceBefore);
    const line = `${npcFirst} looks at the total. "That comes to ${fmtNaira(plan.totalCost)} and you have ${fmtNaira(balanceBefore)}. You are ${fmtNaira(shortfall)} short. I will wait until you have it."`;
    postNpcMessage(playerId, npcId, line, now, { provider: "scripted", kind: "action_insufficient", actionId: action.id, shortfall, cost: plan.totalCost }, channel, now);
    run(
      "UPDATE npc_actions SET status = 'declined', executed_at = ?, result = ? WHERE id = ?",
      now,
      JSON.stringify({ ok: false, reason: "insufficient", cost: plan.totalCost, balance: balanceBefore, shortfall }),
      action.id,
    );
    if (agreementId) run("UPDATE agreements SET status = 'expired', detail = ?, updated_at = ? WHERE id = ?", `Player was ${fmtNaira(shortfall)} short`, now, agreementId);
    // A fresh button waits for the player to get the money. The old one can never be charged.
    createProposedAction(playerId, npcId, null, channel, rawPlan, now);
    return fail(
      "insufficient",
      `You are ${fmtNaira(shortfall)} short for "${label}". It costs ${fmtNaira(plan.totalCost)} and you have ${fmtNaira(balanceBefore)}.`,
      { shortfall, cost: plan.totalCost, balance: balanceBefore },
    );
  }

  // Only one attempt runs at a time on a thread. A continuation of the running
  // action folds into it, so no second attempt starts and no extra reply comes.
  const running = one(
    "SELECT * FROM npc_actions WHERE player_id = ? AND npc_id = ? AND channel = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1",
    playerId,
    npcId,
    channel,
  );
  if (running) {
    const continues =
      plan.totalCost === 0 &&
      !plan.moving &&
      continuesSameAction(
        { kind: String(running.kind ?? ""), label: String(running.label ?? "") },
        { type: plan.type, label: plan.label },
      );
    if (!continues) return fail("unavailable", `Finish or stop "${String(running.label)}" first.`);
    // The continuation stays inside the original time bracket. It never adds
    // its minutes on top of the attempt.
    const runningEnd = running.completes_at ? String(running.completes_at) : now;
    const newEnd =
      Date.parse(runningEnd) > Date.parse(now) ? runningEnd : addMinutes(now, Math.max(1, plan.durationMinutes));
    run("UPDATE npc_actions SET completes_at = ? WHERE id = ?", newEnd, running.id);
    run(
      "UPDATE npc_actions SET status = 'done', executed_at = ?, receipt = NULL, result = ? WHERE id = ?",
      now,
      JSON.stringify({ ok: true, kind: "continuation", mergedInto: String(running.id) }),
      action.id,
    );
    if (agreementId) {
      run(
        "UPDATE agreements SET status = 'fulfilled', detail = ?, updated_at = ? WHERE id = ?",
        "Continued the running action",
        now,
        agreementId,
      );
    }
    rememberNpc(
      playerId,
      npcId,
      `${channel === "face_to_face" ? "[in person] " : "[phone] "}${shortDate(now)} Continued: ${label}.`,
      "action",
      3,
      now,
    );
    return {
      ok: true as const,
      status: "in_progress" as const,
      message: `Continuing: ${label}`,
      receipt: null,
      cost: 0,
      moved: false,
      together: null,
      locationId: String(character.location_id),
      completesAt: newEnd,
      state: getState(playerId),
    };
  }

  // Actions with a duration do not run at once. They stay in progress and
  // finish when the game clock reaches their end time, so the player can talk
  // while they run.
  if (plan.durationMinutes > 0) {
    const completesAt = addMinutes(now, plan.durationMinutes);
    run(
      "UPDATE npc_actions SET status = 'in_progress', started_at = ?, completes_at = ?, plan = ? WHERE id = ?",
      now,
      completesAt,
      JSON.stringify(plan),
      action.id,
    );
    if (isTangoAction(plan.type, plan.label)) recordTango(playerId, npcId, now);
    // A booking or meeting sits at the agreed venue from the start, not at the
    // place where the player clicked approve.
    const venueForRecord = plan.recordKind === "booking" || plan.recordKind === "meeting" ? plan.locationId : String(character.location_id);
    syncActionCalendar(playerId, action, plan, now, String(npc.name), venueForRecord);
    return {
      ok: true as const,
      status: "in_progress" as const,
      message: `Started: ${label}`,
      receipt: null,
      cost: plan.totalCost,
      moved: false,
      together: null,
      locationId: String(character.location_id),
      completesAt,
      state: getState(playerId),
    };
  }

  const result = finalizeNpcAction(playerId, action, now, plan);
  await flushActionRepliesSoon(playerId);
  result.state = getState(playerId);
  return result;
}


// A stray clue Kemi may notice after the player was with another woman. Only
// some affairs leak, never all, and never two clues close together. Each clue
// is a one-time nudge: it fades after Kemi raises it or after two game days.
const AFFAIR_CLUE_TTL_HOURS = 48;
const AFFAIR_CLUES: { text: string; pattern: RegExp }[] = [
  { text: "I smell perfume", pattern: /\bperfume|\b(cologne|scent)\b/i },
  { text: "I saw women's things in your car", pattern: /\bwomen'?s?\b|\bwoman'?s\b|\blady'?s\b/i },
  { text: "There is lipstick on your collar", pattern: /\blipstick\b|\bcollar\b/i },
  { text: "A woman's scarf was in your bag", pattern: /\bscarf\b/i },
  { text: "A woman's earring fell out of your jacket", pattern: /\bearring\b/i },
  { text: "Your phone kept lighting up with a woman's name", pattern: /\bphone\b.{0,40}\b(name|woman|women|light)\b|\bwoman'?s name\b/i },
];

function affairClueCutoff(now: string): string {
  return new Date(Date.parse(now) - AFFAIR_CLUE_TTL_HOURS * 3600_000).toISOString();
}

/** The current partner or spouse who may notice a clue. Dating is hidden until then. */
function affairWatcher(playerId: string): string | null {
  const row = one(
    "SELECT npc_id FROM courtships WHERE player_id = ? AND stage IN ('married','engaged','dating') ORDER BY CASE stage WHEN 'married' THEN 0 WHEN 'engaged' THEN 1 ELSE 2 END, started_at ASC LIMIT 1",
    playerId,
  );
  return row ? String(row.npc_id) : null;
}

function maybeLeakAffairToKemi(playerId: string, npcId: string, npc: Row, label: string, now: string) {
  const watcher = affairWatcher(playerId);
  if (!watcher || npcId === watcher) return;
  if (String(npc.gender ?? "") !== "female") return;
  const romantic = /\b(intimate|intimacy|romance|romantic|kiss|kisses|kissing|flirt|flirting|cuddle|cuddling|massage|date|dinner date|affair|night together|bed|tango|tangos|tangoing|sex)\b/i.test(label);
  if (!romantic) return;
  if (Math.random() > 0.35) return;
  const recent = one(
    "SELECT id FROM memories WHERE player_id = ? AND npc_id = ? AND memory_type = 'suspicion' AND created_at >= ? LIMIT 1",
    playerId,
    watcher,
    addDays(now, -3),
  );
  if (recent) return;
  const clue = AFFAIR_CLUES[Math.floor(Math.random() * AFFAIR_CLUES.length)];
  rememberNpc(
    playerId,
    watcher,
    `Clue you noticed on ${shortDate(now)}: ${clue.text}. Mention it once in your own words and ask about it.`,
    "suspicion",
    7,
    now,
  );
}

/** Remove the one-time clue once the partner or spouse has raised it in a reply. */
function consumeRaisedAffairClue(playerId: string, npcId: string, dialogue: string, now: string): void {
  if (npcId !== affairWatcher(playerId)) return;
  const rows = many(
    "SELECT id, summary, created_at FROM memories WHERE player_id = ? AND npc_id = ? AND memory_type = 'suspicion'",
    playerId,
    npcId,
  );
  for (const row of rows) {
    const summary = String(row.summary ?? "");
    if (String(row.created_at ?? "") < affairClueCutoff(now)) {
      run("DELETE FROM memories WHERE id = ?", row.id);
      continue;
    }
    const clue = AFFAIR_CLUES.find((c) => summary.includes(c.text));
    if (clue && clue.pattern.test(dialogue)) run("DELETE FROM memories WHERE id = ?", row.id);
  }
}

function midActionRefusalReason(playerId: string, action: any, now: string): string | null {
  const params = actionParams(action.params);
  const actor: "player" | "both" = params.actor === "both" ? "both" : "player";
  const rawNpc = one("SELECT * FROM npcs WHERE id = ?", action.npc_id);
  const relationship = one("SELECT * FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, action.npc_id);
  const character = one("SELECT location_id FROM characters WHERE player_id = ?", playerId);
  if (!rawNpc || !relationship || !character) return "They are no longer here.";
  const npc = npcForPlayer(rawNpc, playerId);
  const npcFirst = String(npc.name).split(" ")[0] || "They";
  if (npc.death_date) return `${npcFirst} is no longer here.`;
  const requiresTrust =
    params.requires_trust === null || params.requires_trust === undefined ? null : Number(params.requires_trust);
  if (requiresTrust !== null && Number.isFinite(requiresTrust) && Number(relationship.trust) < requiresTrust) {
    return `${npcFirst} no longer trusts you enough for this.`;
  }
  if (isIntimateAction(action.kind, action.label) || isTangoAction(action.kind, action.label)) {
    const gate = intimacyCheck(playerId, String(action.npc_id), action.kind, action.label, now, params.location_id ? String(params.location_id) : String(character.location_id));
    if (!gate.allowed) return gate.reason ?? `${npcFirst} is not ready for that right now.`;
  }
  if (actor === "both" && relationshipAllTimeLow({ trust: Number(relationship.trust), respect: Number(relationship.respect), loyalty: Number(relationship.loyalty) })) {
    return `${npcFirst} wants nothing to do with you now.`;
  }
  if (actor === "both") {
    const availability = npcAvailability(npc, now);
    if (availability.asleep) return `${npcFirst} is asleep now.`;
    const channel: "phone" | "face_to_face" = action.channel === "face_to_face" ? "face_to_face" : "phone";
    if (channel === "face_to_face" && npcLocationAt(npc, now) !== String(character.location_id)) {
      return `${npcFirst} is no longer with you.`;
    }
  }
  const plan = action.plan ? (typeof action.plan === "string" ? JSON.parse(action.plan) : action.plan) : null;
  const cost = Number(plan?.totalCost ?? params.total_cost ?? 0);
  if (cost > 0) {
    const personal = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
    if (personal) {
      const bal = ledgerBalance(playerId, String(personal.id));
      if (bal < cost) return `${npcFirst} stops: you are short of funds.`;
    }
  }
  return null;
}

/** Mark an in-progress NPC action as declined and queue a refused reply. Shared by execute, complete, finalize and visitLocation so the refusal bookkeeping stays in sync. */
function declineNpcAction(playerId: string, action: any, opts: {
  now: string;
  reason: string;
  log: string;
  resultReason?: string;
  detail?: string | null;
  channel?: "phone" | "face_to_face";
  rememberText?: string | null;
}) {
  const channel = opts.channel ?? (action.channel === "face_to_face" ? "face_to_face" : "phone");
  const resultReason = opts.resultReason ?? "refused_mid_action";
  const detail = opts.detail ?? opts.reason;
  run(
    "UPDATE npc_actions SET status = 'declined', executed_at = ?, receipt = ?, result = ? WHERE id = ?",
    opts.now,
    opts.log,
    JSON.stringify({ ok: false, reason: resultReason, detail }),
    action.id,
  );
  const agreementId = action.agreement_id ? String(action.agreement_id) : null;
  if (agreementId) run("UPDATE agreements SET status = 'broken', detail = ?, updated_at = ? WHERE id = ?", opts.reason, opts.now, agreementId);
  cancelCalendarForAction(playerId, String(action.id), "Cancelled");
  if (opts.rememberText) rememberNpc(playerId, String(action.npc_id), opts.rememberText, "action", 3, opts.now);
  queueActionReply(playerId, String(action.npc_id), String(action.id), channel, "refused", String(action.label), null, detail);
}

/** Queue an NPC reply that reacts to a finished or refused action. */
function queueActionReply(
  playerId: string,
  npcId: string,
  actionId: string,
  channel: "phone" | "face_to_face",
  kind: "done" | "refused",
  label: string,
  receipt: string | null,
  detail: string | null,
) {
  const existing = one(
    "SELECT id FROM pending_action_replies WHERE action_id = ? AND done_at IS NULL",
    actionId,
  );
  if (existing) return;
  run(
    `INSERT INTO pending_action_replies (id, player_id, npc_id, action_id, channel, kind, label, receipt, detail, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    playerId,
    npcId,
    actionId,
    channel,
    kind,
    label,
    receipt,
    detail,
    nowIso(),
  );
}

const RECORD_KIND_LABEL: Record<string, string> = { booking: "Booking", meeting: "Meeting", contract: "Contract" };

function recordKindText(kind: unknown): string {
  return RECORD_KIND_LABEL[String(kind ?? "")] ?? "";
}

/** Add or update the calendar entry for a booking, meeting or contract action. */
function syncActionCalendar(
  playerId: string,
  action: any,
  plan: any,
  at: string,
  npcName: string,
  destLocation: string,
): void {
  const params = actionParams(action.params);
  const kind = String(plan?.recordKind ?? params.record_kind ?? "");
  if (!kind) return;
  const title = `${String(action.label)}${npcName ? ` - ${npcName}` : ""}`;
  let startAt = String(plan?.recordStartAt ?? params.record_start_at ?? at);
  // Travel can push the clock past a slot planned before the move. Keep a
  // booking or meeting one hour ahead of the moment it lands in the records.
  if (
    (kind === "booking" || kind === "meeting") &&
    (!Number.isFinite(Date.parse(startAt)) || Date.parse(startAt) <= Date.parse(at))
  ) {
    startAt = addMinutes(at, 60);
  }
  const minutes = Number(plan?.recordMinutes ?? params.record_minutes ?? 0) || 0;
  const detail =
    `${recordKindText(kind)} with ${npcName} at ${locationName(destLocation)}.` +
    `${minutes > 0 ? ` About ${minutes} min.` : ""} Reminders come 3 game days before and 3 hours before.`;
  const existing = one("SELECT id FROM calendar_events WHERE player_id = ? AND source_id = ?", playerId, action.id);
  if (existing) {
    run(
      "UPDATE calendar_events SET type = ?, title = ?, detail = ?, start_time = ?, location_id = ? WHERE id = ? AND status = 'scheduled'",
      kind,
      title,
      detail,
      startAt,
      destLocation,
      existing.id,
    );
  } else {
    run(
      `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status, source_id, reminder_flags)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 'scheduled', ?, '')`,
      randomUUID(),
      playerId,
      kind,
      title,
      detail,
      startAt,
      destLocation,
      action.id,
    );
  }
}

/** Cancel the calendar entry linked to a chat action. */
function cancelCalendarForAction(playerId: string, actionId: string, note = "Cancelled"): void {
  run(
    "UPDATE calendar_events SET status = 'cancelled', detail = detail || ? WHERE player_id = ? AND source_id = ? AND status = 'scheduled'",
    ` (${note})`,
    playerId,
    actionId,
  );
}

/** Deliver queued action replies. Returns the number delivered. */
export async function flushPendingActionReplies(playerId?: string): Promise<number> {
  const rows = playerId
    ? many("SELECT * FROM pending_action_replies WHERE player_id = ? AND done_at IS NULL ORDER BY created_at", playerId)
    : many("SELECT * FROM pending_action_replies WHERE done_at IS NULL ORDER BY created_at LIMIT 20");
  if (rows.length === 0) return 0;
  // One reply covers every finished action on the same thread at the same time.
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = `${String(row.player_id)}|${String(row.npc_id)}|${String(row.channel ?? "phone")}`;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  let delivered = 0;
  for (const group of groups.values()) {
    // Claim every row so a concurrent flush cannot process the group twice.
    const claimNow = nowIso();
    const claimed: Row[] = [];
    for (const row of group) {
      const claimResult = run(
        "UPDATE pending_action_replies SET claimed_at = ? WHERE id = ? AND done_at IS NULL AND (claimed_at IS NULL OR claimed_at < ?)",
        claimNow,
        row.id,
        new Date(Date.now() - 2 * 60_000).toISOString(),
      );
      if (claimResult && (claimResult as any).changes > 0) claimed.push(row);
    }
    if (claimed.length === 0) continue;
    const release = () => {
      for (const row of claimed) run("UPDATE pending_action_replies SET claimed_at = NULL WHERE id = ?", row.id);
    };
    const first = claimed[0];
    const pid = String(first.player_id);
    const npcId = String(first.npc_id);
    const actionId = first.action_id ? String(first.action_id) : null;
    const channel: "phone" | "face_to_face" = first.channel === "face_to_face" ? "face_to_face" : "phone";
    const rawNpc = one("SELECT * FROM npcs WHERE id = ?", npcId);
    const relationship = one("SELECT * FROM relationships WHERE player_id = ? AND npc_id = ?", pid, npcId);
    const character = one("SELECT * FROM characters WHERE player_id = ?", pid);
    const save = one("SELECT now FROM saves WHERE player_id = ?", pid);
    if (!rawNpc || !relationship || !character || !save) {
      for (const row of claimed) run("UPDATE pending_action_replies SET done_at = ? WHERE id = ?", nowIso(), row.id);
      continue;
    }
    const npc = npcForPlayer(rawNpc, pid);
    const employment = one(
      `SELECT e.role, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id
       WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('probation','active')
       ORDER BY e.start_date DESC LIMIT 1`,
      pid,
    );
    const now = String(save.now);
    const context = dialogueContext(pid, npc, relationship, character, employment, channel, now);
    const items = claimed.map((row) => {
      // Tell the NPC how long the action took, so the follow-up fits its time.
      let minutes: number | null = null;
      if (row.action_id) {
        const a = one("SELECT started_at, completes_at FROM npc_actions WHERE id = ?", row.action_id);
        if (a && a.started_at && a.completes_at) {
          minutes = Math.max(
            1,
            Math.round((Date.parse(String(a.completes_at)) - Date.parse(String(a.started_at))) / 60_000),
          );
        }
      }
      return {
        label: String(row.label ?? ""),
        receipt: row.receipt ? String(row.receipt) : null,
        kind: (row.kind === "refused" ? "refused" : "done") as "done" | "refused",
        reason: row.detail ? String(row.detail) : null,
        minutes,
      };
    });
    context.justFinishedAction = items[0];
    context.alsoFinishedActions = items.slice(1);
    const npcFirst = String(npc.name).split(" ")[0] || "They";
    const describe = (item: (typeof items)[number]) =>
      item.kind === "refused"
        ? `We had to stop: ${item.label}. ${item.reason ?? ""}`.trim()
        : `We just finished: ${item.label}${item.minutes ? ` after about ${item.minutes} min` : ""}. ${item.receipt ?? ""}`.trim();
    if (!aiEnabled) {
      // AI is off. Post one short scripted line so the player sees the result,
      // but keep the row pending. When AI is back, the follow-up reply and its
      // suggested action follow from the same queued row.
      const unscripted = claimed.filter((row) => !row.scripted_at);
      if (unscripted.length > 0) {
        const line = items
          .map((item) =>
            item.kind === "refused"
              ? `${npcFirst}: Let us leave it there. ${item.reason ?? ""}`.trim()
              : `${npcFirst}: ${item.label} is done. ${item.receipt ?? ""}`.trim(),
          )
          .join(" ");
        postNpcMessage(
          pid,
          npcId,
          line,
          now,
          {
            provider: "scripted",
            kind: items.some((item) => item.kind === "refused") ? "action_refused" : "action_done",
            actionId: actionId ?? undefined,
          },
          channel,
          now,
        );
        for (const row of unscripted) run("UPDATE pending_action_replies SET scripted_at = ? WHERE id = ?", nowIso(), row.id);
      }
      release();
      continue;
    }
    if (!takeAiBudget(pid)) {
      release();
      continue;
    }
    const body =
      items.length > 1
        ? `${items.map(describe).join(" ")} React to all of these together in ONE short follow-up reply, not one reply per action.`
        : `${describe(items[0])} ${items[0].kind === "refused" ? "React to that now." : "React to how it went in your own words."}`;
    let result = null;
    try {
      result = await generateNpcReply(context, body);
    } catch (error) {
      console.error("Action reply failed:", error instanceof Error ? error.message : error);
      result = null;
    }
    if (!result) {
      release();
      continue;
    }
    deliverNpcReply({ playerId: pid, npcId, npc, relationship, channel, now, result, deliverAt: now });
    for (const row of claimed) run("UPDATE pending_action_replies SET done_at = ? WHERE id = ?", now, row.id);
    delivered += 1;
  }
  return delivered;
}

/**
 * Deliver action follow-ups without holding up the action response. When the AI
 * is slow or down, the background sweep delivers the reply and its suggested
 * action when the model is back.
 */
async function flushActionRepliesSoon(playerId: string, waitMs = 6000): Promise<void> {
  const job = flushPendingActionReplies(playerId)
    .then(() => undefined)
    .catch((error) => console.error("Action reply flush failed:", error instanceof Error ? error.message : error));
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    job,
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, waitMs);
      (timer as { unref?: () => void }).unref?.();
    }),
  ]);
  if (timer) clearTimeout(timer);
}

/** Finish an action that is in progress. Uses the scheduled end time. */
export function finalizeNpcAction(playerId: string, action: any, completionTime: string, plan: any) {
  const save = one("SELECT * FROM saves WHERE player_id = ?", playerId);
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  const personal = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  const rawNpc = one("SELECT * FROM npcs WHERE id = ?", action.npc_id);
  const relationship =
    rawNpc && action.channel === "face_to_face"
      ? ensureNpcRelationship(playerId, String(action.npc_id))
      : one("SELECT * FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, action.npc_id);
  if (!save || !character || !personal || !rawNpc || !relationship) throw new GameError("Action not found.", 404);
  const npc = npcForPlayer(rawNpc, playerId);
  const now = completionTime;
  const npcId = String(action.npc_id);
  const channel: "phone" | "face_to_face" = action.channel === "face_to_face" ? "face_to_face" : "phone";
  const npcFirst = String(npc.name).split(" ")[0] || "They";
  const playerFirst = String(character.preferred_name || character.first_name || "The player");
  const params = actionParams(action.params);
  const actor: "player" | "both" = params.actor === "both" ? "both" : "player";
  const label = String(action.label);
  const condition = params.condition ? String(params.condition) : null;
  const agreementId = action.agreement_id ? String(action.agreement_id) : null;
  let spoke = false;

  const wasInProgress = Boolean(action.completes_at || action.started_at);

  // Mid-action refusal: conditions may have changed while it ran.
  if (wasInProgress) {
    const refusalReason = midActionRefusalReason(playerId, action, String(save.now ?? completionTime));
    if (refusalReason) {
      const log = `${npcFirst} stopped: ${label} · ${clockText(completionTime)}`;
      declineNpcAction(playerId, action, {
        now: completionTime,
        reason: refusalReason,
        log,
        rememberText: `${channel === "face_to_face" ? "[in person] " : "[phone] "}${shortDate(completionTime)} Stopped: ${label}. ${refusalReason}`,
      });
      const state = getState(playerId);
      const relNow = state.relationships.find((r: any) => r.npc_id === npcId);
      return {
        ok: false as const,
        status: "refused" as const,
        message: log,
        receipt: log,
        cost: 0,
        moved: false,
        locationId: String(character.location_id),
        together: Boolean(relNow && relNow.current_location === state.character.location_id),
        state,
      };
    }
  }

  // Use the stored plan's values, but do not advance the clock again.
  const finalPlan = { ...plan, durationMinutes: 0 };

  const fromLocation = String(character.location_id);
  let clock = now;
  if (finalPlan.moving) {
    try {
      visitLocation(playerId, finalPlan.locationId);
    } catch (error) {
      if (error instanceof GameError) throw error;
      throw error;
    }
    clock = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? clock);
  }
  if (finalPlan.purchaseCost > 0) {
    postTransaction({
      playerId,
      accountId: String(personal.id),
      amount: -finalPlan.purchaseCost,
      type: "npc_action",
      description: `${label} - ${npc.name}`,
      reference: `act-${String(action.id).slice(0, 8)}-buy`,
      idempotencyKey: `npc-action-${String(action.id)}-buy`,
      timestamp: clock,
    });
  } else if (finalPlan.transferAmount > 0) {
    postTransaction({
      playerId,
      accountId: String(personal.id),
      amount: -finalPlan.transferAmount,
      type: /gift/i.test(String(action.kind)) ? "gift" : "transfer_out",
      description: `${label} - ${npc.name}`,
      reference: `act-${String(action.id).slice(0, 8)}-pay`,
      idempotencyKey: `npc-action-${String(action.id)}-pay`,
      timestamp: clock,
    });
    if (npcId === spouseNpcId(playerId)) run("UPDATE kemi_accounts SET balance = balance + ? WHERE player_id = ?", finalPlan.transferAmount, playerId);
    rememberNpc(
      playerId,
      npcId,
      `${channel === "face_to_face" ? "[in person] " : "[phone] "}${shortDate(clock)} Sent ${fmtNaira(finalPlan.transferAmount)}. Purpose: ${label}.`,
      "money",
      4,
      clock,
    );
    postNpcMessage(
      playerId,
      npcId,
      `I got the ${fmtNaira(finalPlan.transferAmount)}. Thank you.`,
      clock,
      { provider: "scripted", kind: "action_paid", actionId: action.id },
      channel,
      clock,
    );
    spoke = true;
  }
  if (finalPlan.purchaseCost > 0 && (finalPlan.params?.item_category === "food" || /eat|meal|dinner|lunch|breakfast/i.test(`${finalPlan.type} ${finalPlan.label}`))) {
    const ch = one("SELECT energy, food FROM characters WHERE player_id = ?", playerId);
    run(
      "UPDATE characters SET energy = ?, food = ? WHERE player_id = ?",
      Math.min(100, Number(ch?.energy ?? 100) + 8),
      Math.min(100, Number(ch?.food ?? 100) + 25),
      playerId,
    );
  }
  if (/intimate|romance|kiss|flirt|tango|sex/i.test(`${finalPlan.type} ${finalPlan.label}`)) {
    const ch = one("SELECT energy FROM characters WHERE player_id = ?", playerId);
    run(
      "UPDATE characters SET energy = ? WHERE player_id = ?",
      Math.max(0, Number(ch?.energy ?? 100) - 25),
      playerId,
    );
  }

  const destLocation = String(one("SELECT location_id FROM characters WHERE player_id = ?", playerId)?.location_id ?? finalPlan.locationId);
  if (finalPlan.recordKind) {
    const venueForRecord =
      (finalPlan.recordKind === "booking" || finalPlan.recordKind === "meeting") && finalPlan.locationId
        ? String(finalPlan.locationId)
        : destLocation;
    syncActionCalendar(playerId, action, finalPlan, clock, String(npc.name), venueForRecord);
  }
  if (actor === "both") {
    run(
      `INSERT INTO npc_overrides (player_id, npc_id, location_id, activity, until, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(player_id, npc_id) DO UPDATE SET location_id = excluded.location_id, activity = excluded.activity, until = excluded.until, created_at = excluded.created_at`,
      playerId,
      npcId,
      destLocation,
      `with ${playerFirst}`,
      addMinutes(clock, 120),
      clock,
    );
  }

  const parts: string[] = [];
  if (finalPlan.purchaseCost > 0) {
    const itemName = finalPlan.item ?? "item";
    const itemText =
      actor === "both" && finalPlan.quantity === 1
        ? `two ${itemName.endsWith("s") ? itemName : `${itemName}s`}`
        : `${finalPlan.quantity > 1 ? `${finalPlan.quantity} × ` : ""}${itemName}${actor === "both" ? " for two" : ""}`;
    parts.push(`Paid ${fmtNaira(finalPlan.purchaseCost)} for ${itemText}${actor === "both" ? ` with ${npcFirst}` : ""}`);
  }
  if (finalPlan.transferAmount > 0) {
    parts.push(`${/gift/i.test(String(action.kind)) ? "Gave" : "Paid"} ${fmtNaira(finalPlan.transferAmount)} to ${npcFirst}: ${label.toLowerCase()}`);
  }
  if (finalPlan.moving) {
    parts.push(`${actor === "both" ? "Went" : "Moved"} to ${locationName(destLocation)}${actor === "both" ? ` with ${npcFirst}` : ""}${finalPlan.fare > 0 ? ` · fare ${fmtNaira(finalPlan.fare)}` : ""}`);
  } else if (finalPlan.fare > 0) {
    parts.push(`Delivery fee ${fmtNaira(finalPlan.fare)}`);
  }
  if (parts.length === 0) parts.push(`${label}${actor === "both" ? ` with ${npcFirst}` : ""}`);
  const receipt = `${parts.join("; ")} · ${clockText(clock)}`;

  rememberNpc(playerId, npcId, `${channel === "face_to_face" ? "[in person] " : "[phone] "}${shortDate(clock)} Kept agreement.`, "action", 4, clock);
  touchRomance(playerId, npcId, clock);
  maybeLeakAffairToKemi(playerId, npcId, rawNpc, label, clock);
  // Timed Tango was recorded at its start; a quick Tango is recorded here.
  if (!wasInProgress && isTangoAction(action.kind, label)) recordTango(playerId, npcId, clock);
  // Sex workers carry a high disease risk. A 70% chance of a terminal illness.
  if (isSexWorker(npcId) && isTangoAction(action.kind, label) && Math.random() < 0.7) {
    const until = new Date(Date.parse(clock) + 14 * 86400000).toISOString();
    run("UPDATE characters SET terminal_illness_until = ?, game_over_at = NULL WHERE player_id = ?", until, playerId);
    notify(
      playerId,
      "hospital",
      "Terminal illness",
      "A test came back positive. The doctor says you have about 14 game days to live. Open the Hospital app.",
      null,
      { sender: "Meridian General Hospital", action: "/phone/hospital", priority: "high" },
    );
  }
  let witnessCount = 0;
  const witnessRows = many("SELECT * FROM npcs WHERE death_date IS NULL AND COALESCE(extra, 0) = 0 AND id != ?", npcId);
  for (const row of witnessRows) {
    if (witnessCount >= 4) break;
    const witness = npcForPlayer(row, playerId);
    const wid = npcKey(witness);
    if (!one("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, wid)) continue;
    if (npcLocationAt(witness, clock) !== destLocation) continue;
    rememberNpc(playerId, wid, `[in person] ${shortDate(clock)} Witnessed: ${receipt}`, "witness", 3, clock);
    witnessCount += 1;
  }

  // The three old friends are used to his money. A cash gift does not raise their trust.
  const cashOnly = isOldFriend(npcId) && finalPlan.transferAmount > 0 && finalPlan.purchaseCost === 0;
  const nextTrust = cashOnly ? Number(relationship.trust) : clamp(Number(relationship.trust) + 1);
  const nextRespect = cashOnly ? Number(relationship.respect) : clamp(Number(relationship.respect) + 1);
  run(
    "UPDATE relationships SET trust = ?, respect = ?, updated_at = ?, stage = ? WHERE player_id = ? AND npc_id = ?",
    nextTrust,
    nextRespect,
    clock,
    computeRelationshipStage(nextTrust, Number(relationship.affection), Number(relationship.loyalty), Number(relationship.fear), relationship.kind as string),
    playerId,
    npcId,
  );
  if (agreementId) {
    run(
      "UPDATE agreements SET status = 'fulfilled', detail = ?, updated_at = ? WHERE id = ? AND status != 'fulfilled'",
      receipt.slice(0, 200),
      clock,
      agreementId,
    );
  }
  run(
    "UPDATE npc_actions SET status = 'done', executed_at = ?, receipt = ?, result = ? WHERE id = ?",
    clock,
    receipt,
    JSON.stringify({
      ok: true,
      cost: finalPlan.totalCost,
      fare: finalPlan.fare,
      purchaseCost: finalPlan.purchaseCost,
      transferAmount: finalPlan.transferAmount,
      moved: finalPlan.moving,
      from: fromLocation,
      locationId: destLocation,
      minutes: Math.max(0, Math.round((Date.parse(clock) - Date.parse(now)) / 60_000)),
      npcId,
      witnesses: witnessCount,
    }),
    action.id,
  );
  const eventId = recordEvent(
    playerId,
    "npc.action",
    { actionId: action.id, npcId, kind: action.kind, label, cost: finalPlan.totalCost, receipt, locationId: destLocation, witnesses: witnessCount },
    "player_action",
  );
  run(
    "INSERT INTO audit_log (id, player_id, action, detail, created_at) VALUES (?, ?, 'npc.action', ?, ?)",
    randomUUID(),
    playerId,
    JSON.stringify({ actionId: action.id, npcId, label, cost: finalPlan.totalCost, receipt, eventId, agreementId, witnesses: witnessCount }),
    nowIso(),
  );

  if (!spoke) {
    queueActionReply(playerId, npcId, String(action.id), channel, "done", label, receipt, null);
  }

  const state = getState(playerId);
  const relNow = state.relationships.find((r: any) => r.npc_id === npcId);
  return {
    ok: true as const,
    status: "done" as const,
    message: receipt,
    receipt,
    cost: finalPlan.totalCost,
    balance: ledgerBalance(playerId, String(personal.id)),
    moved: finalPlan.moving,
    locationId: destLocation,
    together: Boolean(relNow && relNow.current_location === state.character.location_id),
    state,
  };
}

export async function completeNpcAction(playerId: string, rawActionId: unknown) {
  tickPlayerTime(playerId);
  syncNpcSchedules();
  if (typeof rawActionId !== "string" || rawActionId.length < 4) throw new GameError("Choose an action.");
  const action = one("SELECT * FROM npc_actions WHERE id = ? AND player_id = ?", rawActionId, playerId);
  if (!action) throw new GameError("Action not found.", 404);
  if (action.status === "done") {
    return {
      ok: true as const,
      status: "duplicate" as const,
      message: String(action.receipt ?? "This action is already done."),
      receipt: String(action.receipt ?? ""),
      duplicate: true,
      moved: false,
      cost: 0,
      together: null,
      locationId: String(one("SELECT location_id FROM characters WHERE player_id = ?", playerId)?.location_id ?? ""),
      state: getState(playerId),
    };
  }
  if (action.status !== "in_progress") throw new GameError("This action is no longer available.");
  const storedPlan = action.plan ? (typeof action.plan === "string" ? JSON.parse(action.plan) : action.plan) : actionParams(action.params);
  const completesAt = action.completes_at ? String(action.completes_at) : String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? "");
  // Refuse mid-action if conditions changed.
  const reason = midActionRefusalReason(playerId, action, String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? completesAt));
  if (reason) {
    const now = String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? completesAt);
    const log = `${String(action.label)} stopped: ${reason}`;
    declineNpcAction(playerId, action, { now, reason, log, channel: action.channel === "face_to_face" ? "face_to_face" : "phone" });
    await flushActionRepliesSoon(playerId);
    const state = getState(playerId);
    const relNow = state.relationships.find((r: any) => r.npc_id === action.npc_id);
    return {
      ok: false as const,
      status: "refused" as const,
      message: log,
      receipt: log,
      cost: 0,
      moved: false,
      locationId: String(state.character.location_id),
      together: Boolean(relNow && relNow.current_location === state.character.location_id),
      state,
    };
  }
  // Advance the clock to the scheduled end time.
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  const now = String(save?.now ?? "");
  if (Date.parse(completesAt) > Date.parse(now)) {
    const minutes = Math.max(1, Math.round((Date.parse(completesAt) - Date.parse(now)) / 60_000));
    advanceWorldClock(playerId, now, minutes);
  }
  // Mark the row done-pending by clearing in_progress; finalize uses stored plan.
  run("UPDATE npc_actions SET status = 'proposed' WHERE id = ? AND status = 'in_progress'", action.id);
  const result = finalizeNpcAction(playerId, action, completesAt, storedPlan);
  await flushActionRepliesSoon(playerId);
  result.state = getState(playerId);
  return result;
}

/** Settle any in-progress actions whose end time has passed. */
function settleInProgressActions(playerId: string, now: string) {
  const rows = many(
    "SELECT * FROM npc_actions WHERE player_id = ? AND status = 'in_progress' AND completes_at IS NOT NULL AND completes_at <= ?",
    playerId,
    now,
  );
  for (const action of rows) {
    const storedPlan = action.plan ? (typeof action.plan === "string" ? JSON.parse(action.plan) : action.plan) : actionParams(action.params);
    const completesAt = String(action.completes_at);
    try {
      run("UPDATE npc_actions SET status = 'proposed' WHERE id = ? AND status = 'in_progress'", action.id);
      finalizeNpcAction(playerId, action, completesAt, storedPlan);
    } catch (error) {
      console.error("Settle in-progress action failed:", error instanceof Error ? error.message : error);
    }
  }
  // One follow-up reply covers every action that ended at the same moment.
  if (rows.length > 0) void flushPendingActionReplies(playerId).catch(() => {});
}

/** Actions currently running: started but not yet complete. */
function inProgressActionsFor(playerId: string): Record<string, unknown>[] {
  return many(
    "SELECT id, npc_id, channel, kind, label, params, started_at, completes_at, created_at FROM npc_actions WHERE player_id = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 20",
    playerId,
  ).map((row) => ({
    id: String(row.id),
    npc_id: String(row.npc_id),
    channel: String(row.channel),
    kind: String(row.kind),
    label: String(row.label),
    params: actionParams(row.params),
    started_at: row.started_at ? String(row.started_at) : null,
    completes_at: row.completes_at ? String(row.completes_at) : null,
    created_at: String(row.created_at),
  }));
}

/** Live action buttons and recent receipts for the player's chat screens. */
function npcActionsFor(playerId: string): Record<string, unknown>[] {
  const rows = many(
    "SELECT id, npc_id, channel, kind, label, params, created_at FROM npc_actions WHERE player_id = ? AND status = 'proposed' ORDER BY created_at DESC LIMIT 20",
    playerId,
  );
  // One live button per chat thread. The newest proposal wins.
  const seen = new Set<string>();
  return rows
    .filter((row) => {
      const key = `${String(row.npc_id)}|${String(row.channel ?? "phone")}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((row) => ({
    id: String(row.id),
    npc_id: String(row.npc_id),
    channel: String(row.channel),
    kind: String(row.kind),
    label: String(row.label),
    params: actionParams(row.params),
    created_at: String(row.created_at),
  }));
}

function dayStampUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** Receipts in the live chat: the last 48 game hours. Older ones are archived. */
const ACTION_RECEIPT_LIVE_HOURS = 48;

function actionReceiptsFor(playerId: string, now: string): Record<string, unknown>[] {
  const cutoff = addMinutes(now, -ACTION_RECEIPT_LIVE_HOURS * 60);
  const today = String(now).slice(0, 10);
  return many(
    "SELECT id, npc_id, channel, label, receipt, executed_at FROM npc_actions WHERE player_id = ? AND status IN ('done', 'declined') AND receipt IS NOT NULL AND archived_at IS NULL AND executed_at >= ? ORDER BY executed_at DESC LIMIT 30",
    playerId,
    cutoff,
  ).map((row) => {
    const receipt = String(row.receipt);
    const executedAt = String(row.executed_at);
    // A log from another game day carries that date, like an older chat line.
    const shown = executedAt.slice(0, 10) !== today ? `${dayStampUtc(executedAt)} · ${receipt}` : receipt;
    return {
      id: String(row.id),
      npc_id: String(row.npc_id),
      channel: String(row.channel),
      label: String(row.label),
      receipt: shown,
      created_at: executedAt,
    };
  });
}

// ---------------------------------------------------------------------------
// Part 7: transfers and credit
// ---------------------------------------------------------------------------

export function transferFunds(playerId: string, fromAccountId: unknown, toAccountId: unknown, amountRaw: unknown) {
  tickPlayerTime(playerId);
  if (typeof fromAccountId !== "string" || typeof toAccountId !== "string") {
    throw new GameError("Choose both accounts.");
  }
  if (fromAccountId === toAccountId) throw new GameError("Choose two different accounts.");
  const amount = Number(amountRaw);
  if (!Number.isFinite(amount) || amount <= 0) throw new GameError("Amount must be a positive number.");
  const from = one("SELECT * FROM ledger_accounts WHERE id = ? AND player_id = ?", fromAccountId, playerId);
  const to = one("SELECT * FROM ledger_accounts WHERE id = ? AND player_id = ?", toAccountId, playerId);
  if (!from || !to) throw new GameError("Account not found.", 404);
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  const involvesBank = String(from.kind) === "bank" || String(to.kind) === "bank";
  const fee = involvesBank ? Math.max(100, Math.round(amount * 0.005)) : 0;
  const reference = `trf-${randomUUID().slice(0, 8)}`;
  postTransaction({
    playerId,
    accountId: fromAccountId,
    amount: -(amount + fee),
    type: "transfer_out",
    description: `Transfer to ${to.label}`,
    reference,
    timestamp: now,
  });
  postTransaction({
    playerId,
    accountId: toAccountId,
    amount,
    type: "transfer_in",
    description: `Transfer from ${from.label}`,
    reference: `${reference}-in`,
    timestamp: now,
  });

  // Keep company cash in sync when a company account is involved.
  const owned = playerOwnedCompany(playerId);
  if (owned) {
    const compAccount = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'company' LIMIT 1", playerId);
    if (compAccount) syncCompanyCash(playerId, owned.id as string, compAccount.id as string);
  }
  const eventId = recordEvent(playerId, "finance.transfer", { from: from.label, to: to.label, amount }, "player_action");
  const feeNote = fee > 0 ? ` (charge ₦${fee.toLocaleString("en-NG")})` : "";
  notify(playerId, "bank", "Transfer complete", `₦${amount.toLocaleString("en-NG")} moved from ${from.label} to ${to.label}${feeNote}.`, eventId);
  return { message: `Transferred ₦${amount.toLocaleString("en-NG")}${feeNote}.`, state: getState(playerId) };
}

/** Send money to a person by their 10-digit account number. */
export function transferToPerson(playerId: string, identifier: unknown, amountRaw: unknown) {
  tickPlayerTime(playerId);
  const digits = String(identifier ?? "").replace(/\D/g, "");
  if (digits.length !== 10) throw new GameError("Enter the 10-digit account number.");
  const npc = NPCS.find((n) => accountNumberFor(n.id) === digits);
  if (!npc) throw new GameError("No account uses that number.");
  const relationship = one("SELECT * FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, npc.id);
  if (!relationship) throw new GameError("No account uses that number.");
  const amount = Number(amountRaw);
  if (!Number.isFinite(amount) || amount <= 0) throw new GameError("Amount must be a positive number.");
  const personal = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!personal) throw new GameError("No personal account.", 500);
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  postTransaction({
    playerId,
    accountId: personal.id as string,
    amount: -amount,
    type: "transfer_out",
    description: `Transfer to ${npc.name} - ${formatAccount(digits)}`,
    reference: `send-${randomUUID().slice(0, 8)}`,
    timestamp: now,
  });
  const eventId = recordEvent(
    playerId,
    "finance.transfer_person",
    { npcId: npc.id, amount, account: digits },
    "player_action",
  );

  // The person notices the money at once. Find the agreed amount and purpose
  // from the ledger and the recent chat, then store what this money covered.
  expireNpcState(playerId, now);
  const rounded = Math.round(amount);
  const recentMsgs = many(
    "SELECT sender, body, channel FROM messages WHERE player_id = ? AND npc_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 8",
    playerId,
    npc.id,
  ).reverse();
  const pendingAgreement = one(
    "SELECT * FROM agreements WHERE player_id = ? AND npc_id = ? AND status = 'pending' AND amount IS NOT NULL AND amount > 0 ORDER BY created_at DESC LIMIT 1",
    playerId,
    npc.id,
  );
  const agreedAmount = pendingAgreement ? Number(pendingAgreement.amount) : null;
  let coverage: "full" | "partial" | "excess" | "none" = "none";
  if (agreedAmount !== null && Number.isFinite(agreedAmount) && agreedAmount > 0) {
    if (rounded < agreedAmount - 1) coverage = "partial";
    else if (rounded > agreedAmount + 1) coverage = "excess";
    else coverage = "full";
  }
  let lastPlayerLine: string | null = null;
  let lastNpcLine: string | null = null;
  for (const m of recentMsgs) {
    if (m.sender === "player") lastPlayerLine = String(m.body ?? "").replace(/\s+/g, " ").trim();
    if (m.sender === "npc") lastNpcLine = String(m.body ?? "").replace(/\s+/g, " ").trim();
  }
  const rawPurpose = pendingAgreement ? null : lastPlayerLine || lastNpcLine;
  const purpose = pendingAgreement
    ? String(pendingAgreement.title)
    : rawPurpose
      ? rawPurpose.slice(0, 120)
      : null;
  const transferId = randomUUID();
  let channel: "phone" | "face_to_face" = "phone";
  if (String(recentMsgs.at(-1)?.channel ?? "phone") === "face_to_face") {
    const npcRow = one("SELECT * FROM npcs WHERE id = ?", npc.id);
    const character = one("SELECT location_id FROM characters WHERE player_id = ?", playerId);
    if (npcRow && String(character?.location_id ?? "") === npcLocationAt(npcForPlayer(npcRow, playerId), now)) {
      channel = "face_to_face";
    }
  }
  const agreementTitle = pendingAgreement ? String(pendingAgreement.title) : "";
  const agreementLabel = agreementTitle && !agreementTitle.includes("₦") ? ` for ${agreementTitle}` : "";
  let ack: string;
  if (agreedAmount !== null && coverage !== "none") {
    if (coverage === "partial") {
      ack = `I saw the ${fmtNaira(rounded)} you sent just now. That is ${fmtNaira(Math.max(0, Math.round(agreedAmount - rounded)))} short of the ${fmtNaira(agreedAmount)} we agreed${agreementLabel}.`;
    } else if (coverage === "excess") {
      ack = `I got the ${fmtNaira(rounded)} you sent just now. That is ${fmtNaira(Math.max(0, Math.round(rounded - agreedAmount)))} more than the ${fmtNaira(agreedAmount)} we agreed${agreementLabel}. Thank you.`;
    } else {
      ack = `I got the ${fmtNaira(rounded)} you sent just now. That settles the ${fmtNaira(agreedAmount)} we agreed${agreementLabel}. Thank you.`;
    }
  } else {
    ack = `I saw the ${fmtNaira(rounded)} you sent just now. Thank you.`;
  }
  run(
    `INSERT INTO npc_transfers (id, player_id, npc_id, amount, purpose, agreed_amount, coverage, agreement_id, channel, acknowledged, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    transferId,
    playerId,
    npc.id,
    rounded,
    purpose,
    agreedAmount,
    coverage,
    pendingAgreement ? String(pendingAgreement.id) : null,
    channel,
    now,
  );
  rememberNpc(
    playerId,
    npc.id,
    `${channel === "face_to_face" ? "[in person] " : "[phone] "}${shortDate(now)} Sent ${fmtNaira(rounded)}. ${purpose ? `Purpose: ${purpose}` : "No stated purpose"}.`,
    "money",
    4,
    now,
  );
  postNpcMessage(
    playerId,
    npc.id,
    ack,
    now,
    { provider: "scripted", kind: "transfer_ack", transferId, coverage, agreementId: pendingAgreement ? String(pendingAgreement.id) : null },
    channel,
    now,
  );
  if (pendingAgreement) {
    if (coverage === "full" || coverage === "excess") {
      run(
        "UPDATE agreements SET status = 'fulfilled', detail = ?, updated_at = ? WHERE id = ?",
        `Paid ${fmtNaira(rounded)} by transfer`,
        now,
        pendingAgreement.id,
      );
      // The debt is paid, so its action button must not charge the player again.
      run("UPDATE npc_actions SET status = 'expired' WHERE agreement_id = ? AND status = 'proposed'", pendingAgreement.id);
    } else {
      run(
        "UPDATE agreements SET detail = ?, updated_at = ? WHERE id = ?",
        `${fmtNaira(rounded)} paid; ${fmtNaira(Math.max(0, Math.round(Number(agreedAmount ?? 0) - rounded)))} still owed`,
        now,
        pendingAgreement.id,
      );
    }
  } else {
    const title = `Player sent ${fmtNaira(rounded)} to ${npc.name}${purpose ? ` - ${purpose}` : ""}`.slice(0, 160);
    run(
      `INSERT INTO agreements (id, player_id, npc_id, action_id, title, kind, amount, status, due_at, detail, created_at, updated_at)
       VALUES (?, ?, ?, NULL, ?, 'transfer', ?, 'fulfilled', NULL, ?, ?, ?)`,
      randomUUID(),
      playerId,
      npc.id,
      title,
      rounded,
      purpose ? `Purpose: ${purpose}` : "No stated purpose",
      now,
      now,
    );
  }
  if (npc.id === spouseNpcId(playerId)) {
    run("UPDATE kemi_accounts SET balance = balance + ? WHERE player_id = ?", rounded, playerId);
  }
  touchRomance(playerId, npc.id, now);
  // The three old friends are used to cash. Money does not raise their trust.
  // A payment that covers the agreed amount earns more trust than a partial one.
  if (!isOldFriend(npc.id)) {
    const trustGain = coverage === "partial" ? 1 : coverage === "excess" ? 1 : 2;
    const nextTrust = clamp(Number(relationship.trust) + trustGain);
    run(
      "UPDATE relationships SET trust = ?, updated_at = ?, stage = ? WHERE player_id = ? AND npc_id = ?",
      nextTrust,
      now,
      computeRelationshipStage(nextTrust, Number(relationship.affection), Number(relationship.loyalty), Number(relationship.fear), relationship.kind as string),
      playerId,
      npc.id,
    );
  }
  run(
    "INSERT INTO audit_log (id, player_id, action, detail, created_at) VALUES (?, ?, 'transfer.noticed', ?, ?)",
    randomUUID(),
    playerId,
    JSON.stringify({ npcId: npc.id, amount: rounded, purpose, agreedAmount, coverage, channel }),
    nowIso(),
  );

  notify(
    playerId,
    "bank",
    "Transfer sent",
    `₦${rounded.toLocaleString("en-NG")} sent to ${npc.name} (${formatAccount(digits)}). ${ack}`,
    eventId,
  );
  return {
    message: `₦${rounded.toLocaleString("en-NG")} sent to ${npc.name}. ${ack}`,
    state: getState(playerId),
  };
}

const LOAN_INTEREST = 0.12;

/**
 * Would the bank lend this amount? The decision leans on salary: after rent and
 * the loans already running, the monthly repayment must fit with room to spare.
 */
function assessLoan(playerId: string, amount: number, termDays: number, now: string) {
  const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
  if (!character) throw new GameError("Character not found.", 404);
  const employment = activeEmployment(playerId);
  const salary = employment ? Number(employment.salary) : 0;
  const rent = Math.round(
    rentForNeighbourhood(character.home_neighbourhood ?? "new-market-gardens").amount * storyEffect(now).cost,
  );
  const activeLoans = many("SELECT * FROM loans WHERE player_id = ? AND status = 'active'", playerId);
  const existingMonthly = activeLoans.reduce((sum, l) => {
    const months = Math.max(1, Math.round(Number(l.term_days) / 30));
    return sum + (Number(l.amount) * (1 + Number(l.interest_rate))) / months;
  }, 0);
  const months = Math.max(1, Math.round(termDays / 30));
  const monthly = Math.round((amount * (1 + LOAN_INTEREST)) / months);
  const disposable = Math.max(0, salary - rent - existingMonthly);
  const score = clamp(
    (employment ? Number(employment.performance) : 20) * 0.5 +
      (Number(character.discipline) + Number(character.professionalism)) / 4,
  );
  const coverage = monthly > 0 ? disposable / monthly : 0;
  const money = (v: number) => `₦${Math.round(v).toLocaleString("en-NG")}`;

  let note: string | null = null;
  if (!employment) {
    note = "No salary income. The bank cannot see how you would repay this loan.";
  } else if (score < 40) {
    note = `Credit score ${score} is too low for a new facility. Build your record first.`;
  } else if (activeLoans.length >= 2) {
    note = "You already carry two active loans. Repay one before you borrow again.";
  } else if (coverage < 1.4) {
    note = `Salary ${money(salary)} leaves about ${money(disposable)} a month after rent and other loans. This loan needs ${money(monthly)} a month. That is not enough room.`;
  }
  return {
    approve: note === null,
    note:
      note ??
      `Salary ${money(salary)} covers the ${money(monthly)} monthly repayment with room to spare.`,
    salary,
    monthly,
    score,
    coverage,
  };
}

export function requestLoan(playerId: string, amountRaw: unknown, termDaysRaw: unknown = 90) {
  tickPlayerTime(playerId);
  assertFree(playerId);
  const amount = Number(amountRaw);
  if (!Number.isFinite(amount) || amount <= 0) throw new GameError("Loan amount must be a positive number.");
  if (amount > 2_000_000) throw new GameError("The bank does not lend more than ₦2,000,000 at once.");
  const termDays = Math.max(30, Math.min(180, Number(termDaysRaw) || 90));
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  const pending = one(
    "SELECT id FROM loans WHERE player_id = ? AND status = 'pending' LIMIT 1",
    playerId,
  );
  if (pending) throw new GameError("You have an application under review. Wait for the decision.");
  const assessment = assessLoan(playerId, amount, termDays, now);
  // The bank answers in one or two working days, not on the spot.
  const reviewDays = amount >= 500_000 ? 2 : 1;
  const reviewAt = addDays(now, reviewDays);
  const loanId = randomUUID();
  run(
    `INSERT INTO loans (id, player_id, amount, interest_rate, term_days, disbursed_at, due_at, status, review_at, score, salary_income)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    loanId,
    playerId,
    Math.round(amount),
    LOAN_INTEREST,
    termDays,
    now,
    reviewAt,
    reviewAt,
    assessment.score,
    assessment.salary,
  );
  const eventId = recordEvent(playerId, "finance.loan_request", { amount, termDays, reviewAt }, "player_action");
  notify(
    playerId,
    "bank",
    "Loan application received",
    `₦${Math.round(amount).toLocaleString("en-NG")} requested for ${termDays} days. The bank reviews salary and existing debt. Decision by ${dateLabel(reviewAt)}.`,
    eventId,
  );
  return {
    approved: false,
    pending: true,
    reviewAt,
    message: `Application received. The bank reviews it in ${reviewDays} day${reviewDays > 1 ? "s" : ""}, by ${dateLabel(reviewAt)}.`,
    state: getState(playerId),
  };
}

/** Decide every loan whose review day has arrived. Called as the clock moves. */
export function settlePendingLoans(playerId: string, now: string): void {
  const pending = many(
    "SELECT * FROM loans WHERE player_id = ? AND status = 'pending' AND review_at IS NOT NULL AND review_at <= ?",
    playerId,
    now,
  );
  for (const loan of pending) {
    try {
      const amount = Number(loan.amount);
      const termDays = Number(loan.term_days);
      const assessment = assessLoan(playerId, amount, termDays, now);
      if (!assessment.approve) {
        run(
          "UPDATE loans SET status = 'rejected', disbursed_at = ?, decision_note = ?, score = ?, salary_income = ? WHERE id = ?",
          now,
          assessment.note,
          assessment.score,
          assessment.salary,
          loan.id,
        );
        const eventId = recordEvent(
          playerId,
          "finance.loan_rejected",
          { loanId: loan.id, amount, score: assessment.score, salary: assessment.salary },
          "simulation",
        );
        notify(
          playerId,
          "bank",
          "Loan declined",
          `Your ₦${amount.toLocaleString("en-NG")} application was declined. ${assessment.note}`,
          eventId,
        );
        continue;
      }
      const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
      if (!account) continue;
      const due = addDays(now, termDays);
      const installment = assessment.monthly;
      run(
        "UPDATE loans SET status = 'active', disbursed_at = ?, due_at = ?, decision_note = ?, score = ?, salary_income = ?, installment = ?, next_due_at = ? WHERE id = ?",
        now,
        due,
        assessment.note,
        assessment.score,
        assessment.salary,
        installment,
        addDays(now, 30),
        loan.id,
      );
      postTransaction({
        playerId,
        accountId: account.id as string,
        amount,
        type: "loan_disbursement",
        description: `Loan disbursed - ${termDays} days at ${(LOAN_INTEREST * 100).toFixed(0)}%`,
        reference: `loan-${String(loan.id).slice(0, 8)}`,
        timestamp: now,
      });
      const eventId = recordEvent(
        playerId,
        "finance.loan",
        { amount, termDays, interestRate: LOAN_INTEREST, reviewDays: 0 },
        "simulation",
      );
      notify(
        playerId,
        "bank",
        "Loan approved",
        `₦${amount.toLocaleString("en-NG")} credited. ${assessment.note} Pay ${loanMoney(installment)} a month, or repay all by ${dateLabel(due)}.`,
        eventId,
      );
    } catch (error) {
      console.error("Loan review failed:", error instanceof Error ? error.message : error);
    }
  }
}

export function repayLoan(playerId: string, loanId: unknown, mode: unknown = "full") {
  tickPlayerTime(playerId);
  if (typeof loanId !== "string") throw new GameError("Choose a loan.");
  const loan = one("SELECT * FROM loans WHERE id = ? AND player_id = ?", loanId, playerId);
  if (!loan) throw new GameError("Loan not found.", 404);
  if (loan.status !== "active" && loan.status !== "overdue") throw new GameError("This loan is already closed.");
  const outstanding = loanOutstanding(loan);
  const installment = Number(loan.installment ?? 0) || Math.round(outstanding / Math.max(1, Math.round(Number(loan.term_days) / 30)));
  const amount = mode === "installment" ? Math.min(installment, outstanding) : outstanding;
  if (amount <= 0) throw new GameError("This loan is settled.");
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!account) throw new GameError("No personal account.", 500);
  const balance = ledgerBalance(playerId, account.id as string);
  if (balance < amount) {
    throw new GameError(
      `You need ${loanMoney(amount)}. Your personal balance is ${loanMoney(balance)}.`,
    );
  }
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  postTransaction({
    playerId,
    accountId: account.id as string,
    amount: -amount,
    type: "loan_repayment",
    description: mode === "installment" ? "Loan installment" : "Loan repayment - full balance",
    reference: `repay-${String(loanId).slice(0, 8)}`,
    timestamp: now,
  });
  const paid = Number(loan.paid ?? 0) + amount;
  const cleared = paid >= loanTotal(loan) - 0.5;
  run(
    "UPDATE loans SET paid = ?, status = ?, repaid_at = ?, decision_note = ?, next_due_at = ? WHERE id = ?",
    Math.min(paid, loanTotal(loan)),
    cleared ? "repaid" : loan.status,
    cleared ? now : null,
    cleared ? "Loan fully repaid." : `Installment paid. ${loanMoney(Math.max(0, loanTotal(loan) - paid))} remains.`,
    cleared ? null : addDays(now, 30),
    loanId,
  );
  const eventId = recordEvent(
    playerId,
    cleared ? "finance.loan_repaid" : "finance.loan_installment",
    { loanId, amount, paid },
    "player_action",
  );
  notify(
    playerId,
    "mail",
    cleared ? "Loan repaid in full" : "Loan installment received",
    cleared
      ? `${loanMoney(amount)} paid. The loan is now closed.`
      : `${loanMoney(amount)} paid. ${loanMoney(Math.max(0, loanTotal(loan) - paid))} remains. Next installment due ${dateLabel(addDays(now, 30))}.`,
    eventId,
  );
  return {
    message: cleared
      ? "Loan repaid in full."
      : `${loanMoney(amount)} paid. ${loanMoney(Math.max(0, loanTotal(loan) - paid))} remains.`,
    state: getState(playerId),
  };
}

// ---------------------------------------------------------------------------
// Loan reminders, late penalties and asset seizure
// ---------------------------------------------------------------------------

const LOAN_GRACE_DAYS = 3;
const LARGE_LOAN_AMOUNT = 500_000;
const LOAN_PENALTY_RATE = 0.15;

function loanTotal(loan: Row): number {
  return Number(loan.amount) * (1 + Number(loan.interest_rate)) + Number(loan.penalty ?? 0);
}

/** Principal, interest and penalty, minus every installment already paid. */
function loanOutstanding(loan: Row): number {
  return Math.max(0, loanTotal(loan) - Number(loan.paid ?? 0));
}

function loanMoney(value: number): string {
  return `₦${Math.round(value).toLocaleString("en-NG")}`;
}

function addLoanFlag(loan: Row, key: string): void {
  const flags = String(loan.reminder_flags ?? "")
    .split(",")
    .filter(Boolean);
  if (!flags.includes(key)) flags.push(key);
  run("UPDATE loans SET reminder_flags = ? WHERE id = ?", flags.join(","), loan.id);
}

/**
 * Send due reminders and apply the late penalties. Large loans that stay unpaid
 * lose the player's assets. Called as the clock moves and on state reads.
 */
export function serviceLoans(playerId: string, now: string): void {
  const loans = many(
    "SELECT * FROM loans WHERE player_id = ? AND status IN ('active','overdue')",
    playerId,
  );
  for (const loan of loans) {
    try {
      const dueMs = Date.parse(String(loan.due_at));
      const nowMs = Date.parse(now);
      if (!Number.isFinite(dueMs) || !Number.isFinite(nowMs)) continue;
      const flags = String(loan.reminder_flags ?? "");
      const daysLeft = (dueMs - nowMs) / 86400_000;
      const total = loanOutstanding(loan);
      const installment = Number(loan.installment ?? 0);

      // A monthly plan follows its own next due date. Reminders and the
      // "installment due" note key off that date, so each month gets a fresh
      // set of mails. The final due date still drives the penalty.
      const nextDue = loan.next_due_at ? String(loan.next_due_at) : "";
      const monthly = installment > 0 && total > installment + 0.5 && nextDue.length > 0;
      const cycleDue = monthly ? nextDue : String(loan.due_at);
      const cycleMs = Date.parse(cycleDue);
      if (Number.isFinite(cycleMs)) {
        const key = cycleDue.slice(0, 10);
        const cycleDays = (cycleMs - nowMs) / 86400_000;
        const part = monthly ? `Your next installment of ${loanMoney(installment)}` : `Your loan of ${loanMoney(Number(loan.amount))}`;
        if (cycleDays > 0 && cycleDays <= 7 && !flags.includes(`due7@${key}`)) {
          notify(
            playerId,
            "mail",
            monthly ? "Installment due in 7 days" : "Loan due in 7 days",
            `${part} is due on ${dateLabel(cycleDue)}. ${loanMoney(total)} is still unpaid. Pay in the Bank app to stay on track. A late loan adds a 15% penalty. A large unpaid loan can cost you your assets.`,
            null,
          );
          addLoanFlag(loan, `due7@${key}`);
        }
        if (cycleDays > 0 && cycleDays <= 1 && !flags.includes(`due1@${key}`)) {
          notify(
            playerId,
            "mail",
            monthly ? "Installment due tomorrow" : "Loan due tomorrow",
            `${part} is due tomorrow, ${dateLabel(cycleDue)}. ${loanMoney(total)} is still unpaid. Late payment adds a 15% penalty, and a large unpaid loan can lead to asset seizure.`,
            null,
          );
          addLoanFlag(loan, `due1@${key}`);
        }
        if (monthly && cycleDays <= 0 && !flags.includes(`missed@${key}`)) {
          notify(
            playerId,
            "mail",
            "Installment due - pay now",
            `Your installment of ${loanMoney(installment)} was due on ${dateLabel(cycleDue)}. ${loanMoney(total)} is still unpaid. Pay in the Bank app. The final loan date is ${dateLabel(String(loan.due_at))}.`,
            null,
          );
          addLoanFlag(loan, `missed@${key}`);
        }
      }

      const finalKey = String(loan.due_at).slice(0, 10);
      const finalFlagged = (flag: string) => flags.includes(flag) || flags.includes(`${flag}@${finalKey}`);
      if (daysLeft > 0 && daysLeft <= 7 && !finalFlagged("due7")) {
        notify(
          playerId,
          "mail",
          "Loan due in 7 days",
          `Your loan of ${loanMoney(Number(loan.amount))} is due on ${dateLabel(String(loan.due_at))}. ${loanMoney(total)} is still unpaid. Pay an installment or the full balance in the Bank app. A late loan adds a 15% penalty. A large unpaid loan can cost you your assets.`,
          null,
        );
        addLoanFlag(loan, "due7");
      }
      if (daysLeft > 0 && daysLeft <= 1 && !finalFlagged("due1")) {
        notify(
          playerId,
          "mail",
          "Loan due tomorrow",
          `Your loan of ${loanMoney(Number(loan.amount))} is due tomorrow, ${dateLabel(String(loan.due_at))}. ${loanMoney(total)} is still unpaid. Late payment adds a 15% penalty, and a large unpaid loan can lead to asset seizure.`,
          null,
        );
        addLoanFlag(loan, "due1");
      }
      if (daysLeft <= 0 && loan.status === "active") {
        run("UPDATE loans SET status = 'overdue' WHERE id = ?", loan.id);
        notify(
          playerId,
          "mail",
          "Loan overdue - action needed",
          `Your loan of ${loanMoney(Number(loan.amount))} was due on ${dateLabel(String(loan.due_at))}. You now have ${LOAN_GRACE_DAYS} days to pay ${loanMoney(total)}. After that the bank adds a 15% penalty. A loan of ${loanMoney(LARGE_LOAN_AMOUNT)} or more can lead to seizure of your houses, cars and businesses.`,
          null,
        );
        addLoanFlag(loan, "due");
        continue;
      }
      if (nowMs < dueMs + LOAN_GRACE_DAYS * 86400_000) continue;

      // The grace period is over. Charge the penalty once.
      let penalty = Number(loan.penalty ?? 0);
      if (!flags.includes("penalty")) {
        penalty = Math.round(loanOutstanding(loan) * LOAN_PENALTY_RATE);
        run("UPDATE loans SET penalty = ? WHERE id = ?", penalty, loan.id);
        notify(
          playerId,
          "mail",
          "Late payment penalty",
          `A 15% penalty of ${loanMoney(penalty)} was added to your loan. Outstanding balance: ${loanMoney(loanOutstanding({ ...loan, penalty }))}.`,
          null,
        );
        addLoanFlag(loan, "penalty");
      }

      let debt = loanOutstanding({ ...loan, penalty });
      const seized: string[] = [];
      if (Number(loan.amount) >= LARGE_LOAN_AMOUNT) {
        const assets = many(
          "SELECT * FROM player_assets WHERE player_id = ? AND status = 'owned' ORDER BY value DESC",
          playerId,
        );
        for (const asset of assets) {
          if (debt <= 0) break;
          const value = Number(asset.value);
          run(
            "UPDATE player_assets SET status = 'repossessed', note = ? WHERE id = ?",
            `Seized by the bank to settle a defaulted loan of ${loanMoney(Number(loan.amount))}.`,
            asset.id,
          );
          seized.push(`${asset.name} (${loanMoney(value)})`);
          debt = Math.max(0, debt - value);
        }
      }

      // Then take what cash the personal account holds.
      if (debt > 0) {
        const account = one(
          "SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'",
          playerId,
        );
        if (account) {
          const balance = ledgerBalance(playerId, account.id as string);
          const take = Math.min(balance, debt);
          if (take > 0) {
            postTransaction({
              playerId,
              accountId: account.id as string,
              amount: -take,
              type: "loan_recovery",
              description: "Loan recovery - defaulted loan",
              reference: `recover-${String(loan.id).slice(0, 8)}`,
              timestamp: now,
            });
            debt -= take;
          }
        }
      }

      const settled = debt <= 0;
      const note = settled
        ? seized.length > 0
          ? `Loan settled after the bank seized: ${seized.join(", ")}.`
          : "Loan settled from your personal account after the due date."
        : `Loan defaulted. The bank took what it could. ${loanMoney(debt)} is still unpaid and your credit is frozen.`;
      run(
        "UPDATE loans SET status = ?, decision_note = ?, repaid_at = ? WHERE id = ?",
        settled ? "settled" : "defaulted",
        note,
        settled ? now : null,
        loan.id,
      );
      if (!settled) {
        run(
          "UPDATE ledger_accounts SET credit_limit = 0 WHERE player_id = ? AND kind = 'personal'",
          playerId,
        );
      }
      notify(
        playerId,
        "mail",
        settled ? "Loan settled after default" : "Loan defaulted - serious penalty",
        seized.length > 0
          ? `${note} Repossessed: ${seized.join(", ")}.`
          : note,
        null,
      );
    } catch (error) {
      console.error("Loan service failed:", error instanceof Error ? error.message : error);
    }
  }
}

// ---------------------------------------------------------------------------
// Property and asset acquisition
// ---------------------------------------------------------------------------

function ownsPropertyKind(playerId: string, kind: string): boolean {
  return Boolean(
    one(
      "SELECT id FROM player_assets WHERE player_id = ? AND kind = ? AND status = 'owned' LIMIT 1",
      playerId,
      kind,
    ),
  );
}

export function buyProperty(playerId: string, propertyId: unknown) {
  tickPlayerTime(playerId);
  if (typeof propertyId !== "string") throw new GameError("Choose a property.");
  const def = PROPERTY_CATALOGUE.find((p) => p.id === propertyId);
  if (!def) throw new GameError("That property is not for sale.", 404);
  // Homes are bought and rented in the Housing app only.
  if (def.kind === "house") throw new GameError("Open the Housing app to rent or buy a home.", 400);
  const existing = one(
    "SELECT id FROM player_assets WHERE player_id = ? AND property_id = ? AND status = 'owned'",
    playerId,
    def.id,
  );
  if (existing) throw new GameError("You already own this property.");
  const account = one(
    "SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'",
    playerId,
  );
  if (!account) throw new GameError("No personal account.", 500);
  const balance = ledgerBalance(playerId, account.id as string);
  if (balance < def.price) {
    throw new GameError(
      `You need ${loanMoney(def.price)}. Your personal balance is ${loanMoney(balance)}.`,
    );
  }
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  postTransaction({
    playerId,
    accountId: account.id as string,
    amount: -def.price,
    type: "property_purchase",
    description: `Bought ${def.name}`,
    reference: `prop-${randomUUID().slice(0, 8)}`,
    timestamp: now,
  });
  run(
    `INSERT INTO player_assets (id, player_id, property_id, kind, name, price, value, monthly_income, monthly_upkeep, status, acquired_at, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'owned', ?, NULL)`,
    randomUUID(),
    playerId,
    def.id,
    def.kind,
    def.name,
    def.price,
    def.price,
    def.monthlyIncome,
    def.monthlyUpkeep,
    now,
  );
  if (def.kind === "house") {
    run("UPDATE characters SET home_neighbourhood = ? WHERE player_id = ?", def.location, playerId);
  }
  const eventId = recordEvent(
    playerId,
    "property.bought",
    { propertyId: def.id, name: def.name, kind: def.kind, price: def.price },
    "player_action",
  );
  notify(
    playerId,
    "mail",
    `Property acquired - ${def.name}`,
    `${loanMoney(def.price)} paid. ${
      def.kind === "house"
        ? "Your monthly rent has stopped."
        : def.kind === "car"
          ? "Every transport fare is now half price."
          : `The property pays about ${loanMoney(def.monthlyIncome - def.monthlyUpkeep)} a month after upkeep.`
    } Keep up with loan repayment: a large default can cost you this asset.`,
    eventId,
  );
  return {
    message: `${def.name} is now yours for ${loanMoney(def.price)}.`,
    state: getState(playerId),
  };
}

export function sellProperty(playerId: string, assetId: unknown) {
  tickPlayerTime(playerId);
  if (typeof assetId !== "string") throw new GameError("Choose an asset.");
  const asset = one("SELECT * FROM player_assets WHERE id = ? AND player_id = ?", assetId, playerId);
  if (!asset) throw new GameError("Asset not found.", 404);
  if (asset.status !== "owned") throw new GameError("You do not own this asset.");
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!account) throw new GameError("No personal account.", 500);
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  // A quick sale loses 15% of the asset value.
  const proceeds = Math.round(Number(asset.value) * 0.85);
  postTransaction({
    playerId,
    accountId: account.id as string,
    amount: proceeds,
    type: "property_sale",
    description: `Sold ${asset.name}`,
    reference: `sale-${randomUUID().slice(0, 8)}`,
    timestamp: now,
  });
  run(
    "UPDATE player_assets SET status = 'sold', note = ? WHERE id = ?",
    `Sold for ${loanMoney(proceeds)} on ${dateLabel(now)}.`,
    asset.id,
  );
  const eventId = recordEvent(
    playerId,
    "property.sold",
    { assetId: asset.id, name: asset.name, proceeds },
    "player_action",
  );
  notify(
    playerId,
    "mail",
    `Asset sold - ${asset.name}`,
    `${loanMoney(proceeds)} was paid into your personal account. The sale price is 85% of the asset value.`,
    eventId,
  );
  return { message: `${asset.name} sold for ${loanMoney(proceeds)}.`, state: getState(playerId) };
}

const MAX_ASSET_LEVEL = 3;

export function upgradeProperty(playerId: string, assetId: unknown) {
  tickPlayerTime(playerId);
  if (typeof assetId !== "string") throw new GameError("Choose an asset.");
  const asset = one("SELECT * FROM player_assets WHERE id = ? AND player_id = ?", assetId, playerId);
  if (!asset) throw new GameError("Asset not found.", 404);
  if (asset.status !== "owned") throw new GameError("You do not own this asset.");
  const level = Number(asset.level ?? 1);
  if (level >= MAX_ASSET_LEVEL) throw new GameError("This asset is already at the top level.");
  // Each level adds value, income and upkeep.
  const cost = Math.round(Number(asset.price) * 0.3 * level);
  const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!account) throw new GameError("No personal account.", 500);
  const balance = ledgerBalance(playerId, account.id as string);
  if (balance < cost) {
    throw new GameError(`An upgrade costs ${loanMoney(cost)}. Your balance is ${loanMoney(balance)}.`);
  }
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = save.now as string;
  postTransaction({
    playerId,
    accountId: account.id as string,
    amount: -cost,
    type: "property_upgrade",
    description: `Upgrade ${asset.name} to level ${level + 1}`,
    reference: `upgrade-${randomUUID().slice(0, 8)}`,
    timestamp: now,
  });
  const value = Number(asset.value) + cost;
  const income = Math.round(Number(asset.monthly_income) * 1.2);
  const upkeep = Math.round(Number(asset.monthly_upkeep) * 1.1);
  run(
    "UPDATE player_assets SET level = ?, value = ?, monthly_income = ?, monthly_upkeep = ? WHERE id = ?",
    level + 1,
    value,
    income,
    upkeep,
    asset.id,
  );
  const eventId = recordEvent(
    playerId,
    "property.upgraded",
    { assetId: asset.id, name: asset.name, level: level + 1, cost },
    "player_action",
  );
  notify(
    playerId,
    "mail",
    `Asset upgraded - ${asset.name}`,
    `Level ${level + 1} cost ${loanMoney(cost)}. Asset value is now ${loanMoney(value)}.`,
    eventId,
  );
  return {
    message: `${asset.name} is now level ${level + 1} for ${loanMoney(cost)}.`,
    state: getState(playerId),
  };
}

export function scheduleNpcInitiatedMessages(playerId: string, now: string): void {
  void (async () => {
    try {
      const player = one("SELECT * FROM players WHERE id = ?", playerId);
      if (!player) return;
      const character = one("SELECT * FROM characters WHERE player_id = ?", playerId);
      if (!character) return;
      const employment = one(
        `SELECT e.role, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id
         WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('probation','active')
         ORDER BY e.start_date DESC LIMIT 1`,
        playerId,
      );
      const rels = many(
        "SELECT * FROM relationships WHERE player_id = ? AND stage IN ('familiar','close')",
        playerId,
      );
      for (const rel of rels) {
        const last = rel.last_npc_message_at ? Date.parse(String(rel.last_npc_message_at)) : 0;
        const nowMs = Date.parse(now);
        const hoursSince = last ? (nowMs - last) / 3600000 : 999;
        if (hoursSince < 8) continue;
        // Nobody sends a chat while asleep or on a shift.
        const rawNpc = one("SELECT * FROM npcs WHERE id = ?", rel.npc_id);
        const availability = npcAvailability(rawNpc ? npcForPlayer(rawNpc, playerId) : {}, now);
        if (availability.asleep || availability.busy) continue;
        const lastMsg = one("SELECT sender, created_at FROM messages WHERE player_id = ? AND npc_id = ? AND channel = 'phone' ORDER BY created_at DESC LIMIT 1", playerId, rel.npc_id);
        if (lastMsg && lastMsg.sender === "npc" && nowMs - Date.parse(String(lastMsg.created_at)) < 2 * 3600000) continue;
        // Never jump in while the player is waiting for an answer.
        if (lastMsg && lastMsg.sender === "player") continue;
        // Two NPC messages in a row with no reply from the player is the limit.
        // The person stops starting chats until the player answers.
        const lastPlayer = one(
          "SELECT created_at FROM messages WHERE player_id = ? AND npc_id = ? AND channel = 'phone' AND sender = 'player' ORDER BY created_at DESC, rowid DESC LIMIT 1",
          playerId,
          rel.npc_id,
        );
        const lastReplyAt = lastPlayer ? String(lastPlayer.created_at) : null;
        const unanswered = Number(
          one(
            "SELECT COUNT(*) AS n FROM messages WHERE player_id = ? AND npc_id = ? AND channel = 'phone' AND sender = 'npc' AND (? IS NULL OR created_at > ?)",
            playerId,
            rel.npc_id,
            lastReplyAt,
            lastReplyAt,
          )?.n ?? 0,
        );
        if (unanswered >= 2) continue;
        // After a day without a started chat this contact always tries once.
        // Between 8 and 24 hours, only some ticks try, so it feels natural.
        if (hoursSince < 24 && Math.random() > 0.25) continue;
        const rawNpcRow = one("SELECT * FROM npcs WHERE id = ?", rel.npc_id);
        if (!rawNpcRow) continue;
        const npcRow = npcForPlayer(rawNpcRow, playerId);
        if (!takeAiBudget(playerId)) continue;
        // Use the same per-player context as a direct reply, so Kemi's own
        // messages see this player's home, pregnancy and maternity leave.
        const context = dialogueContext(playerId, npcRow, rel, character, employment ?? undefined, "phone", now);
        // No AI, no message. A background person never invents a reply.
        const result = await generateNpcReply(context, "", { initiated: true });
        if (!result?.dialogue) continue;
        const msgId = randomUUID();
        const act = result.proposedAction ? createProposedAction(playerId, String(rel.npc_id), msgId, "phone", result.proposedAction, now) : null;
        const actionMeta = act ? { ...result.proposedAction, id: act.id, agreementId: act.agreement_id } : null;
        applyAiRelationshipAndAgreements(playerId, String(rel.npc_id), rel, result, now, false);
        run(
          `INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, meta, channel) VALUES (?, ?, ?, 'npc', ?, ?, ?, ?)`,
          msgId,
          playerId,
          rel.npc_id,
          result.dialogue,
          now,
          JSON.stringify({ proposedAction: actionMeta, referencedFacts: result.referencedFacts, uncertainty: result.uncertainty, safetyFlags: result.safetyFlags, fallback: false, provider: result.provider, model: result.model, latencyMs: result.latencyMs }),
          "phone",
        );
        consumeRaisedAffairClue(playerId, String(rel.npc_id), result.dialogue, now);
        run(
          "UPDATE relationships SET last_npc_message_at = ? WHERE player_id = ? AND npc_id = ?",
          now,
          playerId,
          rel.npc_id,
        );
      }
    } catch (error) {
      console.error("NPC initiate failed:", error instanceof Error ? error.message : error);
    }
  })();
}

// ---------------------------------------------------------------------------
// Gym, housing and family actions
//
// Each action advances the clock first, then runs the rule, then returns the
// fresh save so every screen shows the same numbers.
// ---------------------------------------------------------------------------

export function gymJoin(playerId: string, gymId: unknown, plan: unknown, programme: unknown) {
  tickPlayerTime(playerId);
  const result = joinGym(playerId, gymId, plan, programme);
  return { ...result, state: getState(playerId) };
}

export function gymPay(playerId: string) {
  tickPlayerTime(playerId);
  const result = payMembership(playerId);
  return { ...result, state: getState(playerId) };
}

export function gymCancel(playerId: string) {
  tickPlayerTime(playerId);
  const result = cancelMembership(playerId);
  return { ...result, state: getState(playerId) };
}

export function gymSession(playerId: string) {
  tickPlayerTime(playerId);
  const result = gymTrain(playerId);
  return { ...result, state: getState(playerId) };
}

export function housingRent(playerId: string, householdId: unknown, mode: unknown) {
  tickPlayerTime(playerId);
  const result = rentHome(playerId, householdId, mode);
  return { ...result, state: getState(playerId) };
}

export function housingPurchase(playerId: string, householdId: unknown, mode: unknown) {
  tickPlayerTime(playerId);
  const result = buyHome(playerId, householdId, mode);
  return { ...result, state: getState(playerId) };
}

export function housingMoveIn(playerId: string, householdId: unknown) {
  tickPlayerTime(playerId);
  const result = moveInHome(playerId, householdId);
  return { ...result, state: getState(playerId) };
}

export function hospitalPayBill(playerId: string, billId: unknown) {
  tickPlayerTime(playerId);
  const result = payMedicalBill(playerId, billId);
  return { ...result, state: getState(playerId) };
}

export function familyNameChild(playerId: string, pregnancyId: unknown, firstName: unknown, surname: unknown, delegate: unknown) {
  tickPlayerTime(playerId);
  const result = nameChild(playerId, pregnancyId, firstName, surname, delegate);
  return { ...result, state: getState(playerId) };
}

export function familyRegisterBirth(playerId: string, visitId: unknown) {
  tickPlayerTime(playerId);
  const result = completeBirthRegistration(playerId, visitId);
  return { ...result, state: getState(playerId) };
}

export function adoptionStart(playerId: string, ageGroup?: unknown) {
  tickPlayerTime(playerId);
  const result = startAdoption(playerId, ageGroup);
  return { ...result, state: getState(playerId) };
}

export function adoptionConsent(playerId: string) {
  tickPlayerTime(playerId);
  const result = adoptConsent(playerId);
  return { ...result, state: getState(playerId) };
}

export function adoptionPickChild(playerId: string, childId: unknown) {
  tickPlayerTime(playerId);
  const result = pickAdoptionChild(playerId, childId);
  return { ...result, state: getState(playerId) };
}

export function adoptionClear(playerId: string) {
  tickPlayerTime(playerId);
  const result = clearFinishedAdoptions(playerId);
  return { ...result, state: getState(playerId) };
}

export function adoptionWithdraw(playerId: string) {
  tickPlayerTime(playerId);
  const result = withdrawAdoption(playerId);
  return { ...result, state: getState(playerId) };
}

export function doHustleShift(playerId: string, jobRaw: unknown): { message: string; state: ReturnType<typeof getState> } {
  tickPlayerTime(playerId);
  assertFree(playerId);
  const job = hustleJob(jobRaw);
  if (job.requiresTraining && !hasHustleLicence(playerId, job.id)) {
    const course = job.training?.name ?? "the course";
    throw new GameError(
      `You are not licensed for ${job.name}. Register for ${course} in the Training app, finish the training period, pass the exam and get the licence first.`,
    );
  }
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId)!;
  const now = String(save.now);
  // City Hustle is not office work. Shifts run every day of the week.
  const startMinutes = new Date(now).getUTCHours() * 60 + new Date(now).getUTCMinutes();
  const endMinutes = startMinutes + job.minutes;
  if (startMinutes < 8 * 60 || endMinutes > 22 * 60) {
    throw new GameError("Hustle shifts run from 8:00 a.m. to 10:00 p.m. Start earlier in the day.");
  }
  const character = one("SELECT energy, food, hydration FROM characters WHERE player_id = ?", playerId)!;
  if (Number(character.energy ?? 0) < job.energy) {
    throw new GameError("Too tired for this shift. Rest or eat first.");
  }
  const personal = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (personal) {
    postTransaction({
      playerId,
      accountId: String(personal.id),
      amount: job.pay,
      type: "hustle",
      description: `${job.name} shift`,
      reference: `hustle-${randomUUID().slice(0, 8)}`,
      timestamp: now,
    });
  }
  recordEvent(playerId, "hustle.shift", { jobId: job.id, pay: job.pay, minutes: job.minutes }, "player_action");
  const newEnergy = Math.max(0, Number(character.energy ?? 100) - job.energy);
  const newFood = Math.max(0, Number(character.food ?? 100) - job.food);
  const newHydration = Math.max(0, Number(character.hydration ?? 100) - job.hydration);
  run(
    "UPDATE characters SET energy = ?, food = ?, hydration = ?, xp = xp + 3 WHERE player_id = ?",
    Math.round(newEnergy),
    Math.round(newFood),
    Math.round(newHydration),
    playerId,
  );
  const stamp = addMinutes(now, job.minutes);
  run("UPDATE saves SET now = ?, day = ? WHERE player_id = ?", stamp, dayOf(stamp), playerId);
  runDaysBetween(playerId, now, stamp);
  collapseFromExhaustion(playerId, stamp);
  return {
    message: `${job.name} shift done. Earned ₦${job.pay.toLocaleString("en-NG")}. Energy -${job.energy}, food -${job.food}.`,
    state: getState(playerId),
  };
}

// The new simulation files take these few services from this file, so that
// they never import domain.ts back.
setGameHooks({
  notify: (playerId, app, title, body, eventId, extra) => {
    notify(playerId, app, title, body, eventId ?? null, extra);
  },
  balance: (playerId, accountId) => ledgerBalance(playerId, accountId),
  post: (playerId, accountId, amount, type, description, timestamp, idempotencyKey) => {
    try {
      postTransaction({
        playerId,
        accountId,
        amount,
        type,
        description,
        reference: `${type}-${randomUUID().slice(0, 8)}`,
        timestamp,
        idempotencyKey,
      });
      return true;
    } catch {
      return false;
    }
  },
  companyAccount: (playerId) => {
    const row = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'company' LIMIT 1", playerId);
    return row ? String(row.id) : null;
  },
  playerName: (playerId) => {
    const character = one("SELECT preferred_name, first_name, surname FROM characters WHERE player_id = ?", playerId);
    if (!character) return "You";
    return String(character.preferred_name || `${character.first_name ?? ""} ${character.surname ?? ""}`).trim() || "You";
  },
  charge: (playerId, amount, type, description, timestamp) => {
    const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
    if (!account) return false;
    if (ledgerBalance(playerId, account.id as string) < amount) return false;
    try {
      postTransaction({
        playerId,
        accountId: account.id as string,
        amount: -amount,
        type,
        description,
        reference: `${type}-${randomUUID().slice(0, 8)}`,
        timestamp,
      });
      return true;
    } catch {
      return false;
    }
  },
  credit: (playerId, amount, type, description, timestamp) => {
    const account = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
    if (!account) return;
    postTransaction({
      playerId,
      accountId: account.id as string,
      amount,
      type,
      description,
      reference: `${type}-${randomUUID().slice(0, 8)}`,
      timestamp,
    });
  },
  recordEvent: (playerId, type, payload, source) => String(recordEvent(playerId, type, payload as Record<string, unknown>, source)),
  advanceMinutes: (playerId, minutes) => {
    const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
    const fromMs = save ? Date.parse(String(save.now)) : Date.now();
    const toMs = fromMs + Math.max(0, minutes) * 60000;
    const days = Math.floor((toMs - fromMs) / 86400000);
    let cursor = fromMs;
    for (let k = 0; k < days; k += 1) {
      cursor += 86400000;
      processDay(playerId, new Date(cursor).toISOString(), k);
    }
    const now = new Date(toMs).toISOString();
    run("UPDATE saves SET now = ?, day = ? WHERE player_id = ?", now, dayOf(now), playerId);
    drainEnergy(playerId, fromMs, toMs);
    return now;
  },
  getNow: (playerId) => String(one("SELECT now FROM saves WHERE player_id = ?", playerId)?.now ?? nowIso()),
});
