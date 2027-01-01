// Adoption for CUNIVERSE.
//
// The process is slow and it can fail. A family asks at Hope Harbour Children's
// Home, pays the checks, waits 6 to 18 months, then a court decides. Only an
// approved case brings a child into the household.
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { SIM } from "./sim.ts";
import { gameHooks, RuleError } from "./hooks.ts";
import { spouseNpcId } from "./romance.ts";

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
function hashText(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) % 1000003;
  return hash;
}

const HOME = "hope-harbour-orphanage";

/** Simulated process fees in naira. These are game values, not official fees. */
export const ADOPTION_FEES = {
  application: 50000,
  police: 10000,
  medical: 25000,
  homeInspection: 15000,
  legal: 120000,
};

/** Heavy fine for stopping an adoption after the player changes their mind. */
export const ADOPTION_WITHDRAW_FINE = 440000;

/** Take money from the wallet and bank together. False when the total is short. */
function debitCash(playerId: string, amount: number, type: string, description: string, now: string): boolean {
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

const STEPS: { id: string; label: string; days: number }[] = [
  { id: "inquiry", label: "Initial inquiry at Hope Harbour", days: 0 },
  { id: "application", label: "Application form and documents", days: 2 },
  { id: "checks", label: "Identity, marriage, finance, medical, police and references", days: 14 },
  { id: "social_worker", label: "Social worker assessment", days: 7 },
  { id: "home_inspection", label: "Home inspection", days: 7 },
  { id: "matching", label: "Child matching", days: 7 },
  { id: "waiting", label: "Waiting period", days: 0 },
  { id: "court", label: "Court proceedings", days: 21 },
  { id: "approved", label: "Court approval", days: 7 },
  { id: "placement", label: "Child transfer and household integration", days: 14 },
  { id: "completed", label: "Legal adoption documents issued", days: 0 },
];

/** Age groups a parent can ask for on the adoption form. */
export const AGE_GROUPS = [
  { id: "baby", label: "Baby (0-1 year)", min: 0, max: 1 },
  { id: "toddler", label: "Toddler (2-4 years)", min: 2, max: 4 },
  { id: "child", label: "Child (5-12 years)", min: 5, max: 12 },
  { id: "teenager", label: "Teenager (13-17 years)", min: 13, max: 17 },
] as const;
export type AgeGroupId = (typeof AGE_GROUPS)[number]["id"];

export function ageGroupFor(groupId: unknown) {
  return AGE_GROUPS.find((g) => g.id === String(groupId ?? "")) ?? AGE_GROUPS[2];
}
/** Which group an age falls in. */
export function ageGroupOf(age: number) {
  return AGE_GROUPS.find((g) => age >= g.min && age <= g.max) ?? null;
}

const ORPHAN_NAMES: [string, string, string, number][] = [
  ["temi", "Mary", "female", 4],
  ["chidi", "Chidi", "male", 6],
  ["amara", "Amara", "female", 2],
  ["samuel", "Samuel", "male", 8],
  ["blessing", "Blessing", "female", 5],
  ["ifeanyi", "Ifeanyi", "male", 3],
  ["ada", "Ada", "female", 1],
  ["ngozi", "Ngozi", "female", 14],
  ["emeka", "Emeka", "male", 15],
];

/** Put the children in the home. New names are added to older saves too. */
export function ensureOrphans(): void {
  const used = new Set(many("SELECT name FROM npcs").map((n) => String(n.name)));
  for (const [slug, first, gender, age] of ORPHAN_NAMES) {
    const name = `${first} Hope`;
    if (used.has(name)) continue;
    const birth = new Date(Date.now() - age * 365.25 * 86400000).toISOString();
    run(
      `INSERT INTO npcs (id, name, role, company_id, age, personality, bio, location_id, knowledge_scope,
         neighbourhood_id, health_status, extra, birth_date, gender, life_stage, stamina)
       VALUES (?, ?, 'Child at Hope Harbour', NULL, ?, 'Quiet with strangers.', ?, ?,
         'Hope Harbour, its staff and the other children.', 'railway-quarters', 'healthy', 1, ?, ?, ?, 100)`,
      `npc-orphan-${slug}`,
      name,
      age,
      `${first} lives at Hope Harbour Children's Home. Waiting for a family.`,
      HOME,
      birth,
      gender,
      age < 2 ? "infant" : age < 13 ? "child" : "adolescent",
    );
  }
}

function current(playerId: string): Row | undefined {
  return one(
    "SELECT * FROM adoptions WHERE player_id = ? AND stage NOT IN ('completed','rejected','withdrawn') ORDER BY started_at DESC LIMIT 1",
    playerId,
  );
}

/** The adoption screen for one player. */
export function adoptionOverview(playerId: string) {
  const now = gameHooks().getNow(playerId);
  const record = current(playerId);
  const location = String(one("SELECT location_id FROM characters WHERE player_id = ?", playerId)?.location_id ?? "");
  const past = many(
    "SELECT stage, child_name, approved, started_at, note FROM adoptions WHERE player_id = ? AND stage IN ('completed','rejected','withdrawn') AND COALESCE(dismissed, 0) = 0 ORDER BY started_at DESC LIMIT 3",
    playerId,
  );
  return {
    now,
    atOrphanage: location === HOME,
    orphanageName: "Hope Harbour Children's Home",
    fees: ADOPTION_FEES,
    totalFees: Object.values(ADOPTION_FEES).reduce((sum, value) => sum + value, 0),
    withdrawFine: ADOPTION_WITHDRAW_FINE,
    steps: STEPS.map((step, index) => ({
      id: step.id,
      label: step.label,
      done: record ? STEPS.findIndex((s) => s.id === String(record.stage)) > index : false,
      current: record ? record.stage === step.id : false,
    })),
    ageGroups: AGE_GROUPS,
    adoption: record ? adoptionCard(playerId, record) : null,
    past,
    capacity: Number(one("SELECT COUNT(*) AS n FROM npcs WHERE location_id = ? AND role LIKE 'Child%'", HOME)?.n ?? 0),
  };
}

/** One open case, with consent and the list of children that match the form. */
function adoptionCard(playerId: string, record: Row) {
  const spouseId = spouseNpcId(playerId);
  const spouseNpc = spouseId ? one("SELECT name FROM npcs WHERE id = ?", spouseId) : undefined;
  const group = ageGroupFor(record.preferred_age_group);
  const stage = String(record.stage);
  const canPick = ["matching", "waiting"].includes(stage) && !record.child_id && Boolean(group);
  const availableChildren = canPick
    ? many(
        "SELECT id, name, age, gender FROM npcs WHERE location_id = ? AND role LIKE 'Child%' AND death_date IS NULL AND age >= ? AND age <= ? ORDER BY age ASC, name ASC",
        HOME,
        group.min,
        group.max,
      )
        .filter((c) => !one("SELECT id FROM adoptions WHERE child_id = ? AND stage NOT IN ('completed','rejected','withdrawn')", c.id))
        .map((c) => ({ id: String(c.id), name: String(c.name), age: Number(c.age), gender: String(c.gender) }))
    : [];
  const consent = spouseId ? String(record.spouse_consent ?? "pending") : "not-required";
  return {
    id: record.id,
    stage: record.stage,
    stageLabel: STEPS.find((s) => s.id === record.stage)?.label ?? String(record.stage),
    childName: record.child_name,
    childAge: record.child_age,
    stageAt: record.stage_at,
    waitUntil: record.wait_until,
    courtAt: record.court_at,
    nextCourtAt: record.court_at ?? record.wait_until,
    approved: record.approved === null ? null : Number(record.approved) === 1,
    note: record.note,
    preferredAgeGroup: group.id,
    preferredAgeLabel: group.label,
    spouseRequired: Boolean(spouseId),
    spouseConsent: consent,
    spouseName: spouseNpc ? String(spouseNpc.name) : null,
    availableChildren,
  };
}

/** Start the process at the orphanage with the age group the parent wants. */
export function startAdoption(playerId: string, rawAgeGroup?: unknown) {
  ensureOrphans();
  const location = String(one("SELECT location_id FROM characters WHERE player_id = ?", playerId)?.location_id ?? "");
  if (location !== HOME) throw new RuleError("Ask in person at Hope Harbour Children's Home in Railway Quarters.");
  if (current(playerId)) throw new RuleError("Your adoption case is already open.");
  const raw = String(rawAgeGroup ?? "");
  const group = raw ? AGE_GROUPS.find((g) => g.id === raw) : AGEGROUPS_DEFAULT();
  if (!group) throw new RuleError("Choose the age group you want: baby, toddler, child or teenager.");
  const now = gameHooks().getNow(playerId);
  const total = Object.values(ADOPTION_FEES).reduce((sum, value) => sum + value, 0);
  if (!gameHooks().charge(playerId, total, "adoption", "Adoption checks and legal costs", now)) {
    throw new RuleError(`The checks and legal work cost ₦${total.toLocaleString("en-NG")}. Your wallet is short.`);
  }
  const seed = hashText(playerId);
  const months = 6 + (seed % 13); // 6 to 18 months
  const waitUntil = new Date(Date.parse(now) + months * 30 * 86400000).toISOString();
  const spouseId = spouseNpcId(playerId);
  const consent = spouseId ? "pending" : "not-required";
  run(
    `INSERT INTO adoptions (id, player_id, stage, started_at, stage_at, wait_until, approved, note, preferred_age_group, spouse_consent, spouse_npc_id)
     VALUES (?, ?, 'inquiry', ?, ?, ?, NULL, ?, ?, ?, ?)`,
    randomUUID(),
    playerId,
    now,
    now,
    waitUntil,
    `Inquiry opened. The form asks for a ${group.label.toLowerCase()}. Expected wait: ${months} months. Approval is not guaranteed.`,
    group.id,
    consent,
    spouseId,
  );
  gameHooks().recordEvent(playerId, "adoption.started", { total, waitUntil, ageGroup: group.id, spouseConsent: consent }, "player_action");
  if (spouseId) {
    const wife = one("SELECT name FROM npcs WHERE id = ?", spouseId);
    const wifeName = String(wife?.name ?? "Your wife");
    const first = wifeName.trim().split(/\s+/)[0] || "She";
    run(
      `INSERT INTO memories (id, player_id, npc_id, event_id, memory_type, summary, importance, created_at)
       VALUES (?, ?, ?, NULL, 'romance', ?, 8, ?)`,
      randomUUID(),
      playerId,
      spouseId,
      `The player filled an adoption form and wants to adopt a ${group.label.toLowerCase()}. A copy was sent to you. You must consent before the case can move.`,
      now,
    );
    gameHooks().notify(
      playerId,
      "mail",
      "Adoption case opened",
      `Hope Harbour accepted your inquiry and ₦${total.toLocaleString("en-NG")} in checks. The form asks for a ${group.label.toLowerCase()}. A copy went to ${wifeName}. She must consent before the case can move forward.`,
      null,
      { sender: "Adoption registry", action: "/life?focus=adoption", priority: "high" },
    );
    return {
      message: `Your adoption case is open. A copy of the form went to ${first}. She must consent before the case can move forward.`,
    };
  }
  gameHooks().notify(
    playerId,
    "mail",
    "Adoption case opened",
    `Hope Harbour accepted your inquiry and ₦${total.toLocaleString("en-NG")} in checks. The form asks for a ${group.label.toLowerCase()}. The social worker will visit. The wait is about ${months} months, and the court may still refuse.`,
    null,
    { sender: "Adoption registry", action: "/life?focus=adoption", priority: "high" },
  );
  return { message: `Your adoption case is open. The wait is about ${months} months.` };
}

function AGEGROUPS_DEFAULT() {
  return AGE_GROUPS.find((g) => g.id === "child") ?? AGE_GROUPS[0];
}

/** The wife signs the adoption consent. No consent, no progress while married. */
export function adoptConsent(playerId: string) {
  const record = current(playerId);
  if (!record) throw new RuleError("You have no open adoption case.");
  const spouseId = spouseNpcId(playerId);
  const now = gameHooks().getNow(playerId);
  if (!spouseId) {
    run("UPDATE adoptions SET spouse_consent = 'not-required' WHERE id = ?", record.id);
    return { message: "You are a bachelor. You do not need a wife's consent." };
  }
  if (String(record.spouse_consent) === "given") return { message: "The consent is already signed." };
  const wife = one("SELECT name FROM npcs WHERE id = ?", spouseId);
  const wifeName = String(wife?.name ?? "Your wife");
  const first = wifeName.trim().split(/\s+/)[0] || "She";
  const rel = one("SELECT trust, affection FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, spouseId);
  const trust = Number(rel?.trust ?? 0);
  const affection = Number(rel?.affection ?? 0);
  if (trust < 55 || affection < 55) {
    run("UPDATE adoptions SET spouse_consent = 'refused', spouse_npc_id = ?, consent_at = ? WHERE id = ?", spouseId, now, record.id);
    gameHooks().notify(
      playerId,
      "messages",
      `${first} did not sign the adoption consent`,
      `${first} read the adoption form but did not sign it yet. She needs trust 55 and affection 55. You have trust ${trust} and affection ${affection}. The adoption cannot move forward without her consent.`,
      null,
      { sender: wifeName, action: "/life?focus=adoption", priority: "high" },
    );
    return {
      message: `${first} did not sign the consent. She needs trust 55 and affection 55. You have trust ${trust} and affection ${affection}. The case waits until she consents.`,
    };
  }
  run("UPDATE adoptions SET spouse_consent = 'given', spouse_npc_id = ?, consent_at = ? WHERE id = ?", spouseId, now, record.id);
  run(
    `INSERT INTO memories (id, player_id, npc_id, event_id, memory_type, summary, importance, created_at)
     VALUES (?, ?, ?, NULL, 'romance', ?, 8, ?)`,
    randomUUID(),
    playerId,
    spouseId,
    `You signed the adoption consent for the player. The case can move forward.`,
    now,
  );
  gameHooks().notify(
    playerId,
    "mail",
    `${first} signed the adoption consent`,
    `${wifeName} signed her consent. The adoption case can move forward.`,
    null,
    { sender: wifeName, action: "/life?focus=adoption", priority: "high" },
  );
  gameHooks().recordEvent(playerId, "adoption.consent", { adoptionId: record.id, npcId: spouseId }, "player_action");
  return { message: `${wifeName} signed the adoption consent. The case can move forward.` };
}

/** The parent picks one child from the matching list. */
export function pickAdoptionChild(playerId: string, rawChildId: unknown) {
  const record = current(playerId);
  if (!record) throw new RuleError("You have no open adoption case.");
  const spouseId = spouseNpcId(playerId);
  if (spouseId && String(record.spouse_consent) !== "given") {
    throw new RuleError("Your wife must sign the adoption consent before you can choose a child.");
  }
  const stage = String(record.stage);
  if (!["matching", "waiting"].includes(stage)) throw new RuleError("The case is not at the matching stage yet.");
  if (record.child_id) throw new RuleError("A child is already matched to this case.");
  const childId = String(rawChildId ?? "");
  if (!childId) throw new RuleError("Choose a child from the list.");
  const child = one("SELECT id, name, age, gender, death_date, location_id FROM npcs WHERE id = ?", childId);
  if (!child || child.death_date || String(child.location_id) !== HOME) throw new RuleError("That child is not at Hope Harbour.");
  const group = ageGroupFor(record.preferred_age_group);
  const age = Number(child.age ?? 0);
  if (age < group.min || age > group.max) {
    throw new RuleError(`Your form asks for a ${group.label.toLowerCase()}. ${String(child.name)} is ${age} year${age === 1 ? "" : "s"} old. Choose a child who fits the form.`);
  }
  const taken = one("SELECT id FROM adoptions WHERE child_id = ? AND stage NOT IN ('completed','rejected','withdrawn')", childId);
  if (taken) throw new RuleError(`${String(child.name)} is already matched to another family.`);
  const now = gameHooks().getNow(playerId);
  const waitUntil = record.wait_until ? String(record.wait_until) : addDays(now, 180);
  run(
    "UPDATE adoptions SET child_id = ?, child_name = ?, child_age = ?, child_gender = ?, stage = 'waiting', stage_at = ?, wait_until = ?, note = ? WHERE id = ?",
    childId,
    String(child.name),
    age,
    String(child.gender ?? ""),
    now,
    waitUntil,
    `${String(child.name)} was chosen from the matching list. Earliest court date: ${waitUntil.slice(0, 10)}. The court may still refuse.`,
    record.id,
  );
  gameHooks().recordEvent(playerId, "adoption.child_chosen", { adoptionId: record.id, childId, age }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    `${String(child.name)} is proposed for your family`,
    `You chose ${String(child.name)}, age ${age}, from the matching list. The waiting period runs to ${waitUntil.slice(0, 10)}, then the court sets a date. Approval is not guaranteed.`,
    null,
    { sender: "Adoption registry", action: "/life?focus=adoption", priority: "high" },
  );
  return { message: `You chose ${String(child.name)}. The case moves to the waiting period.` };
}

/** Stop an open adoption case. A heavy fine is charged. A placed child goes back. */
export function withdrawAdoption(playerId: string) {
  const record = current(playerId);
  if (!record) throw new RuleError("You have no open adoption case to stop.");
  const now = gameHooks().getNow(playerId);
  if (!debitCash(playerId, ADOPTION_WITHDRAW_FINE, "adoption_withdrawal", "Adoption withdrawal fine", now)) {
    throw new RuleError(
      `Stopping the adoption costs a fine of ₦${ADOPTION_WITHDRAW_FINE.toLocaleString("en-NG")}. Your wallet and bank cannot cover it.`,
    );
  }
  let returnedChild: string | null = null;
  if (String(record.stage) === "placement" && record.child_id) {
    returnedChild = String(record.child_name ?? "The child");
    run(
      "UPDATE npcs SET household_id = NULL, location_id = ?, role = 'Child at Hope Harbour', mother_id = NULL, father_id = NULL WHERE id = ?",
      HOME,
      record.child_id,
    );
    run("DELETE FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, record.child_id);
  }
  const note = returnedChild
    ? `Adoption stopped by the player. The fine was paid and ${returnedChild} returned to Hope Harbour.`
    : "Adoption stopped by the player. The fine was paid. The case is closed.";
  run("UPDATE adoptions SET stage = 'withdrawn', stage_at = ?, approved = 0, note = ? WHERE id = ?", now, note, record.id);
  gameHooks().recordEvent(playerId, "adoption.withdrawn", { adoptionId: record.id, fine: ADOPTION_WITHDRAW_FINE, returnedChild }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    "Adoption stopped",
    `${note} The fine was ₦${ADOPTION_WITHDRAW_FINE.toLocaleString("en-NG")}. You can start a new case later at Hope Harbour.`,
    null,
    { sender: "Adoption registry", action: "/life?focus=adoption", priority: "high" },
  );
  return {
    message: `You stopped the adoption. The fine of ₦${ADOPTION_WITHDRAW_FINE.toLocaleString("en-NG")} was charged.${returnedChild ? ` ${returnedChild} is back at Hope Harbour.` : ""}`,
    fine: ADOPTION_WITHDRAW_FINE,
  };
}

/** Hide finished cases. The legal record stays in the table. */
export function clearFinishedAdoptions(playerId: string) {
  const cleared = many(
    "SELECT id FROM adoptions WHERE player_id = ? AND stage IN ('completed','rejected','withdrawn') AND COALESCE(dismissed, 0) = 0",
    playerId,
  ).length;
  if (cleared === 0) throw new RuleError("There is no finished case to clear.");
  run(
    "UPDATE adoptions SET dismissed = 1 WHERE player_id = ? AND stage IN ('completed','rejected','withdrawn')",
    playerId,
  );
  return { message: "The finished case is cleared from the card. The legal record is kept.", cleared };
}

/** Move a case forward by a day. Runs on the game clock. */
export function advanceAdoption(playerId: string, now: string): void {
  ensureOrphans();
  const record = current(playerId);
  if (!record) return;
  const hook = gameHooks();
  // While legally married the wife must consent. No consent, no progress.
  if (spouseNpcId(playerId) && String(record.spouse_consent ?? "") !== "given") return;
  const stage = String(record.stage);
  const stageAt = String(record.stage_at);
  const due = (days: number) => now >= addDays(stageAt, days);
  const move = (next: string, note: string) => {
    run("UPDATE adoptions SET stage = ?, stage_at = ?, note = ? WHERE id = ?", next, now, note, record.id);
  };

  if (stage === "inquiry" && due(0)) {
    move("application", "Application form, identity, marriage and financial documents filed.");
    return;
  }
  if (stage === "application" && due(2)) {
    move("checks", "Medical report and police clearance requested. References contacted.");
    return;
  }
  if (stage === "checks" && due(14)) {
    move("social_worker", "Checks complete. A social worker is assigned.");
    return;
  }
  if (stage === "social_worker" && due(7)) {
    move("home_inspection", "Social worker assessment filed.");
    return;
  }
  if (stage === "home_inspection" && due(7)) {
    const group = ageGroupFor(record.preferred_age_group);
    run(
      "UPDATE adoptions SET stage = 'matching', stage_at = ?, note = ? WHERE id = ?",
      now,
      `Home approved. Choose a child from the list for your form: ${group.label.toLowerCase()}.`,
      record.id,
    );
    hook.notify(
      playerId,
      "mail",
      "Choose a child",
      `Your home is approved. Open Life and pick a child from the list that matches your form: ${group.label.toLowerCase()}.`,
      null,
      { sender: "Adoption registry", action: "/life?focus=adoption", priority: "high" },
    );
    return;
  }
  if (stage === "waiting" && record.child_id && record.wait_until && now >= String(record.wait_until)) {
    const courtAt = addDays(now, 21);
    run(
      "UPDATE adoptions SET stage = 'court', stage_at = ?, court_at = ?, note = ? WHERE id = ?",
      now,
      courtAt,
      `Waiting period over. The case is listed in court. Next court date: ${courtAt.slice(0, 10)}.`,
      record.id,
    );
    hook.notify(
      playerId,
      "mail",
      "Adoption case listed in court",
      `The waiting period is over. The court will hear the adoption of ${String(record.child_name ?? "your child")} on ${courtAt.slice(0, 10)}.`,
      null,
      { sender: "Adoption registry", action: "/life?focus=adoption", priority: "high" },
    );
    return;
  }
  if (stage === "court" && record.court_at && now >= String(record.court_at)) {
    // About one case in seven is refused.
    const approved = hashText(`${record.id}:${now.slice(0, 10)}`) % 7 !== 0;
    if (!approved) {
      run("UPDATE adoptions SET stage = 'rejected', stage_at = ?, approved = 0, note = ? WHERE id = ?", now, "The court refused the adoption. The file stays on record.", record.id);
      hook.notify(playerId, "mail", "Adoption refused", "The court refused the adoption. The legal and check fees are not returned. The child stays at Hope Harbour.", null, { sender: "Adoption registry", action: "/life?focus=adoption", priority: "high" });
      hook.recordEvent(playerId, "adoption.refused", { adoptionId: record.id }, "simulation");
      return;
    }
    run("UPDATE adoptions SET stage = 'approved', stage_at = ?, approved = 1, note = ? WHERE id = ?", now, "Court approved the adoption.", record.id);
    hook.notify(playerId, "mail", "Adoption approved", `The court approved the adoption of ${String(record.child_name)}. The child joins your household after placement.`, null, { sender: "Adoption registry", action: "/life?focus=adoption", priority: "high" });
    return;
  }
  if (stage === "approved" && due(7)) {
    const childId = record.child_id ? String(record.child_id) : null;
    const household = one("SELECT household_id FROM characters WHERE player_id = ?", playerId)?.household_id;
    if (!childId || !household) return;
    const home = one("SELECT location_id FROM households WHERE id = ?", household);
    const spouseId = spouseNpcId(playerId);
    run(
      "UPDATE npcs SET household_id = ?, location_id = ?, role = 'Adopted child', mother_id = ?, father_id = 'player' WHERE id = ?",
      household,
      String(home?.location_id ?? "ogene-villa"),
      spouseId,
      childId,
    );
    // Children under 12 have no phone of their own.
    const phoneShared = Number(record.child_age ?? 0) >= 12 ? 1 : 0;
    run(
      "INSERT OR IGNORE INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared) VALUES (?, ?, ?, 60, 10, 80, 90, 0, 0, 5, 'Your adopted child.', ?, 'family', 'close', ?)",
      randomUUID(),
      playerId,
      childId,
      now,
      phoneShared,
    );
    run("UPDATE adoptions SET stage = 'placement', stage_at = ?, note = ? WHERE id = ?", now, "Child placed in the household.", record.id);
    hook.recordEvent(playerId, "adoption.placed", { adoptionId: record.id, childId }, "player_action");
    return;
  }
  if (stage === "placement" && due(14)) {
    run("UPDATE adoptions SET stage = 'completed', stage_at = ?, note = ? WHERE id = ?", now, "Legal adoption completed. Birth record and adoption papers filed.", record.id);
    hook.notify(playerId, "mail", "Adoption completed", `${String(record.child_name)} is legally your child. The papers are filed at the registry.`, null, { sender: "Adoption registry", action: "/life?focus=family", priority: "high" });
    return;
  }
}

/** A court-approved child joins the family; the record stays permanent. */
export function adoptionForPlayer(playerId: string) {
  void SIM;
  return current(playerId);
}
