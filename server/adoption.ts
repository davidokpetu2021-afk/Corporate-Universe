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

const ORPHAN_NAMES: [string, string, number][] = [
  ["Temi", "female", 4],
  ["Chidi", "male", 6],
  ["Amara", "female", 2],
  ["Samuel", "male", 8],
  ["Blessing", "female", 5],
  ["Ifeanyi", "male", 3],
];

/** Put a small group of children in the home once. */
export function ensureOrphans(): void {
  const existing = Number(
    one("SELECT COUNT(*) AS n FROM npcs WHERE location_id = ? AND role = 'Child at Hope Harbour'", HOME)?.n ?? 0,
  );
  if (existing > 0) return;
  const used = new Set(many("SELECT name FROM npcs").map((n) => String(n.name)));
  for (const [first, gender, age] of ORPHAN_NAMES) {
    const name = `${first} Hope`;
    if (used.has(name)) continue;
    const birth = new Date(Date.now() - age * 365.25 * 86400000).toISOString();
    run(
      `INSERT INTO npcs (id, name, role, company_id, age, personality, bio, location_id, knowledge_scope,
         neighbourhood_id, health_status, extra, birth_date, gender, life_stage, stamina)
       VALUES (?, ?, 'Child at Hope Harbour', NULL, ?, 'Quiet with strangers.', ?, ?,
         'Hope Harbour, its staff and the other children.', 'railway-quarters', 'healthy', 1, ?, ?, ?, 100)`,
      `npc-orphan-${first.toLowerCase()}`,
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
    adoption: record
      ? {
          id: record.id,
          stage: record.stage,
          stageLabel: STEPS.find((s) => s.id === record.stage)?.label ?? String(record.stage),
          childName: record.child_name,
          childAge: record.child_age,
          stageAt: record.stage_at,
          waitUntil: record.wait_until,
          courtAt: record.court_at,
          approved: record.approved === null ? null : Number(record.approved) === 1,
          note: record.note,
        }
      : null,
    past,
    capacity: Number(one("SELECT COUNT(*) AS n FROM npcs WHERE location_id = ? AND role LIKE 'Child%'", HOME)?.n ?? 0),
  };
}

/** Start the process at the orphanage. All checks are paid up front. */
export function startAdoption(playerId: string) {
  ensureOrphans();
  const location = String(one("SELECT location_id FROM characters WHERE player_id = ?", playerId)?.location_id ?? "");
  if (location !== HOME) throw new RuleError("Ask in person at Hope Harbour Children's Home in Railway Quarters.");
  if (current(playerId)) throw new RuleError("Your adoption case is already open.");
  const now = gameHooks().getNow(playerId);
  const total = Object.values(ADOPTION_FEES).reduce((sum, value) => sum + value, 0);
  if (!gameHooks().charge(playerId, total, "adoption", "Adoption checks and legal costs", now)) {
    throw new RuleError(`The checks and legal work cost ₦${total.toLocaleString("en-NG")}. Your wallet is short.`);
  }
  const seed = hashText(playerId);
  const months = 6 + (seed % 13); // 6 to 18 months
  const waitUntil = new Date(Date.parse(now) + months * 30 * 86400000).toISOString();
  run(
    `INSERT INTO adoptions (id, player_id, stage, started_at, stage_at, wait_until, approved, note)
     VALUES (?, ?, 'inquiry', ?, ?, ?, NULL, ?)`,
    randomUUID(),
    playerId,
    now,
    now,
    waitUntil,
    `Inquiry opened. Expected wait: ${months} months. Approval is not guaranteed.`,
  );
  gameHooks().recordEvent(playerId, "adoption.started", { total, waitUntil }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    "Adoption case opened",
    `Hope Harbour accepted your inquiry and ₦${total.toLocaleString("en-NG")} in checks. The social worker will visit. The wait is about ${months} months, and the court may still refuse.`,
  );
  return { message: `Your adoption case is open. The wait is about ${months} months.` };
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
    const matched = many(
      "SELECT id, name, age, gender FROM npcs WHERE location_id = ? AND role LIKE 'Child%' AND death_date IS NULL ORDER BY age ASC",
      HOME,
    ).find((child) => !one("SELECT id FROM adoptions WHERE child_id = ?", child.id));
    if (!matched) {
      run("UPDATE adoptions SET stage = 'waiting', stage_at = ?, note = ? WHERE id = ?", now, "Home approved. No child matches yet; the case waits.", record.id);
      return;
    }
    run(
      "UPDATE adoptions SET stage = 'waiting', stage_at = ?, child_id = ?, child_name = ?, child_age = ?, child_gender = ?, note = ? WHERE id = ?",
      now,
      matched.id,
      matched.name,
      Number(matched.age),
      matched.gender,
      "Home approved. A child is matched. Court date waits for the legal period.",
      record.id,
    );
    hook.notify(playerId, "mail", "A child is matched", `${String(matched.name)} is proposed for your family. The court will decide after the waiting period.`, null, { sender: "Adoption registry", action: "/life?focus=adoption", priority: "high" });
    return;
  }
  if (stage === "waiting" && record.wait_until && now >= String(record.wait_until)) {
    run(
      "UPDATE adoptions SET stage = 'court', stage_at = ?, court_at = ?, note = ? WHERE id = ?",
      now,
      addDays(now, 21),
      "Waiting period over. The case is listed in court.",
      record.id,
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
    run(
      "INSERT OR IGNORE INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared) VALUES (?, ?, ?, 60, 10, 80, 90, 0, 0, 5, 'Your adopted child.', ?, 'family', 'close', 1)",
      randomUUID(),
      playerId,
      childId,
      now,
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
