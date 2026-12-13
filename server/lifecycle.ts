// NPC life cycle for CUNIVERSE.
//
// Every resident has a date of birth, an age, a life stage, a health state, a
// family and a household. The city ages with the game calendar, births create
// real new people, and deaths remove people for good. The world keeps moving
// while the player is away, because these steps run once per game day.
//
// This file talks to SQLite directly so that domain.ts can import it without a
// circular import.
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { SIM } from "./sim.ts";
import { SCHOOLS } from "./world.ts";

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
function nowIso() {
  return new Date().toISOString();
}

export interface LifeStage {
  id: string;
  label: string;
  minAge: number;
}

/** The life stage for an age in years. */
export function lifeStageFor(age: number): LifeStage {
  let found: LifeStage = SIM.lifeStages[0] as LifeStage;
  for (const stage of SIM.lifeStages) {
    if (age >= stage.minAge) found = stage as LifeStage;
  }
  return found;
}

/** Whole years between a birth date and a later date. */
export function yearsBetween(birthIso: string, laterIso: string): number {
  const birth = new Date(birthIso);
  const later = new Date(laterIso);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(later.getTime())) return 0;
  let age = later.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    later.getUTCMonth() < birth.getUTCMonth() ||
    (later.getUTCMonth() === birth.getUTCMonth() && later.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return Math.max(0, age);
}

// ---------------------------------------------------------------------------
// Homes: every residential facility holds named blocks of flats.
// ---------------------------------------------------------------------------

export const RESIDENTIAL_BLOCKS: Record<string, { name: string; blocks: string[] }> = {
  "ogene-villa": { name: "Ogene Villa", blocks: ["Amber Court", "Coral Court", "Palm Court"] },
  "akinola-court": { name: "Akinola Court", blocks: ["North Court", "Ivy Close", "Savannah Wing"] },
  "bode-close": { name: "Bode Thomas Close", blocks: ["Maple Row", "Hibiscus Row", "Mango Court"] },
  "eko-terraces": { name: "Eko Terraces", blocks: ["South Wing", "Lagoon Wing", "Terra Nova"] },
  "riverside-court": { name: "Riverside Court", blocks: ["River Block", "Market Block"] },
};

/** Which building each neighbourhood looks at first. */
const NEIGHBOURHOOD_HOMES: Record<string, string[]> = {
  "new-market-gardens": ["ogene-villa", "akinola-court", "bode-close", "eko-terraces"],
  "unity-park": ["eko-terraces", "bode-close", "akinola-court", "ogene-villa"],
  "railway-quarters": ["bode-close", "akinola-court", "eko-terraces", "ogene-villa"],
  "cedar-heights": ["eko-terraces", "ogene-villa", "bode-close", "akinola-court"],
  "palm-grove-estate": ["eko-terraces", "bode-close", "ogene-villa", "akinola-court"],
  "riverside-community": ["riverside-court", "bode-close", "akinola-court", "ogene-villa"],
};

function hashText(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) % 1000003;
  return hash;
}

/**
 * Create every flat in every residential building once. A flat is a household
 * that holds between 1 and 7 residents.
 */
export function ensureHouseholds(): void {
  // Insert every flat that is missing. A new building gets its flats at once.
  for (const [locationId, home] of Object.entries(RESIDENTIAL_BLOCKS)) {
    home.blocks.forEach((block, blockIndex) => {
      for (let flat = 1; flat <= SIM.flatsPerBlock; flat += 1) {
        run(
          `INSERT OR IGNORE INTO households (id, location_id, label, block, flat, capacity, kind, tenancy, monthly_rent, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'resident', 'Rented', 0, ?)`,
          `hh-${locationId}-${blockIndex}-${flat}`,
          locationId,
          `${home.name} · ${block} · Flat ${flat}`,
          block,
          flat,
          SIM.householdMax,
          nowIso(),
        );
      }
    });
  }
}

/**
 * Bisi lives across the city, never in the couple's community or building.
 * This moves her to a free flat in Riverside Court when she is too close.
 */
export function ensureBisiDistance(): void {
  const bisi = one("SELECT id, household_id FROM npcs WHERE id = 'npc-bisi'");
  if (!bisi) return;
  const home = bisi.household_id ? one("SELECT location_id FROM households WHERE id = ?", bisi.household_id) : undefined;
  if (home && home.location_id === "riverside-court") return;
  const spare = emptyFlat("riverside-court") ?? emptyFlat();
  if (!spare) return;
  // She works from the riverside market. Her flat stays away from Palm Heights.
  run("UPDATE npcs SET household_id = ?, location_id = 'riverside-market-square' WHERE id = 'npc-bisi'", spare);
}


/** First names in the seeded cast that belong to women. */
const FEMALE_FIRST_NAMES = new Set([
  "adaeze", "zainab", "ifeoma", "ngozi", "bisi", "kemi", "amaka", "tolu", "zara", "bola",
  "halima", "grace", "amara", "chioma", "funmi", "folake", "chinwe", "rosemary", "aisha",
  "yewande", "blessing", "fatima", "hauwa", "titilayo", "adanna", "hadiza", "ramatu", "amina",
  "chiamaka", "patience", "safiya", "lami", "mmena", "tola", "chika", "ebere", "chinasa",
]);

/** Gender from the seeded first name. Unknown names default to male. */
function genderForName(name: string): "female" | "male" {
  const first = String(name).trim().split(/\s+/)[0].toLowerCase();
  return FEMALE_FIRST_NAMES.has(first) ? "female" : "male";
}

/** Give every NPC a date of birth that matches their seeded age. */
export function backfillBirthDates(): void {
  const rows = many("SELECT id, age, name FROM npcs WHERE birth_date IS NULL");
  for (const row of rows) {
    const age = Math.max(0, Number(row.age ?? 30));
    const seed = hashText(String(row.id));
    const month = seed % 12;
    const day = 1 + ((seed >> 4) % 27);
    const birth = new Date(Date.UTC(2025 - age, month, day));
    run(
      "UPDATE npcs SET birth_date = ?, life_stage = ?, gender = COALESCE(gender, ?) WHERE id = ?",
      birth.toISOString(),
      lifeStageFor(age).id,
      genderForName(String(row.name)),
      row.id,
    );
  }
}

/** Household size counting only living residents. */
function householdSize(householdId: string): number {
  return Number(
    one("SELECT COUNT(*) AS n FROM npcs WHERE household_id = ? AND death_date IS NULL", householdId)?.n ?? 0,
  );
}

/**
 * Place every NPC in a household. Family groups stay together (people with the
 * same surname), and Kemi always shares the player's flat.
 */
export function assignHouseholds(): void {
  const unhoused = many(
    "SELECT id, name, age, neighbourhood_id FROM npcs WHERE household_id IS NULL AND death_date IS NULL ORDER BY age DESC, name",
  );
  const kemi = unhoused.find((n) => n.id === "npc-kemi");
  const rest = unhoused.filter((n) => n.id !== "npc-kemi");

  // Group by surname so families share one flat.
  const groups = new Map<string, Row[]>();
  for (const npc of rest) {
    const parts = String(npc.name).trim().split(/\s+/);
    const key = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : String(npc.name).toLowerCase();
    const list = groups.get(key) ?? [];
    list.push(npc);
    groups.set(key, list);
  }

  for (const group of groups.values()) {
    const neighbourhood = String(group[0].neighbourhood_id ?? "new-market-gardens");
    const homes = NEIGHBOURHOOD_HOMES[neighbourhood] ?? NEIGHBOURHOOD_HOMES["new-market-gardens"];
    let placed = false;
    for (const locationId of homes) {
      const flat = many(
        `SELECT h.id, h.capacity FROM households h
         WHERE h.location_id = ? AND h.kind = 'resident'
         ORDER BY h.id`,
        locationId,
      ).find((h) => householdSize(String(h.id)) === 0);
      if (!flat) continue;
      for (const npc of group) {
        run("UPDATE npcs SET household_id = ? WHERE id = ?", flat.id, npc.id);
      }
      placed = true;
      break;
    }
    if (!placed) {
      // No empty flat: join any household that still has room.
      for (const npc of group) {
        const spot = many("SELECT id, capacity FROM households WHERE kind = 'resident'").find(
          (h) => householdSize(String(h.id)) < Number(h.capacity),
        );
        if (spot) run("UPDATE npcs SET household_id = ? WHERE id = ?", spot.id, npc.id);
      }
    }
  }

  if (kemi) {
    const playerHome = ensurePlayerHome();
    if (playerHome) run("UPDATE npcs SET household_id = ? WHERE id = ?", playerHome, kemi.id);
  }
  linkFamilies();
}

/** A flat with no living resident. */
function emptyFlat(locationId?: string): string | null {
  const rows = many(
    `SELECT h.id, h.location_id FROM households h
     WHERE h.kind = 'resident' ${locationId ? "AND h.location_id = ?" : ""}
     ORDER BY (SELECT COUNT(*) FROM npcs n WHERE n.household_id = h.id AND n.death_date IS NULL) ASC, h.id`,
    ...(locationId ? [locationId] : []),
  );
  const free = rows.find((h) => householdSize(String(h.id)) === 0);
  return free ? String(free.id) : null;
}

/**
 * The player's flat. It is always a free flat in Ogene Villa, and only the
 * player, Kemi and their own children live there. The flat is picked from the
 * empty flats, not hardcoded.
 */
export function ensurePlayerHome(playerId?: string): string | null {
  const character = playerId
    ? one("SELECT player_id, household_id FROM characters WHERE player_id = ?", playerId)
    : one("SELECT player_id, household_id FROM characters ORDER BY rowid LIMIT 1");
  if (!character) return null;
  const key = String(character.player_id);
  const current = character.household_id ? one("SELECT * FROM households WHERE id = ?", character.household_id) : undefined;
  const ownChildren = "(COALESCE(mother_id,'') = 'npc-kemi' OR COALESCE(father_id,'') = 'player')";

  if (current && current.location_id === "ogene-villa") {
    // Move every unrelated resident out, as a family group, to a free flat.
    const strangers = many(
      `SELECT id, household_id, name FROM npcs WHERE household_id = ? AND death_date IS NULL
       AND id != 'npc-kemi' AND NOT ${ownChildren}`,
      current.id,
    );
    if (strangers.length === 0) {
      run("UPDATE characters SET household_id = ? WHERE player_id = ?", current.id, key);
      run("UPDATE npcs SET household_id = ? WHERE id = 'npc-kemi'", current.id);
      run("UPDATE households SET kind = 'player' WHERE id = ?", current.id);
      return String(current.id);
    }
    const spare = emptyFlat("ogene-villa") ?? emptyFlat();
    if (spare) {
      for (const npc of strangers) run("UPDATE npcs SET household_id = ? WHERE id = ?", spare, npc.id);
    }
  }

  const home = emptyFlat("ogene-villa");
  if (!home) return current ? String(current.id) : null;
  // Leave the old flat behind as a normal home again.
  if (current) run("UPDATE households SET kind = 'resident' WHERE id = ?", current.id);
  const seed = hashText(`${key}:${home}`);
  const [minRent, maxRent] = SIM.rentBands.oneBed;
  const rent = minRent + Math.round(((maxRent - minRent) * (seed % 100)) / 100 / 1000) * 1000;
  run("UPDATE households SET kind = 'player', tenancy = 'Rented', monthly_rent = ? WHERE id = ?", rent, home);
  run("UPDATE characters SET household_id = ? WHERE player_id = ?", home, key);
  run("UPDATE npcs SET household_id = ? WHERE id = 'npc-kemi'", home);
  return home;
}

/** Marriage and parenthood inside a household, from shared surname and ages. */
export function linkFamilies(): void {
  // Kemi is the player's partner. She is never married off to a neighbour.
  run("UPDATE npcs SET spouse_id = NULL WHERE id = 'npc-kemi' OR spouse_id = 'npc-kemi'");
  // The player's own flat is his family, not a household of strangers.
  const households = many("SELECT id FROM households WHERE kind != 'player'");
  for (const household of households) {
    const residents = many(
      "SELECT id, name, age, gender FROM npcs WHERE household_id = ? AND death_date IS NULL ORDER BY age DESC",
      household.id,
    );
    const adults = residents.filter((r) => Number(r.age) >= 22);
    const men = adults.filter((r) => r.gender === "male");
    const women = adults.filter((r) => r.gender === "female");
    // A marriage is inferred only when one single man and one single woman of
    // similar age share the flat. This never invents a couple from a crowd.
    const ageGap = men.length === 1 && women.length === 1 ? Math.abs(Number(men[0].age) - Number(women[0].age)) : 99;
    if (men.length === 1 && women.length === 1 && ageGap <= 12) {
      const pair = [men[0].id, women[0].id];
      run("UPDATE npcs SET spouse_id = ? WHERE id = ? AND spouse_id IS NULL", pair[1], pair[0]);
      run("UPDATE npcs SET spouse_id = ? WHERE id = ? AND spouse_id IS NULL", pair[0], pair[1]);
    }
    const mother = women[0]?.id ?? null;
    const father = men[0]?.id ?? null;
    for (const child of residents) {
      if (Number(child.age) >= 18) continue;
      if (mother) run("UPDATE npcs SET mother_id = COALESCE(mother_id, ?) WHERE id = ?", mother, child.id);
      if (father) run("UPDATE npcs SET father_id = COALESCE(father_id, ?) WHERE id = ?", father, child.id);
    }
  }
}

/** Write one line of a person's history. */
function recordLife(npcId: string, type: string, detail: string, at: string) {
  run(
    "INSERT INTO npc_life_events (id, npc_id, type, detail, created_at) VALUES (?, ?, ?, ?, ?)",
    randomUUID(),
    npcId,
    type,
    detail,
    at,
  );
}

/** Tell each player who knows this NPC about a life event. */
function notifyContacts(npcId: string, app: string, title: string, body: string, at: string) {
  const contacts = many(
    "SELECT player_id FROM relationships WHERE npc_id = ? AND kind NOT IN ('stranger')",
    npcId,
  );
  for (const contact of contacts) {
    run(
      "INSERT INTO notifications (id, player_id, app, title, body, read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
      randomUUID(),
      contact.player_id,
      app,
      title,
      body,
      at,
    );
  }
}

/** School for a child of this age, chosen from the city's schools. */
function schoolForAge(age: number): string | null {
  if (age < SIM.schoolStartAge || age >= SIM.schoolEndAge) return null;
  const level = age < 12 ? "primary" : "secondary";
  const options = SCHOOLS.filter((s) => s.level === level);
  return options.length > 0 ? options[0].id : null;
}

/** Physical capacity falls slowly with age. */
function staminaForAge(age: number): number {
  if (age < 40) return 100;
  return Math.max(45, 100 - Math.round((age - 40) * 1.2));
}

// ---------------------------------------------------------------------------
// Daily life cycle
// ---------------------------------------------------------------------------

/**
 * Advance the city by one game day: ages, stages, school, health, births,
 * deaths and migration. Runs on every day the clock passes, present or away.
 */
export function advanceLifeCycle(now: string): void {
  const stageChanges: { id: string; name: string; stage: string }[] = [];

  // 1. Aging and life stage.
  const living = many(
    "SELECT id, name, birth_date, age, life_stage, gender, household_id, health_status, spouse_id FROM npcs WHERE death_date IS NULL",
  );
  for (const npc of living) {
    const age = npc.birth_date ? yearsBetween(String(npc.birth_date), now) : Number(npc.age ?? 30);
    const stage = lifeStageFor(age);
    const changed = stage.id !== npc.life_stage;
    run(
      "UPDATE npcs SET age = ?, life_stage = ?, stamina = ? WHERE id = ?",
      age,
      stage.id,
      staminaForAge(age),
      npc.id,
    );
    if (changed) {
      stageChanges.push({ id: String(npc.id), name: String(npc.name), stage: stage.label });
      recordLife(String(npc.id), "life.stage", `Became ${stage.label.toLowerCase()} at age ${age}.`, now);
    }
    // Children attend school; adults leave it.
    if (stage.id === "child" || stage.id === "adolescent") {
      const school = schoolForAge(age);
      if (school) run("UPDATE npcs SET school_id = ?, education_level = ? WHERE id = ?", school, age < 12 ? "Primary" : "Secondary", npc.id);
    } else if (age >= SIM.schoolEndAge) {
      run("UPDATE npcs SET school_id = NULL WHERE id = ?", npc.id);
    }
    // Retirement ends paid work.
    if (age >= SIM.retirementAge && npc.life_stage !== "old-age") {
      run("UPDATE employments SET status = 'retired' WHERE person_id = ? AND person_kind = 'npc' AND status != 'retired'", npc.id);
      run("UPDATE npcs SET role = 'Retired' WHERE id = ? AND role NOT LIKE 'Retired%'", npc.id);
      recordLife(String(npc.id), "life.retired", `Retired at ${age}.`, now);
      notifyContacts(String(npc.id), "newswire", `${npc.name} retired`, `${npc.name} has retired from work at ${age}.`, now);
    }
  }

  // A stage change can only be announced once per person per day.
  for (const change of stageChanges) {
    notifyContacts(change.id, "world", `${change.name} is now ${change.stage.toLowerCase()}`, `${change.name} moved to ${change.stage.toLowerCase()}.`, now);
  }

  // 2. Health. Old age brings long-term conditions; some people recover.
  for (const npc of many("SELECT id, name, age, health_status FROM npcs WHERE death_date IS NULL AND age >= 60")) {
    const age = Number(npc.age);
    const health = String(npc.health_status ?? "healthy");
    if (health === "healthy" && Math.random() < (age >= 80 ? 0.0008 : 0.0003)) {
      run("UPDATE npcs SET health_status = 'managing condition' WHERE id = ?", npc.id);
      recordLife(String(npc.id), "health.condition", "Started regular treatment for a long-term condition.", now);
    } else if (health !== "healthy" && Math.random() < 0.001) {
      run("UPDATE npcs SET health_status = 'healthy' WHERE id = ?", npc.id);
      recordLife(String(npc.id), "health.recovered", "Health improved.", now);
    }
  }

  // 3. Deaths. Healthy young people are never taken at random.
  for (const npc of many("SELECT id, name, age, health_status, household_id, spouse_id FROM npcs WHERE death_date IS NULL")) {
    const age = Number(npc.age);
    const health = String(npc.health_status ?? "healthy");
    let chance = 0;
    if (age < 2) chance = SIM.mortalityDaily.infant;
    else if (age < 18) chance = SIM.mortalityDaily.child;
    else if (age < 50) chance = SIM.mortalityDaily.adult;
    else if (age < 65) chance = SIM.mortalityDaily.middleAge;
    else if (age < 85) chance = SIM.mortalityDaily.senior;
    else chance = SIM.mortalityDaily.veryOld;
    if (health !== "healthy") chance *= SIM.illnessMortalityFactor;
    if (chance <= 0 || Math.random() >= chance) continue;
    run("UPDATE npcs SET death_date = ?, health_status = 'deceased' WHERE id = ?", now, npc.id);
    run("UPDATE employments SET status = 'ended' WHERE person_id = ? AND person_kind = 'npc'", npc.id);
    recordLife(String(npc.id), "life.death", `Died at age ${age}.`, now);
    notifyContacts(String(npc.id), "world", `${npc.name} has died`, `${npc.name} died at age ${age}. The family is in mourning.`, now);
    // The spouse is now widowed.
    if (npc.spouse_id) {
      run("UPDATE npcs SET spouse_id = NULL WHERE id = ?", npc.spouse_id);
      recordLife(String(npc.spouse_id), "life.widowed", `Lost their spouse, ${npc.name}.`, now);
    }
    // Inheritance note: the household keeps the home and the estate is shared.
    if (npc.household_id) {
      recordLife(String(npc.household_id), "life.inheritance", `The estate of ${npc.name} passed to the household.`, now);
    }
  }

  // 4. Pregnancies come to term: 40 weeks.
  for (const pregnancy of many("SELECT * FROM npc_pregnancies WHERE status = 'expecting' AND due_at <= ?", now)) {
    birthChild(String(pregnancy.mother_id), pregnancy.father_id ? String(pregnancy.father_id) : null, String(pregnancy.household_id), now, String(pregnancy.due_at));
    run("UPDATE npc_pregnancies SET status = 'born' WHERE id = ?", pregnancy.id);
  }

  // 5. Married couples may conceive.
  const households = many("SELECT DISTINCT household_id FROM npcs WHERE death_date IS NULL AND household_id IS NOT NULL");
  for (const household of households) {
    const residents = many(
      "SELECT id, name, age, gender, spouse_id FROM npcs WHERE household_id = ? AND death_date IS NULL",
      household.household_id,
    );
    if (residents.length >= SIM.householdMax) continue;
    for (const mother of residents) {
      if (Number(mother.age) < SIM.motherAgeRange[0] || Number(mother.age) > SIM.motherAgeRange[1]) continue;
      if (mother.gender !== "female" || !mother.spouse_id) continue;
      const father = residents.find((r) => r.id === mother.spouse_id);
      if (!father || Number(father.age) > SIM.fatherAgeMax) continue;
      const already = one(
        "SELECT id FROM npc_pregnancies WHERE mother_id = ? AND status = 'expecting'",
        mother.id,
      );
      if (already) continue;
      if (Math.random() >= SIM.fertilityDaily) continue;
      const conceivedAt = now;
      const dueAt = new Date(Date.parse(now) + SIM.gestationWeeks * 7 * 86400000).toISOString();
      run(
        "INSERT INTO npc_pregnancies (id, mother_id, father_id, household_id, conceived_at, due_at) VALUES (?, ?, ?, ?, ?, ?)",
        randomUUID(),
        mother.id,
        father.id,
        household.household_id,
        conceivedAt,
        dueAt,
      );
      recordLife(String(mother.id), "life.pregnant", `Expecting a child with ${father.name}.`, now);
      notifyContacts(String(mother.id), "world", `${mother.name} is expecting`, `${mother.name} is pregnant. The baby is due in ${SIM.gestationWeeks} weeks.`, now);
    }
  }

  // 6. Migration keeps the city from ageing into emptiness.
  const adults = Number(
    one("SELECT COUNT(*) AS n FROM npcs WHERE death_date IS NULL AND age >= 18 AND age < 65")?.n ?? 0,
  );
  const total = Number(one("SELECT COUNT(*) AS n FROM npcs WHERE death_date IS NULL")?.n ?? 0);
  if (adults < SIM.adultPopulationTarget && total < SIM.populationCeiling && Math.random() < SIM.migrationDaily) {
    arriveMigrant(now);
  }
}

const MIGRANT_NAMES = [
  ["Ifeanyi", "Okeke"], ["Aisha", "Bello"], ["Olamide", "Ajayi"], ["Chinasa", "Eze"],
  ["Sani", "Abubakar"], ["Tope", "Adeyemi"], ["Uche", "Nwosu"], ["Fatima", "Sule"],
  ["Babatunde", "Ojo"], ["Nneka", "Ilo"], ["Yakubu", "Danjuma"], ["Titilayo", "Bakare"],
  ["Kelechi", "Umeh"], ["Halima", "Yaro"], ["Seyi", "Afolabi"], ["Ebere", "Onyeka"],
];
const MIGRANT_ROLES = [
  "Warehouse loader", "Retail assistant", "Bank teller", "Hotel receptionist", "Teacher",
  "Delivery rider", "Pharmacy assistant", "Clerical officer", "Electrician", "Chef",
];

function uniqueNpcId(prefix: string): string {
  let id = `${prefix}-${randomUUID().slice(0, 8)}`;
  while (one("SELECT id FROM npcs WHERE id = ?", id)) id = `${prefix}-${randomUUID().slice(0, 8)}`;
  return id;
}

/** An adult moves into the city and joins an existing household with room. */
function arriveMigrant(now: string): void {
  const used = new Set(many("SELECT name FROM npcs").map((n) => String(n.name)));
  const pool = MIGRANT_NAMES.filter(([first, last]) => !used.has(`${first} ${last}`));
  if (pool.length === 0) return;
  const [first, last] = pool[Math.floor(Math.random() * pool.length)];
  const age = 21 + Math.floor(Math.random() * 18);
  const gender = ["Aisha", "Chinasa", "Fatima", "Nneka", "Titilayo", "Halima", "Ebere", "Olamide"].includes(first) ? "female" : "male";
  const spot = many("SELECT id, capacity FROM households WHERE kind = 'resident' ORDER BY id").find(
    (h) => householdSize(String(h.id)) < Number(h.capacity),
  );
  if (!spot) return;
  const id = uniqueNpcId("npc-migrant");
  const role = MIGRANT_ROLES[Math.floor(Math.random() * MIGRANT_ROLES.length)];
  const location = one("SELECT location_id, block FROM households WHERE id = ?", spot.id);
  const birth = new Date(Date.parse(now) - age * 365.25 * 86400000).toISOString();
  run(
    `INSERT INTO npcs (id, name, role, company_id, age, personality, bio, location_id, knowledge_scope,
       neighbourhood_id, health_status, extra, birth_date, gender, life_stage, household_id, stamina)
     VALUES (?, ?, ?, NULL, ?, 'New to the city, careful with strangers.', ?, ?, ?, 'new-market-gardens', 'healthy', 1, ?, ?, ?, ?, ?)`,
    id,
    `${first} ${last}`,
    role,
    age,
    `${first} moved to Lekota from another state to look for steady work as a ${role.toLowerCase()}.`,
    String(location?.location_id ?? "ogene-villa"),
    "Their own trade and their first weeks in the city. Nothing about the player.",
    birth,
    gender,
    lifeStageFor(age).id,
    spot.id,
    staminaForAge(age),
  );
  recordLife(id, "life.moved", `Moved to Lekota at ${age} and took a job as a ${role.toLowerCase()}.`, now);
}

const BORN_FIRST_NAMES = [
  ["Ada", "female"], ["Chika", "female"], ["Tobi", "male"], ["Zara", "female"], ["Emeka", "male"],
  ["Ngozi", "female"], ["Kunle", "male"], ["Amaka", "female"], ["Bola", "female"], ["Seyi", "male"],
  ["Halima", "female"], ["Ike", "male"], ["Yemi", "male"], ["Tola", "female"], ["Uche", "male"],
];

/** A birth creates a real, unique child in the mother's household. */
function birthChild(motherId: string, fatherId: string | null, householdId: string, now: string, bornAt: string): void {
  const mother = one("SELECT name, household_id FROM npcs WHERE id = ?", motherId);
  if (!mother) return;
  const father = fatherId ? one("SELECT name FROM npcs WHERE id = ?", fatherId) : undefined;
  const surname = String(mother.name).trim().split(/\s+/).pop() ?? "Okafor";
  const [first, gender] = BORN_FIRST_NAMES[Math.floor(Math.random() * BORN_FIRST_NAMES.length)];
  const id = uniqueNpcId("npc-born");
  const home = fatherId
    ? String(one("SELECT household_id FROM npcs WHERE id = ?", fatherId)?.household_id ?? householdId)
    : householdId;
  const location = one("SELECT location_id FROM households WHERE id = ?", home);
  run(
    `INSERT INTO npcs (id, name, role, company_id, age, personality, bio, location_id, knowledge_scope,
       neighbourhood_id, health_status, extra, birth_date, gender, life_stage, household_id, mother_id, father_id, stamina)
     VALUES (?, ?, 'Child', NULL, 0, 'New to the world.', ?, ?, ?, 'new-market-gardens', 'healthy', 1, ?, ?, 'infant', ?, ?, ?, 100)`,
    id,
    `${first} ${surname}`,
    `${first} was born to ${mother.name}${father ? ` and ${father.name}` : ""}.`,
    String(location?.location_id ?? "ogene-villa"),
    "Nothing yet. A baby.",
    bornAt,
    gender,
    home,
    motherId,
    fatherId,
  );
  recordLife(motherId, "life.birth", `Gave birth to ${first} ${surname}.`, now);
  if (fatherId) recordLife(fatherId, "life.birth", `Became a parent to ${first} ${surname}.`, now);
  recordLife(id, "life.born", `Born to ${mother.name}${father ? ` and ${father.name}` : ""}.`, bornAt);
  notifyContacts(motherId, "world", `${mother.name} had a baby`, `${mother.name} gave birth to ${first} ${surname}.`, now);
}

// ---------------------------------------------------------------------------
// Read views
// ---------------------------------------------------------------------------

/** Population counts for the city view. */
export function populationSummary(now: string) {
  const living = many(
    "SELECT age, life_stage, health_status, household_id, gender FROM npcs WHERE death_date IS NULL",
  );
  const counts: Record<string, number> = {};
  for (const stage of SIM.lifeStages) counts[stage.id] = 0;
  const health: Record<string, number> = {};
  const households = new Set<string>();
  for (const npc of living) {
    counts[String(npc.life_stage)] = (counts[String(npc.life_stage)] ?? 0) + 1;
    health[String(npc.health_status ?? "healthy")] = (health[String(npc.health_status ?? "healthy")] ?? 0) + 1;
    if (npc.household_id) households.add(String(npc.household_id));
  }
  const year = now.slice(0, 4);
  const births = Number(
    one("SELECT COUNT(*) AS n FROM npc_life_events WHERE type = 'life.born' AND created_at LIKE ?", `${year}%`)?.n ?? 0,
  );
  const deaths = Number(
    one("SELECT COUNT(*) AS n FROM npc_life_events WHERE type = 'life.death' AND created_at LIKE ?", `${year}%`)?.n ?? 0,
  );
  return {
    total: living.length,
    byStage: SIM.lifeStages.map((stage) => ({ id: stage.id, label: stage.label, count: counts[stage.id] ?? 0 })),
    byHealth: Object.entries(health).map(([label, count]) => ({ label, count })),
    households: households.size,
    birthsThisYear: births,
    deathsThisYear: deaths,
  };
}

/** One NPC row with the household label joined on. */
export function npcLife(npcId: string) {
  const npc = one(
    `SELECT n.id, n.birth_date, n.gender, n.life_stage, n.mother_id, n.father_id, n.spouse_id,
       n.death_date, n.stamina, n.household_id, h.label AS household_label, h.location_id AS household_location
     FROM npcs n LEFT JOIN households h ON h.id = n.household_id WHERE n.id = ?`,
    npcId,
  );
  if (!npc) return null;
  const mother = npc.mother_id ? one("SELECT name FROM npcs WHERE id = ?", npc.mother_id) : null;
  const father = npc.father_id ? one("SELECT name FROM npcs WHERE id = ?", npc.father_id) : null;
  const spouse = npc.spouse_id ? one("SELECT name FROM npcs WHERE id = ?", npc.spouse_id) : null;
  const children = many("SELECT name, birth_date FROM npcs WHERE mother_id = ? OR father_id = ?", npc.id, npc.id);
  return {
    ...npc,
    mother_name: mother?.name ?? null,
    father_name: father?.name ?? null,
    spouse_name: spouse?.name ?? null,
    children: children.map((c) => `${String(c.name)} (${String(c.birth_date ?? "").slice(0, 10)})`),
  };
}

/** The life history of one NPC, newest first. */
export function npcHistory(npcId: string, limit = 12) {
  return many(
    "SELECT type, detail, created_at FROM npc_life_events WHERE npc_id = ? ORDER BY created_at DESC LIMIT ?",
    npcId,
    limit,
  );
}
