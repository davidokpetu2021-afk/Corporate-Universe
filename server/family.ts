// Family life for CUNIVERSE: the marriage to the current spouse, up to two
// pregnancies, childbirth at a hospital, child costs and hospital care.
// The spouse is whoever the player married, not always Kemi.
//
// Pregnancy follows one state machine, in order:
// not-pregnant -> suspected -> confirmed -> first -> second -> third -> labour
// -> delivery -> postpartum -> complete. Every step is saved.
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { SIM } from "./sim.ts";
import { gameHooks, RuleError } from "./hooks.ts";
import { SCHOOLS } from "./world.ts";
import { applyAffectionChange, spouseNpcId, spouseOf } from "./romance.ts";
import { inheritedChildSeed } from "./portraits.ts";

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
function hashText(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) % 1000003;
  return hash;
}
function money(amount: number): string {
  return `₦${Math.round(amount).toLocaleString("en-NG")}`;
}

const PLAYER_FATHER = "player";

/** The spouse for this save, or null while the player is single. */
function spouseIdFor(playerId: string): string | null {
  return spouseNpcId(playerId);
}
/** First name of one NPC, for messages. */
function firstOf(npcId: string | null | undefined, fallback = "She"): string {
  if (!npcId) return fallback;
  const row = one("SELECT name FROM npcs WHERE id = ?", npcId);
  return String(row?.name ?? fallback).trim().split(/\s+/)[0] || fallback;
}

/** The player's saved game time. */
function nowOf(playerId: string): string {
  return gameHooks().getNow(playerId);
}

/** Make the married woman the spouse, open her own account and plan the first pregnancy. */
export function ensureMarriage(playerId: string): void {
  const spouseId = spouseIdFor(playerId);
  // Single players have no family to force. Old saves keep their Kemi marriage.
  if (!spouseId) return;
  const character = one(
    "SELECT c.first_name, c.surname, c.marital_status, c.married_at FROM characters c WHERE c.player_id = ?",
    playerId,
  );
  if (!character) return;
  const first = one("SELECT id, stage, plan_at FROM family_pregnancies WHERE player_id = ? AND number = 1", playerId);
  const planSane =
    !first ||
    first.stage !== "not-pregnant" ||
    !first.plan_at ||
    Date.parse(String(first.plan_at)) <= Date.UTC(2026, 0, 5) + SIM.firstConceptionMonths[1] * 32 * 86400000;
  const ready =
    String(character.marital_status) === "Married" &&
    Boolean(one("SELECT player_id FROM kemi_accounts WHERE player_id = ?", playerId)) &&
    Boolean(one("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ? AND kind = 'spouse'", playerId, spouseId)) &&
    planSane;
  if (ready && first) return;
  const save = one("SELECT now FROM saves WHERE player_id = ?", playerId);
  const now = String(save?.now ?? new Date().toISOString());
  run("UPDATE characters SET marital_status = 'Married' WHERE player_id = ?", playerId);
  const existing = one("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ?", playerId, spouseId);
  if (existing) {
    run(
      "UPDATE relationships SET kind = 'spouse', stage = 'close', trust = MAX(trust, 75), affection = MAX(affection, 70), phone_shared = 1 WHERE id = ?",
      existing.id,
    );
  } else {
    run(
      `INSERT INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared)
       VALUES (?, ?, ?, 80, 60, 70, 75, 0, 0, 40, 'Your spouse.', ?, 'spouse', 'close', 1)`,
      randomUUID(),
      playerId,
      spouseId,
      now,
    );
  }
  run(
    "INSERT OR IGNORE INTO kemi_accounts (player_id, balance, monthly_income, last_paid_period, created_at) VALUES (?, ?, ?, ?, ?)",
    playerId,
    250000,
    SIM.kemiMonthlyIncome,
    now.slice(0, 7),
    now,
  );
  const pregnancy = one(
    "SELECT id, stage, plan_at FROM family_pregnancies WHERE player_id = ? AND number = 1",
    playerId,
  );
  // Repair a plan that was set from the real clock instead of the game clock.
  if (pregnancy && pregnancy.stage === "not-pregnant" && pregnancy.plan_at) {
    const base = new Date(Date.UTC(2026, 0, 5)).getTime();
    const latest = base + SIM.firstConceptionMonths[1] * 32 * 86400000;
    if (Date.parse(String(pregnancy.plan_at)) > latest) {
      const seed = hashText(`${playerId}:first`);
      const gap = SIM.firstConceptionMonths[0] + (seed % (SIM.firstConceptionMonths[1] - SIM.firstConceptionMonths[0] + 1));
      run("UPDATE family_pregnancies SET plan_at = ? WHERE id = ?", addMonths(new Date(base).toISOString(), gap), pregnancy.id);
    }
  }
  if (!pregnancy) {
    // An old save without a recorded wedding date married at the game start.
    const marriedAt = character.married_at ? String(character.married_at) : new Date(Date.UTC(2026, 0, 5)).toISOString();
    run("UPDATE characters SET married_at = ? WHERE player_id = ? AND married_at IS NULL", marriedAt, playerId);
    // First conception is planned 9 to 18 months after the marriage starts.
    const seed = hashText(`${playerId}:first`);
    const gap = SIM.firstConceptionMonths[0] + (seed % (SIM.firstConceptionMonths[1] - SIM.firstConceptionMonths[0] + 1));
    const planAt = addMonths(marriedAt, gap);
    const household = one("SELECT household_id FROM characters WHERE player_id = ?", playerId)?.household_id ?? null;
    run(
      `INSERT INTO family_pregnancies (id, player_id, mother_id, father_id, household_id, stage, plan_at, number, created_at)
       VALUES (?, ?, ?, ?, ?, 'not-pregnant', ?, 1, ?)`,
      randomUUID(),
      playerId,
      spouseId,
      PLAYER_FATHER,
      household,
      planAt,
      now,
    );
  }
}

/** The newest pregnancy row for a player. */
function currentPregnancy(playerId: string): Row | undefined {
  return one(
    "SELECT * FROM family_pregnancies WHERE player_id = ? AND stage NOT IN ('complete') ORDER BY number DESC LIMIT 1",
    playerId,
  );
}

const LEAVE_STAGES = "('confirmed','first','second','third','labour','delivery','postpartum')";

/** Maternity leave details for one player's spouse. */
export function kemiMaternity(playerId: string): { onLeave: boolean; until: string | null } {
  const spouseId = spouseIdFor(playerId);
  if (!spouseId) return { onLeave: false, until: null };
  const pregnancy = one(
    `SELECT stage, due_at, delivered_at FROM family_pregnancies
     WHERE player_id = ? AND mother_id = ? AND stage IN ${LEAVE_STAGES} ORDER BY number DESC LIMIT 1`,
    playerId,
    spouseId,
  );
  if (!pregnancy) return { onLeave: false, until: null };
  const until = pregnancy.delivered_at
    ? addDays(String(pregnancy.delivered_at), SIM.postpartumWeeks * 7)
    : pregnancy.due_at
      ? addDays(String(pregnancy.due_at), 84)
      : null;
  return { onLeave: true, until };
}

/** True while this player's Kemi is pregnant or on maternity leave. */
export function kemiOnLeave(playerId: string): boolean {
  return kemiMaternity(playerId).onLeave;
}

/** The spouse's day while she is expecting. Null means her normal routine applies. */
export function kemiRoutine(now: string, homeLocation?: string, playerId?: string): { location: string; activity: string } | null {
  if (!playerId) return null;
  const spouseId = spouseIdFor(playerId);
  if (!spouseId) return null;
  const pregnancy = one(
    `SELECT * FROM family_pregnancies WHERE player_id = ? AND mother_id = ? AND stage IN ${LEAVE_STAGES} ORDER BY number DESC LIMIT 1`,
    playerId,
    spouseId,
  );
  if (!pregnancy) return null;
  if (pregnancy.stage === "labour" || pregnancy.stage === "delivery") {
    return { location: String(pregnancy.hospital_id ?? SIM.maternityHospitals[0]), activity: "in labour at the hospital" };
  }
  // Only this player's own appointment takes her to the hospital, and only
  // around the visit time, not for days after it.
  const visitFrom = new Date(Date.parse(now) - 2 * 3600_000).toISOString();
  const visit = one(
    `SELECT hospital_id FROM hospital_visits WHERE player_id = ? AND patient_id = ? AND type IN ('antenatal','scan')
       AND status != 'cancelled' AND scheduled_at <= ? AND scheduled_at > ? ORDER BY scheduled_at DESC LIMIT 1`,
    playerId,
    spouseId,
    now,
    visitFrom,
  );
  if (visit) return { location: String(visit.hospital_id), activity: "at an antenatal appointment" };
  // On maternity leave she stays home all day, not only in work hours.
  const home = homeLocation
    ? { location_id: homeLocation }
    : one("SELECT h.location_id FROM characters c JOIN households h ON h.id = c.household_id WHERE c.player_id = ?", playerId);
  return { location: String(home?.location_id ?? "ogene-villa"), activity: "resting at home on maternity leave" };
}

const SCAN_FINDINGS = [
  "Single live fetus. Crown-rump length matches the date. Heartbeat seen and regular.",
  "Single live fetus, cephalic presentation. Placenta clear of the cervix. Fluid volume normal.",
  "Fetal growth on the expected curve. All limbs and organs seen. No anomaly found.",
];
const MATERNITY_REPORTS = [
  "Mother and baby are stable. Blood pressure normal. Feeding started well.",
  "Delivered safely. Baby cried at once and fed within the hour. Mother is stable.",
  "No complications during labour. Baby is healthy. Mother needs rest and iron.",
];

/** Schedule the routine antenatal and scan visits for one pregnancy. */
function scheduleAntenatal(playerId: string, pregnancy: Row): void {
  const conceivedAt = String(pregnancy.conceived_at);
  const hospital = SIM.maternityHospitals[hashText(String(pregnancy.id)) % SIM.maternityHospitals.length];
  const motherId = String(pregnancy.mother_id);
  const name = String(one("SELECT name FROM npcs WHERE id = ?", motherId)?.name ?? "Your spouse");
  const motherFirst = firstOf(motherId, "Your spouse");
  const meetings: { week: number; type: "antenatal" | "scan"; department: string; fee: number }[] = [
    { week: 12, type: "scan", department: "Ultrasound", fee: SIM.medicalFees.scan },
    { week: 16, type: "antenatal", department: "Antenatal clinic", fee: SIM.medicalFees.antenatal },
    { week: 20, type: "scan", department: "Ultrasound", fee: SIM.medicalFees.scan },
    { week: 24, type: "antenatal", department: "Antenatal clinic", fee: SIM.medicalFees.antenatal },
    { week: 28, type: "antenatal", department: "Antenatal clinic", fee: SIM.medicalFees.antenatal },
    { week: 32, type: "scan", department: "Ultrasound", fee: SIM.medicalFees.scan },
    { week: 36, type: "antenatal", department: "Antenatal clinic", fee: SIM.medicalFees.antenatal },
  ];
  for (const meeting of meetings) {
    const at = addDays(conceivedAt, meeting.week * 7);
    const exists = one("SELECT id FROM hospital_visits WHERE player_id = ? AND pregnancy_id = ? AND type = ? AND scheduled_at = ?", playerId, pregnancy.id, meeting.type, at);
    if (exists) continue;
    run(
      `INSERT INTO hospital_visits (id, player_id, patient_id, patient_name, relationship, hospital_id, department, type,
         status, scheduled_at, clinician, pregnancy_id, created_at)
       VALUES (?, ?, ?, ?, 'Spouse', ?, ?, ?, 'scheduled', ?, ?, ?, ?)`,
      randomUUID(),
      playerId,
      motherId,
      name,
      hospital,
      meeting.department,
      meeting.type,
      at,
      meeting.type === "scan" ? "Dr. Amaka Obi, sonographer" : "Dr. Halima Sani, obstetrician",
      pregnancy.id,
      conceivedAt,
    );
    // The appointment belongs in her calendar as well as the hospital record.
    const title = `${meeting.type === "scan" ? "Scan" : "Antenatal"} - ${motherFirst}`;
    const inCalendar = one(
      "SELECT id FROM calendar_events WHERE player_id = ? AND title = ? AND start_time = ?",
      playerId,
      title,
      at,
    );
    if (!inCalendar) {
      run(
        `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status)
         VALUES (?, ?, 'medical', ?, ?, ?, ?, ?, 'scheduled')`,
        randomUUID(),
        playerId,
        title,
        `${motherFirst}'s ${meeting.type === "scan" ? "ultrasound scan" : "antenatal check"} at ${hospital.replace(/-/g, " ")}. ${name} must attend in person.`,
        at,
        at,
        hospital,
      );
    }
  }
}

/** Add a medical bill for one completed visit. */
function raiseBill(playerId: string, visit: Row, amount: number, title: string, items: string[], now: string): string {
  const hook = gameHooks();
  const deadline = new Date(Date.parse(now) + SIM.medicalBillHours * 3600000).toISOString();
  const id = randomUUID();
  run(
    `INSERT INTO medical_bills (id, player_id, visit_id, patient_id, title, hospital_id, items, amount, player_share, employer_share,
       issued_at, deadline_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'unpaid')`,
    id,
    playerId,
    visit.id,
    visit.patient_id,
    title,
    visit.hospital_id,
    JSON.stringify(items),
    amount,
    now,
    deadline,
  );
  hook.notify(
    playerId,
    "hospital",
    `Hospital bill - ${title}`,
    `${money(amount)} is due for ${visit.patient_name}. Open the Hospital app to pay or read the report within ${SIM.medicalBillHours} hours. The bill settles itself after the deadline.`,
    null,
    {
      sender: "Hospital billing",
      action: "/phone/hospital",
      attachment: { label: "Medical report", kind: "report", ref: `visit-${String(visit.id)}` },
      priority: "high",
    },
  );
  return id;
}

/** A child is born at the hospital, with a unique identity. */
function deliverChild(playerId: string, pregnancy: Row, now: string): void {
  const motherId = String(pregnancy.mother_id);
  const motherFirst = firstOf(motherId, "Your spouse");
  const mother = one("SELECT name, household_id FROM npcs WHERE id = ?", motherId);
  const character = one("SELECT surname, household_id FROM characters WHERE player_id = ?", playerId);
  const surname = String(character?.surname ?? "Adeyemi");
  const household = String(character?.household_id ?? mother?.household_id ?? pregnancy.household_id ?? "");
  const home = one("SELECT location_id FROM households WHERE id = ?", household);
  const babies = Math.max(1, Math.min(2, Number(pregnancy.babies ?? 1)));
  const ids: string[] = [];
  for (let index = 0; index < babies; index += 1) {
    const id = `npc-child-${randomUUID().slice(0, 8)}`;
    const gender = Math.random() < 0.5 ? "female" : "male";
    run(
      `INSERT INTO npcs (id, name, role, company_id, age, personality, bio, location_id, knowledge_scope,
         neighbourhood_id, health_status, extra, birth_date, gender, life_stage, household_id, mother_id, father_id, stamina)
       VALUES (?, ?, 'Baby', NULL, 0, 'New to the world.', ?, ?, ?, 'new-market-gardens', 'healthy', 1, ?, ?, 'infant', ?, ?, ?, 100)`,
      id,
      `Baby ${surname}`,
      `${now.slice(0, 4)} baby of ${motherFirst} and ${character?.surname ?? "the family"}.`,
      String(home?.location_id ?? "ogene-villa"),
      "Nothing yet. A baby.",
      now,
      gender,
      household,
      motherId,
      PLAYER_FATHER,
    );
    run(
      `INSERT INTO npc_life_events (id, npc_id, type, detail, created_at) VALUES (?, ?, 'life.born', ?, ?)`,
      randomUUID(),
      id,
      `Born at ${String(pregnancy.hospital_id ?? "the hospital").replace(/-/g, " ")} to ${motherFirst}.`,
      now,
    );
    // The child is a family contact with a fresh record.
    run(
      `INSERT OR IGNORE INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared)
       VALUES (?, ?, ?, 60, 10, 80, 90, 0, 0, 5, 'Your child.', ?, 'family', 'close', 1)`,
      randomUUID(),
      playerId,
      id,
      now,
    );
    // The baby takes looks from the mother and the player.
    const lookSeed = inheritedChildSeed([motherId], playerId, id);
    if (lookSeed) run("UPDATE npcs SET portrait_seed = ? WHERE id = ?", lookSeed, id);
    ids.push(id);
  }
  if (ids.length > 0) {
    run("UPDATE npcs SET role = 'Baby · naming pending' WHERE id IN (" + ids.map(() => "?").join(",") + ")", ...ids);
  }
  // Visits that fall after the birth are cancelled, not left pending.
  run(
    "UPDATE hospital_visits SET status = 'cancelled' WHERE player_id = ? AND pregnancy_id = ? AND status = 'scheduled' AND scheduled_at > ?",
    playerId,
    pregnancy.id,
    now,
  );
  run(
    "UPDATE family_pregnancies SET stage = 'delivery', delivered_at = ?, child_id = ?, naming_pending = 1, hospital_id = ? WHERE id = ?",
    now,
    ids[0] ?? null,
    pregnancy.hospital_id,
    pregnancy.id,
  );
  const visit = one("SELECT * FROM hospital_visits WHERE player_id = ? AND pregnancy_id = ? AND type = 'delivery'", playerId, pregnancy.id);
  const report = `${MATERNITY_REPORTS[hashText(String(pregnancy.id)) % MATERNITY_REPORTS.length]} ${babies === 2 ? "Twins were delivered." : "One baby was delivered."} Discharge after review. Keep the postnatal appointment.`;
  if (visit) {
    run(
      "UPDATE hospital_visits SET status = 'completed', attended_at = ?, findings = ?, instructions = ?, follow_up_at = ? WHERE id = ?",
      now,
      report,
      "Rest, feed the baby, attend the postnatal check in 6 weeks.",
      addDays(now, 42),
      visit.id,
    );
    const amount = SIM.medicalFees.delivery * babies;
    const billId = raiseBill(playerId, visit, amount, "Delivery and postnatal care", ["Delivery", "Ward", "Baby check"], now);
    run("UPDATE hospital_visits SET bill_id = ? WHERE id = ?", billId, visit.id);
  }
  const hook = gameHooks();
  hook.recordEvent(playerId, "family.birth", { pregnancyId: pregnancy.id, children: ids, babies }, "simulation");
  hook.notify(
    playerId,
    "hospital",
    babies === 2 ? "Twins at the hospital" : "A baby at the hospital",
    `${motherFirst} delivered safely at the hospital. Open the Hospital app to read the report, pay the bill and name the ${babies === 2 ? "babies" : "baby"}.`,
    null,
    {
      sender: "Hospital",
      action: "/phone/hospital",
      attachment: { label: "Delivery report", kind: "report", ref: `pregnancy-${String(pregnancy.id)}` },
      priority: "high",
    },
  );
}

/** Move one pregnancy forward for a day. */
export function advanceFamily(playerId: string, now: string): void {
  ensureMarriage(playerId);
  const pregnancy = currentPregnancy(playerId);
  if (!pregnancy) return;
  const hook = gameHooks();
  const stage = String(pregnancy.stage);
  const motherId = String(pregnancy.mother_id);
  const motherFirst = firstOf(motherId, "Your spouse");

  if (stage === "not-pregnant" && pregnancy.plan_at && now >= String(pregnancy.plan_at)) {
    const conceived = String(pregnancy.plan_at);
    const due = addDays(conceived, SIM.gestationWeeks * 7);
    const twins = (hashText(String(pregnancy.id)) % 1000) < 35 ? 2 : 1;
    run(
      "UPDATE family_pregnancies SET stage = 'suspected', conceived_at = ?, due_at = ?, babies = ?, household_id = ? WHERE id = ?",
      conceived,
      due,
      twins,
      one("SELECT household_id FROM characters WHERE player_id = ?", playerId)?.household_id ?? pregnancy.household_id,
      pregnancy.id,
    );
    const fresh = one("SELECT * FROM family_pregnancies WHERE id = ?", pregnancy.id)!;
    scheduleAntenatal(playerId, fresh);
    run(
      `INSERT INTO npc_life_events (id, npc_id, type, detail, created_at) VALUES (?, ?, 'life.pregnancy', ?, ?)`,
      randomUUID(),
      motherId,
      `${motherFirst} may be pregnant.`,
      conceived,
    );
    hook.notify(playerId, "hospital", `${motherFirst} may be pregnant`, `${motherFirst} missed her period. A test at the clinic will confirm it.`, null, {
      sender: "Family clinic",
      action: "/phone/hospital",
    });
    return;
  }

  const conceivedAt = pregnancy.conceived_at ? String(pregnancy.conceived_at) : null;
  const weeks = conceivedAt ? Math.floor((Date.parse(now) - Date.parse(conceivedAt)) / (7 * 86400000)) : 0;

  // Antenatal and scan visits that the time has passed become attended.
  for (const visit of many(
    "SELECT * FROM hospital_visits WHERE player_id = ? AND pregnancy_id = ? AND status = 'scheduled' AND scheduled_at <= ?",
    playerId,
    pregnancy.id,
    now,
  )) {
    const type = String(visit.type);
    const findings =
      type === "scan"
        ? `${SCAN_FINDINGS[hashText(String(visit.id)) % SCAN_FINDINGS.length]}${Number(pregnancy.babies) === 2 ? " Two heartbeats seen. Twins." : ""}`
        : "Blood pressure normal. Weight gain on track. Baby growing well. Iron and folic acid given.";
    run(
      "UPDATE hospital_visits SET status = 'completed', attended_at = ?, findings = ?, instructions = ?, follow_up_at = ? WHERE id = ?",
      String(visit.scheduled_at),
      findings,
      type === "scan" ? "Keep the next antenatal date. Bring this report." : "Take the tablets daily. Come back at the next date.",
      addDays(String(visit.scheduled_at), 28),
      visit.id,
    );
    const fee = type === "scan" ? SIM.medicalFees.scan : SIM.medicalFees.antenatal;
    const billId = raiseBill(playerId, visit, fee, type === "scan" ? "Ultrasound scan" : "Antenatal visit", [type === "scan" ? "Ultrasound scan" : "Antenatal consultation"], now);
    run("UPDATE hospital_visits SET bill_id = ? WHERE id = ?", billId, visit.id);
  }

  if (stage === "suspected" && weeks >= 1) {
    run("UPDATE family_pregnancies SET stage = 'confirmed' WHERE id = ?", pregnancy.id);
    // Her shared work record stays active. Leave is read per player from this pregnancy.
    hook.notify(playerId, "hospital", "Pregnancy confirmed", `The clinic confirmed ${motherFirst}'s pregnancy. She has started maternity leave.`, null, {
      sender: "Antenatal clinic",
      action: "/phone/hospital",
      priority: "high",
    });
  }

  const nextStage = weeks < 14 ? "first" : weeks < 28 ? "second" : "third";
  if (["confirmed", "first", "second", "third"].includes(stage) && stage !== nextStage) {
    run("UPDATE family_pregnancies SET stage = ? WHERE id = ?", nextStage, pregnancy.id);
  }

  // Labour: she is admitted at the hospital at the due date.
  if (pregnancy.due_at && now >= String(pregnancy.due_at) && ["confirmed", "first", "second", "third"].includes(stage)) {
    const hospital = SIM.maternityHospitals[hashText(String(pregnancy.id)) % SIM.maternityHospitals.length];
    const name = String(one("SELECT name FROM npcs WHERE id = ?", motherId)?.name ?? "Your spouse");
    const exists = one("SELECT id FROM hospital_visits WHERE player_id = ? AND pregnancy_id = ? AND type = 'delivery'", playerId, pregnancy.id);
    if (!exists) {
      run(
        `INSERT INTO hospital_visits (id, player_id, patient_id, patient_name, relationship, hospital_id, department, type,
           status, scheduled_at, admitted_at, clinician, pregnancy_id, created_at)
         VALUES (?, ?, ?, ?, 'Spouse', ?, 'Maternity', 'delivery', 'admitted', ?, ?, 'Midwife in charge', ?, ?)`,
        randomUUID(),
        playerId,
        motherId,
        name,
        hospital,
        now,
        now,
        pregnancy.id,
        now,
      );
      hook.notify(
        playerId,
        "hospital",
        `${motherFirst} has arrived at the hospital`,
        `${motherFirst} is at ${hospital.replace(/-/g, " ")} in labour. Open the Hospital app to see her ward and travel there to be with her.`,
        null,
        { sender: "Hospital", action: "/phone/hospital", priority: "high" },
      );
    }
    run("UPDATE family_pregnancies SET stage = 'labour', hospital_id = ?, labour_at = ? WHERE id = ?", hospital, now, pregnancy.id);
    return;
  }

  if (stage === "labour" && pregnancy.labour_at && Date.parse(now) - Date.parse(String(pregnancy.labour_at)) >= 8 * 3600000) {
    deliverChild(playerId, pregnancy, now);
    return;
  }

  if (stage === "delivery" && pregnancy.delivered_at) {
    // Keep the shared Kemi row untouched. Her home is resolved per player.
    run("UPDATE family_pregnancies SET stage = 'postpartum' WHERE id = ?", pregnancy.id);
    return;
  }

  if (stage === "postpartum" && pregnancy.delivered_at) {
    const weeksAfter = (Date.parse(now) - Date.parse(String(pregnancy.delivered_at))) / (7 * 86400000);
    if (weeksAfter >= SIM.postpartumWeeks) {
      run("UPDATE family_pregnancies SET stage = 'complete' WHERE id = ?", pregnancy.id);
      hook.notify(playerId, "mail", `${motherFirst} is back at work`, `Postpartum recovery is over. ${motherFirst} is back at her workplace.`, null, {
        sender: "Human resources",
        action: "/life?focus=family",
      });
      if (Number(pregnancy.number) < SIM.lifetimePregnancies) {
        const delivered = String(pregnancy.delivered_at);
        const seed = hashText(`${playerId}:second`);
        const gap = SIM.secondConceptionMonthsAfterBirth[0] + (seed % (SIM.secondConceptionMonthsAfterBirth[1] - SIM.secondConceptionMonthsAfterBirth[0] + 1));
        const household = one("SELECT household_id FROM characters WHERE player_id = ?", playerId)?.household_id ?? null;
        run(
          `INSERT INTO family_pregnancies (id, player_id, mother_id, father_id, household_id, stage, plan_at, number, created_at)
           VALUES (?, ?, ?, ?, ?, 'not-pregnant', ?, ?, ?)`,
          randomUUID(),
          playerId,
          motherId,
          PLAYER_FATHER,
          household,
          addMonths(delivered, gap),
          Number(pregnancy.number) + 1,
          now,
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Money: hospital bills and the shared cost of a child
// ---------------------------------------------------------------------------

function wallet(playerId: string): number {
  return Number(
    one(
      "SELECT COALESCE(SUM(t.amount), 0) AS total FROM transactions t JOIN ledger_accounts a ON a.id = t.account_id WHERE t.player_id = ? AND a.kind = 'personal' AND t.status = 'posted'",
      playerId,
    )?.total ?? 0,
  );
}

/** Pay one hospital bill from the wallet. */
export function payMedicalBill(playerId: string, billId: unknown): { message: string } {
  if (typeof billId !== "string") throw new RuleError("Choose a bill.");
  const bill = one("SELECT * FROM medical_bills WHERE id = ? AND player_id = ?", billId, playerId);
  if (!bill) throw new RuleError("Bill not found.");
  if (bill.status === "paid") throw new RuleError("This bill is already paid.");
  const hook = gameHooks();
  const now = nowOf(playerId);
  const amount = Number(bill.amount);
  if (!hook.charge(playerId, amount, "hospital", `Hospital bill - ${bill.title}`, now)) {
    throw new RuleError(`This bill is ${money(amount)}. Your wallet is short.`);
  }
  run("UPDATE medical_bills SET status = 'paid', paid_at = ?, player_share = ? WHERE id = ?", now, amount, bill.id);
  hook.notify(playerId, "bank", "Hospital bill paid", `${money(amount)} paid for ${bill.title}.`, null);
  return { message: `${bill.title} paid. ${money(amount)} left your wallet.` };
}

/**
 * At the deadline a bill settles by itself: from the wallet first, then an
 * employer advance with half recovered from salary, then debt enforcement.
 */
export function settleMedicalBills(playerId: string, now: string): void {
  const hook = gameHooks();
  for (const bill of many(
    "SELECT * FROM medical_bills WHERE player_id = ? AND status = 'unpaid' AND deadline_at <= ?",
    playerId,
    now,
  )) {
    const amount = Number(bill.amount);
    if (hook.charge(playerId, amount, "hospital", `Hospital bill - ${bill.title}`, now)) {
      run("UPDATE medical_bills SET status = 'paid', paid_at = ?, player_share = ? WHERE id = ?", now, amount, bill.id);
      continue;
    }
    const employment = one(
      "SELECT id, salary FROM employments WHERE person_id = ? AND person_kind = 'player' AND status IN ('active','probation','leave') ORDER BY start_date DESC LIMIT 1",
      playerId,
    );
    if (employment) {
      const employer = Math.round(amount * 0.5);
      const share = amount - employer;
      hook.credit(playerId, employer, "welfare", `Employer medical advance - ${bill.title}`, now);
      const available = Math.max(0, wallet(playerId));
      const paid = Math.min(available, share);
      if (paid > 0) hook.charge(playerId, paid, "hospital", `Your share - ${bill.title}`, now);
      const recovered = share - paid;
      if (recovered > 0) {
        run("UPDATE employments SET salary_deduction = salary_deduction + ? WHERE id = ?", Math.round(recovered), employment.id);
      }
      run(
        "UPDATE medical_bills SET status = 'employer_settled', paid_at = ?, employer_share = ?, player_share = ?, note = ? WHERE id = ?",
        now,
        employer,
        share,
        `Employer paid ${money(employer)}. Your share ${money(share)}${recovered > 0 ? `, with ${money(recovered)} recovered from salary` : ""}.`,
        bill.id,
      );
      hook.recordEvent(playerId, "finance.medical_advance", { billId: bill.id, employer, share, recovered }, "simulation");
      hook.notify(playerId, "bank", "Medical bill settled", `The employer paid ${money(employer)} as an advance. Your share is ${money(share)}${recovered > 0 ? `, recovered from your next salary` : ""}.`, null);
      continue;
    }
    // No employer: the liability stays on record and enforcement starts.
    const expiresAt = addDays(String(bill.deadline_at), SIM.medicalEnforcementDays);
    run(
      "UPDATE medical_bills SET status = 'enforced', note = ? WHERE id = ?",
      `Unpaid. Debt recorded. Enforcement starts on ${expiresAt.slice(0, 10)}.`,
      bill.id,
    );
    run(
      `INSERT INTO loans (id, player_id, amount, interest_rate, term_days, disbursed_at, due_at, status, decision_note)
       VALUES (?, ?, ?, 0, ?, ?, ?, 'overdue', ?)`,
      randomUUID(),
      playerId,
      amount,
      SIM.medicalEnforcementDays,
      now,
      expiresAt,
      `Medical debt for ${bill.title}.`,
    );
    hook.recordEvent(playerId, "finance.medical_debt", { billId: bill.id, amount, expiresAt }, "simulation");
    hook.notify(playerId, "hospital", "Medical debt recorded", `${money(amount)} is unpaid. Enforcement starts in ${SIM.medicalEnforcementDays} days.`, null, { sender: "Hospital billing", action: "/phone/hospital" });
  }
  // The court acts when an enforced bill is still unpaid after enforcement.
  const unpaid = many(
    "SELECT * FROM medical_bills WHERE player_id = ? AND status = 'enforced' AND note LIKE ?",
    playerId,
    "%Enforcement starts%",
  );
  for (const bill of unpaid) {
    const enforcementAt = String(bill.note).match(/Enforcement starts on (\d{4}-\d{2}-\d{2})/)?.[1];
    if (!enforcementAt) continue;
    if (now.slice(0, 10) < enforcementAt) continue;
    const character = one("SELECT jail_until FROM characters WHERE player_id = ?", playerId);
    if (character?.jail_until && Date.parse(String(character.jail_until)) > Date.parse(now)) continue;
    if (wallet(playerId) >= Number(bill.amount)) continue;
    const days = SIM.medicalSentenceDays[0] + (hashText(String(bill.id)) % (SIM.medicalSentenceDays[1] - SIM.medicalSentenceDays[0] + 1));
    const until = addDays(now, days);
    run("UPDATE characters SET jail_until = ?, jail_reason = ? WHERE player_id = ?", until, `an unpaid hospital bill (${bill.title})`, playerId);
    run("UPDATE medical_bills SET note = ? WHERE id = ?", `Unpaid after enforcement. Custodial order for ${days} days from ${now.slice(0, 10)}.`, bill.id);
    hook.recordEvent(playerId, "finance.medical_court", { billId: bill.id, until, days }, "simulation");
    hook.notify(
      playerId,
      "hospital",
      "Court order - unpaid hospital bill",
      `The hospital bill stayed unpaid after enforcement. This is a game rule: ${days} days in custody. The debt stays on your record.`,
      null,
      { sender: "Hospital billing", action: "/phone/hospital" },
    );
  }
}

/** Kemi pays her own bills and earns her own income each month. */
function kemiMonth(playerId: string, now: string): void {
  const account = one("SELECT * FROM kemi_accounts WHERE player_id = ?", playerId);
  if (!account) return;
  const period = now.slice(0, 7);
  if (account.last_paid_period === period) return;
  const onLeave = kemiOnLeave(playerId);
  const income = Math.round(Number(account.monthly_income) * (onLeave ? 0.5 : 1));
  run(
    "UPDATE kemi_accounts SET balance = balance + ?, last_paid_period = ? WHERE player_id = ?",
    income,
    period,
    playerId,
  );
}

/** School fees for the children in the household, one bill for each term. */
export function schoolBills(
  playerId: string,
  period: string,
  now: string,
): { kind: string; title: string; provider: string; amount: number; dueAt: string }[] {
  const month = Number(period.slice(5, 7));
  if (month !== 1 && month !== 9) return [];
  const household = one("SELECT household_id FROM characters WHERE player_id = ?", playerId)?.household_id ?? null;
  if (!household) return [];
  const children = many(
    "SELECT id, name, school_id FROM npcs WHERE death_date IS NULL AND household_id = ? AND age >= ? AND age < ? AND school_id IS NOT NULL",
    household,
    SIM.schoolStartAge,
    SIM.schoolEndAge,
  );
  const bills: { kind: string; title: string; provider: string; amount: number; dueAt: string }[] = [];
  for (const child of children) {
    const school = SCHOOLS.find((s) => s.id === String(child.school_id));
    if (!school) continue;
    const kind = `school_fees_${String(child.id).slice(0, 8)}`;
    if (one("SELECT id FROM player_bills WHERE player_id = ? AND kind = ? AND period = ?", playerId, kind, period)) continue;
    const term = month === 1 ? "Second term" : "First term";
    const amount = Math.round(Number(school.fee) / 2);
    bills.push({
      kind,
      title: `${school.name} - ${term} (${String(child.name)})`,
      provider: school.name,
      amount,
      dueAt: new Date(Date.parse(`${period}-01T00:00:00.000Z`) + 9 * 86400000).toISOString(),
    });
    gameHooks().notify(
      playerId,
      "mail",
      `School fee notice - ${String(child.name)}`,
      `${term} at ${school.name} costs ${money(amount)}. The bill is due in the Bills app.`,
      null,
      {
        sender: school.name,
        action: "/phone/bills",
        attachment: { label: "School fee notice", kind: "invoice", ref: `${kind}-${period}` },
        priority: "high",
      },
    );
  }
  return bills;
}

/** Monthly child costs, split by both incomes. Kemi pays at most 40%. */
export function childBills(playerId: string, period: string, now: string) {
  // Pay once for the month. The daily bill check must not charge her again.
  if (one("SELECT id FROM player_bills WHERE player_id = ? AND kind = 'child_costs' AND period = ?", playerId, period)) {
    return [] as { kind: string; title: string; provider: string; amount: number; dueAt: string }[];
  }
  const household = one("SELECT household_id FROM characters WHERE player_id = ?", playerId)?.household_id ?? null;
  const children = household
    ? Number(
        one("SELECT COUNT(*) AS n FROM npcs WHERE death_date IS NULL AND age < 18 AND household_id = ?", household)?.n ?? 0,
      )
    : 0;
  if (children === 0) return [] as { kind: string; title: string; provider: string; amount: number; dueAt: string }[];
  kemiMonth(playerId, now);
  const total = SIM.childMonthlyCost * children;
  const employment = one(
    "SELECT salary FROM employments WHERE person_id = ? AND person_kind = 'player' AND status IN ('active','probation') ORDER BY start_date DESC LIMIT 1",
    playerId,
  );
  const playerIncome = Number(employment?.salary ?? 0);
  const kemi = one("SELECT monthly_income FROM kemi_accounts WHERE player_id = ?", playerId);
  const kemiIncome = Number(kemi?.monthly_income ?? SIM.kemiMonthlyIncome) * (kemiOnLeave(playerId) ? 0.5 : 1);
  const combined = playerIncome + kemiIncome;
  let kemiShare = combined > 0 ? (total * kemiIncome) / combined : 0;
  kemiShare = Math.min(kemiShare, total * SIM.kemiContributionCap);
  // If Kemi cannot pay, the household carries the rest.
  const kemiBalance = Number(one("SELECT balance FROM kemi_accounts WHERE player_id = ?", playerId)?.balance ?? 0);
  const kemiPaid = Math.min(kemiBalance, Math.round(kemiShare));
  if (kemiPaid > 0) run("UPDATE kemi_accounts SET balance = balance - ? WHERE player_id = ?", kemiPaid, playerId);
  const playerShare = Math.round(total - kemiPaid);
  const dueAt = new Date(Date.parse(`${period}-01T00:00:00.000Z`) + 9 * 86400000).toISOString();
  return [
    {
      kind: "child_costs",
      title: `Child costs (${children} ${children === 1 ? "child" : "children"})`,
      provider: "Household",
      amount: playerShare,
      dueAt,
    },
  ];
}

// ---------------------------------------------------------------------------
// Read views for the family and hospital screens
// ---------------------------------------------------------------------------

export function familyOverview(playerId: string) {
  ensureMarriage(playerId);
  const now = nowOf(playerId);
  const pregnancy = currentPregnancy(playerId);
  const household = one("SELECT household_id FROM characters WHERE player_id = ?", playerId)?.household_id ?? null;
  const children = household
    ? many(
        "SELECT id, name, gender, birth_date, life_stage, health_status FROM npcs WHERE death_date IS NULL AND household_id = ? AND age < 18 ORDER BY birth_date DESC",
        household,
      )
    : [];
  const spouse = spouseOf(playerId);
  const account = one("SELECT balance, monthly_income FROM kemi_accounts WHERE player_id = ?", playerId);
  const spouseInfo = spouse
    ? {
        id: String(spouse.npc_id),
        name: String(spouse.name),
        role: String(spouse.role ?? ""),
        onLeave: kemiOnLeave(playerId),
        balance: Number(account?.balance ?? 0),
        monthlyIncome: Number(account?.monthly_income ?? 0),
      }
    : null;
  const expecting = pregnancy && ["suspected", "confirmed", "first", "second", "third"].includes(String(pregnancy.stage));
  const weeks =
    expecting && pregnancy?.conceived_at
      ? Math.min(40, Math.floor((Date.parse(now) - Date.parse(String(pregnancy.conceived_at))) / (7 * 86400000)))
      : null;
  const visits = many(
    "SELECT * FROM hospital_visits WHERE player_id = ? ORDER BY scheduled_at DESC LIMIT 20",
    playerId,
  );
  const medicalBills = many(
    "SELECT id, title, amount, status, deadline_at, issued_at, note FROM medical_bills WHERE player_id = ? ORDER BY issued_at DESC LIMIT 20",
    playerId,
  ).map((bill) => ({
    ...bill,
    id: bill.id,
    hoursLeft: Math.max(0, Math.ceil((Date.parse(String(bill.deadline_at)) - Date.parse(now)) / 3600000)),
  }));
  return {
    now,
    married: Boolean(spouseInfo),
    single: !spouseInfo,
    spouse: spouseInfo,
    // Kept for older screens. It now carries the current spouse, not always Kemi.
    kemi: spouseInfo ?? { name: "", role: "", onLeave: false, balance: 0, monthlyIncome: 0 },
    pregnancy: pregnancy
      ? {
          id: pregnancy.id,
          stage: pregnancy.stage,
          number: pregnancy.number,
          weeks,
          babies: Number(pregnancy.babies ?? 1),
          dueAt: pregnancy.due_at,
          hospitalId: pregnancy.hospital_id,
          childId: pregnancy.child_id,
          namingPending: Number(pregnancy.naming_pending) === 1,
          planAt: pregnancy.plan_at,
        }
      : null,
    children,
    medicalBills,
    upcoming: visits.filter((v) => v.status === "scheduled").slice(0, 5),
  };
}

/** The hospital card: only for the hospital the player stands in. */
export function hospitalOverview(playerId: string) {
  const hook = gameHooks();
  const now = hook.getNow(playerId);
  const character = one("SELECT location_id, terminal_illness_until, game_over_at, final_care_day FROM characters WHERE player_id = ?", playerId);
  const terminalUntil = character?.terminal_illness_until ? String(character.terminal_illness_until) : null;
  const finalDaysLeft = terminalUntil ? Math.max(0, Math.ceil((Date.parse(terminalUntil) - Date.parse(now)) / 86400000)) : null;
  const finalCareDoneToday = String(character?.final_care_day ?? "") === String(now).slice(0, 10);
  const hospital = String(character?.location_id ?? "");
  const names: Record<string, string> = {
    "meridian-general-hospital": "Meridian General Hospital",
    "palm-grove-private-clinic": "Palm Grove Private Clinic",
    "railway-maternity-clinic": "Railway Maternity & Child Clinic",
  };
  if (!names[hospital]) {
    return {
      atHospital: false,
      hospitalId: null,
      hospitalName: null,
      patients: [],
      bills: [],
      note: "Open a hospital in World to see the family ward.",
      terminalIllnessUntil: terminalUntil,
      gameOverAt: character?.game_over_at ? String(character.game_over_at) : null,
      finalDaysLeft,
      finalCareDoneToday,
    };
  }
  const visits = many(
    "SELECT * FROM hospital_visits WHERE player_id = ? AND hospital_id = ? ORDER BY scheduled_at DESC LIMIT 20",
    playerId,
    hospital,
  );
  const bills = many(
    "SELECT * FROM medical_bills WHERE player_id = ? ORDER BY issued_at DESC LIMIT 20",
    playerId,
  ).map((bill) => ({
    ...bill,
    id: bill.id,
    items: JSON.parse(String(bill.items ?? "[]")),
    overdue: bill.status === "unpaid" && String(bill.deadline_at) < now,
    hoursLeft: Math.max(0, Math.ceil((Date.parse(String(bill.deadline_at)) - Date.parse(now)) / 3600000)),
  }));
  const patients = visits
    .filter((v) => ["completed", "admitted", "registered"].includes(String(v.status)))
    .map((visit) => ({
      ...visit,
      bill: bills.find((b) => b.id === String(visit.bill_id)) ?? null,
    }));
  return {
    atHospital: true,
    hospitalId: hospital,
    hospitalName: names[hospital],
    now,
    patients,
    bills,
    note: "Only relatives under care here are shown.",
    terminalIllnessUntil: terminalUntil,
    gameOverAt: character?.game_over_at ? String(character.game_over_at) : null,
    finalDaysLeft,
    finalCareDoneToday,
  };
}

/** One small choice for each day of the final illness countdown. */
export function finalCareChoice(playerId: string, rawChoice: unknown): { message: string } {
  const choice = String(rawChoice ?? "");
  if (!["loved-ones", "affairs", "rest"].includes(choice)) throw new RuleError("Choose how to spend the day.");
  const now = nowOf(playerId);
  const character = one("SELECT terminal_illness_until, game_over_at, final_care_day, energy FROM characters WHERE player_id = ?", playerId);
  if (!character?.terminal_illness_until || character.game_over_at) {
    throw new RuleError("You are not in the final countdown.");
  }
  const today = now.slice(0, 10);
  if (String(character.final_care_day ?? "") === today) {
    throw new RuleError("You already chose how to spend today. Choose again tomorrow.");
  }
  run("UPDATE characters SET final_care_day = ? WHERE player_id = ?", today, playerId);
  const daysLeft = Math.max(0, Math.ceil((Date.parse(String(character.terminal_illness_until)) - Date.parse(now)) / 86400000));
  let message = "";
  if (choice === "loved-ones") {
    const spouseId = spouseNpcId(playerId);
    const friendIds = ["npc-kemi", "npc-bisi", "npc-friend-yetunde"];
    const ids = spouseId ? [spouseId, ...friendIds.filter((id) => id !== spouseId)] : friendIds;
    for (const id of ids) {
      applyAffectionChange(playerId, id, 6, now);
    }
    message = "You spent the day with the people you love. The room felt warm and full.";
  } else if (choice === "affairs") {
    message = "You spent the day putting your affairs in order: papers, promises and quiet goodbyes.";
  } else {
    run("UPDATE characters SET energy = MIN(100, energy + 25) WHERE player_id = ?", playerId);
    message = "You rested through the day. The pain eased a little.";
  }
  gameHooks().notify(playerId, "hospital", "Final days", `${message} ${daysLeft} day${daysLeft === 1 ? "" : "s"} left.`, null, {
    sender: "Hospital",
    action: "/phone/hospital",
  });
  return { message: `${message} ${daysLeft} day${daysLeft === 1 ? "" : "s"} left.` };
}

/** Give the baby a name, or let the spouse choose. */
export function nameChild(
  playerId: string,
  pregnancyId: unknown,
  rawFirst: unknown,
  rawSurname: unknown,
  delegate: unknown,
): { message: string } {
  if (typeof pregnancyId !== "string") throw new RuleError("Choose the birth.");
  const pregnancy = one("SELECT * FROM family_pregnancies WHERE id = ? AND player_id = ?", pregnancyId, playerId);
  if (!pregnancy) throw new RuleError("Birth record not found.");
  if (Number(pregnancy.naming_pending) !== 1) throw new RuleError("This child already has a name.");
  const character = one("SELECT surname FROM characters WHERE player_id = ?", playerId);
  const child = pregnancy.child_id ? one("SELECT id, name FROM npcs WHERE id = ?", pregnancy.child_id) : undefined;
  if (!child) throw new RuleError("Child record not found.");
  const now = nowOf(playerId);
  let first = String(rawFirst ?? "").trim();
  let surname = String(rawSurname ?? "").trim() || String(character?.surname ?? "");
  if (delegate) {
    const girls = ["Adaeze", "Chiamaka", "Temilade", "Nneka", "Zainab", "Ifeoma"];
    const boys = ["Emeka", "Thomas", "Kunle", "Chidi", "Daniel", "Ike"];
    const gender = String(one("SELECT gender FROM npcs WHERE id = ?", child.id)?.gender ?? "female");
    const pool = gender === "female" ? girls : boys;
    first = pool[hashText(String(child.id)) % pool.length];
    surname = String(character?.surname ?? surname);
  }
  if (first.length < 2 || first.length > 30) throw new RuleError("Enter a first name of 2 to 30 letters.");
  if (surname.length < 2 || surname.length > 30) throw new RuleError("Enter a surname of 2 to 30 letters.");
  const full = `${first} ${surname}`;
  run("UPDATE npcs SET name = ?, role = 'Child' WHERE id = ?", full, child.id);
  run("UPDATE family_pregnancies SET naming_pending = 0 WHERE id = ?", pregnancy.id);
  run(
    "INSERT INTO npc_life_events (id, npc_id, type, detail, created_at) VALUES (?, ?, 'life.named', ?, ?)",
    randomUUID(),
    child.id,
    `Named ${full}${delegate ? ` by ${firstOf(String(pregnancy.mother_id), "the mother")}` : ""}.`,
    now,
  );
  const hook = gameHooks();
  hook.recordEvent(playerId, "family.named", { childId: child.id, name: full, delegate: Boolean(delegate) }, "player_action");
  hook.notify(playerId, "mail", "The baby has a name", `${full} is now on the family record.`, null, {
    sender: "Family registry",
    action: "/life?focus=family",
  });
  return { message: `The baby is now ${full}.` };
}

/** Confirm the birth registration at the hospital. */
export function completeBirthRegistration(playerId: string, visitId: unknown): { message: string } {
  if (typeof visitId !== "string") throw new RuleError("Choose the delivery record.");
  const visit = one("SELECT * FROM hospital_visits WHERE id = ? AND player_id = ?", visitId, playerId);
  if (!visit) throw new RuleError("Delivery record not found.");
  if (visit.type !== "delivery") throw new RuleError("This is not a delivery record.");
  if (visit.status === "registered") throw new RuleError("This birth is already registered.");
  const now = nowOf(playerId);
  run("UPDATE hospital_visits SET status = 'registered', instructions = COALESCE(instructions,'') || ' Birth registered at the hospital.' WHERE id = ?", visit.id);
  const spouseId = spouseIdFor(playerId);
  const childName = String(
    (spouseId
      ? one(
          `SELECT n.name FROM npcs n JOIN characters c ON c.household_id = n.household_id
           WHERE c.player_id = ? AND n.mother_id = ? AND n.death_date IS NULL ORDER BY n.birth_date DESC LIMIT 1`,
          playerId,
          spouseId,
        )
      : one(
          `SELECT n.name FROM npcs n JOIN characters c ON c.household_id = n.household_id
           WHERE c.player_id = ? AND n.father_id = 'player' AND n.death_date IS NULL ORDER BY n.birth_date DESC LIMIT 1`,
          playerId,
        ))?.name ?? "the baby",
  );
  gameHooks().notify(playerId, "hospital", "Birth registered", `${childName} is registered at ${String(visit.hospital_id).replace(/-/g, " ")}.`, null, {
    sender: "Hospital records",
    action: "/phone/hospital",
  });
  return { message: "Birth registration completed." };
}
