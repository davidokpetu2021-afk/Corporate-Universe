// Gym membership and fitness for CUNIVERSE.
//
// Four gyms, three attendance plans and six programmes. Training improves
// fitness, and fitness cuts ordinary energy drain by at most 30%. Unpaid
// memberships turn overdue, then suspend after seven days.
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { SIM } from "./sim.ts";
import { gameHooks, RuleError } from "./hooks.ts";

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

export interface GymDef {
  id: string;
  name: string;
  locationId: string;
  district: string;
  address: string;
  openingHours: string;
  closingHours: string;
  trainers: string[];
  equipment: string[];
}

/** The four gyms. All sit inside buildings that already exist on the map. */
export const GYMS: GymDef[] = [
  {
    id: "gym-meridian",
    name: "Meridian Fitness Club",
    locationId: "meridian-fitness-club",
    district: "Retail",
    address: "14 Meridian Arcade, Retail & Entertainment District",
    openingHours: "06:00",
    closingHours: "20:00",
    trainers: ["Ngozi Okeke, fitness instructor", "Duty trainer on each shift"],
    equipment: ["Free weights", "Cardio machines", "Mats and bars", "Changing rooms"],
  },
  {
    id: "gym-cedar",
    name: "Cedar Heights Sports Club Gym",
    locationId: "cedar-heights-sports-club",
    district: "Residential",
    address: "Cedar Heights Sports Club, Cedar Heights",
    openingHours: "06:00",
    closingHours: "20:00",
    trainers: ["Club coach on duty", "Pool and gym attendant"],
    equipment: ["Weights room", "Rowing machines", "Pool for laps", "Studio classes"],
  },
  {
    id: "gym-institutional",
    name: "Institutional Hill Fitness Centre",
    locationId: "metropolitan-indoor-sports-centre",
    district: "Government",
    address: "Indoor Sports Centre, Institutional Hill",
    openingHours: "06:00",
    closingHours: "20:00",
    trainers: ["Centre instructor on duty", "Court attendant"],
    equipment: ["Multi-gym", "Treadmills", "Indoor court", "Boxing bags"],
  },
  {
    id: "gym-riverside",
    name: "Riverside Outdoor Gym",
    locationId: "riverside-fitness-recreation-park",
    district: "Residential",
    address: "Riverside Fitness and Recreation Park, Riverside",
    openingHours: "06:00",
    closingHours: "20:00",
    trainers: ["Park trainer in the morning", "Park trainer in the evening"],
    equipment: ["Exercise stations", "Jogging path", "Pull-up bars", "Open mat area"],
  },
];

export function gymById(id: unknown): GymDef | undefined {
  return GYMS.find((g) => g.id === id);
}

function minuteOfDay(iso: string): number {
  const date = new Date(iso);
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

function gymOpenAt(gym: GymDef, iso: string): boolean {
  const minute = minuteOfDay(iso);
  return minute >= 6 * 60 && minute < 20 * 60;
}

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * 86400000).toISOString();
}

/** Monday 00:00 of the week that holds this moment. */
function weekStart(iso: string): string {
  const date = new Date(iso);
  const day = (date.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day)).toISOString();
}

function planFor(id: unknown) {
  return SIM.gymPlans.find((p) => p.id === id);
}

function programmeFor(id: unknown) {
  return SIM.gymProgrammes.find((p) => p.id === id);
}

function membershipRow(playerId: string): Row | undefined {
  return one(
    "SELECT * FROM gym_memberships WHERE player_id = ? AND status IN ('active','overdue','suspended') ORDER BY started_at DESC LIMIT 1",
    playerId,
  );
}

/** Everything the gym screen shows for one player. */
export function gymOverview(playerId: string) {
  const now = gameHooks().getNow(playerId);
  const membership = membershipRow(playerId);
  const character = one("SELECT fitness FROM characters WHERE player_id = ?", playerId);
  const sessions = membership
    ? Number(one("SELECT COUNT(*) AS n FROM gym_sessions WHERE membership_id = ? AND at >= ?", membership.id, weekStart(now))?.n ?? 0)
    : 0;
  const plan = membership ? planFor(membership.plan) : undefined;
  const programme = membership ? programmeFor(membership.programme) : undefined;
  return {
    now,
    fitness: Math.round(Number(character?.fitness ?? 0) * 10) / 10,
    maxFitness: 30,
    plans: SIM.gymPlans.map((p) => ({ ...p, monthlyFee: SIM.gymFees[p.id as keyof typeof SIM.gymFees] })),
    programmes: SIM.gymProgrammes,
    enrolmentFee: SIM.gymFees.enrolment,
    sessionMinutes: SIM.gymSessionMinutes,
    membership: membership
      ? {
          ...membership,
          plan_label: plan?.label ?? String(membership.plan),
          programme_label: programme?.label ?? String(membership.programme),
          sessionsThisWeek: sessions,
          weeklySessions: plan?.sessions ?? 0,
          maxGain: programme?.maxGain ?? 0,
          suspended: membership.status === "suspended",
        }
      : null,
    attendance: membership
      ? many(
          "SELECT gym_id, programme, minutes, gain, at FROM gym_sessions WHERE membership_id = ? ORDER BY at DESC LIMIT 12",
          membership.id,
        )
      : [],
    gyms: GYMS.map((gym) => {
      const staff = many(
        "SELECT id, name, role FROM npcs WHERE location_id = ? AND death_date IS NULL ORDER BY name LIMIT 3",
        gym.locationId,
      );
      return { ...gym, staff };
    }),
  };
}

/** Join a gym. The enrolment fee and the first month are paid at once. */
export function joinGym(playerId: string, gymId: unknown, planId: unknown, programmeId: unknown) {
  const gym = gymById(gymId);
  if (!gym) throw new RuleError("Choose a gym.");
  const plan = planFor(planId);
  if (!plan) throw new RuleError("Choose a weekly plan.");
  const programme = programmeFor(programmeId);
  if (!programme) throw new RuleError("Choose a fitness programme.");
  const hook = gameHooks();
  const now = hook.getNow(playerId);
  if (membershipRow(playerId)) throw new RuleError("You already hold a gym membership. Pay or cancel it first.");
  const fee = SIM.gymFees[plan.id as keyof typeof SIM.gymFees];
  const total = fee + SIM.gymFees.enrolment;
  if (!hook.charge(playerId, total, "gym", `Gym membership - ${gym.name} (${plan.label})`, now)) {
    throw new RuleError(`Joining costs ₦${total.toLocaleString("en-NG")}. Your wallet is short.`);
  }
  run(
    `INSERT INTO gym_memberships (id, player_id, gym_id, plan, programme, monthly_fee, status, started_at, next_due_at)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    randomUUID(),
    playerId,
    gym.id,
    plan.id,
    programme.id,
    fee,
    now,
    addDays(now, 30),
  );
  const eventId = hook.recordEvent(playerId, "gym.joined", { gymId: gym.id, plan: plan.id, programme: programme.id, total }, "player_action");
  hook.notify(playerId, "mail", `Joined ${gym.name}`, `${plan.label}, ${programme.label}. Enrolment and first month: ₦${total.toLocaleString("en-NG")}.`, eventId, { sender: "Gym desk", action: "/life?focus=gym" });
  return { message: `You joined ${gym.name} on the ${plan.label.toLowerCase()} plan, ${programme.label.toLowerCase()}.` };
}

/** Pay an overdue membership and restore access. */
export function payMembership(playerId: string) {
  const membership = membershipRow(playerId);
  if (!membership) throw new RuleError("You have no gym membership.");
  if (membership.status === "active") throw new RuleError("This month is already paid.");
  const hook = gameHooks();
  const now = hook.getNow(playerId);
  const fee = Number(membership.monthly_fee);
  if (!hook.charge(playerId, fee, "gym", "Gym membership arrears", now)) {
    throw new RuleError(`The unpaid month costs ₦${fee.toLocaleString("en-NG")}. Your wallet is short.`);
  }
  run(
    "UPDATE gym_memberships SET status = 'active', overdue_since = NULL, suspended_at = NULL, next_due_at = ? WHERE id = ?",
    addDays(now, 30),
    membership.id,
  );
  hook.notify(playerId, "mail", "Gym membership restored", "The unpaid month is settled. Training is open again.", hook.recordEvent(playerId, "gym.paid", { membershipId: membership.id }, "player_action"), { sender: "Gym desk", action: "/life?focus=gym" });
  return { message: "Membership paid. You can train again." };
}

/** End the membership. Unpaid arrears are still owed. */
export function cancelMembership(playerId: string) {
  const membership = membershipRow(playerId);
  if (!membership) throw new RuleError("You have no gym membership.");
  run("UPDATE gym_memberships SET status = 'cancelled' WHERE id = ?", membership.id);
  gameHooks().notify(playerId, "mail", "Gym membership cancelled", "You ended the membership. Unpaid months stay on your record.", null, { sender: "Gym desk", action: "/life?focus=gym" });
  return { message: "Membership cancelled." };
}

/** One training session of exactly 1 hour 20 minutes. */
export function gymTrain(playerId: string) {
  const membership = membershipRow(playerId);
  if (!membership) throw new RuleError("Join a gym before you train.");
  if (membership.status === "suspended") throw new RuleError("This membership is suspended after seven days unpaid. Pay it first.");
  if (membership.status === "overdue") throw new RuleError("This membership is overdue. Pay it before you train.");
  const gym = gymById(membership.gym_id);
  if (!gym) throw new RuleError("That gym no longer exists.");
  const hook = gameHooks();
  const now = hook.getNow(playerId);
  const character = one("SELECT location_id, energy FROM characters WHERE player_id = ?", playerId);
  if (String(character?.location_id) !== gym.locationId) throw new RuleError(`Train at ${gym.name}. Travel there first.`);
  if (!gymOpenAt(gym, now)) throw new RuleError("The gym opens 06:00 to 20:00. Come back in those hours.");
  const plan = planFor(membership.plan);
  const programme = programmeFor(membership.programme);
  if (!plan || !programme) throw new RuleError("Membership data is incomplete.");
  const used = Number(one("SELECT COUNT(*) AS n FROM gym_sessions WHERE membership_id = ? AND at >= ?", membership.id, weekStart(now))?.n ?? 0);
  if (used >= plan.sessions) throw new RuleError(`Your plan allows ${plan.sessions} session${plan.sessions === 1 ? "" : "s"} a week. Next week starts fresh.`);
  if (Number(character?.energy ?? 100) < 15) throw new RuleError("You are too tired to train. Sleep or eat first.");
  // Gradual gain: about 4% of the programme maximum per session.
  const before = Number(one("SELECT fitness FROM characters WHERE player_id = ?", playerId)?.fitness ?? 0);
  const gain = Math.round(programme.maxGain * 0.04 * 100) / 100;
  const after = Math.min(30, Math.min(programme.maxGain, before + gain));
  const realGain = Math.round((after - before) * 100) / 100;
  const afterIso = hook.advanceMinutes(playerId, SIM.gymSessionMinutes);
  run(
    `INSERT INTO gym_sessions (id, membership_id, player_id, gym_id, programme, minutes, gain, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    membership.id,
    playerId,
    gym.id,
    programme.id,
    SIM.gymSessionMinutes,
    realGain,
    afterIso,
  );
  run(
    "UPDATE characters SET fitness = ?, fitness_updated_at = ?, energy = MAX(0, energy - 12) WHERE player_id = ?",
    after,
    afterIso,
    playerId,
  );
  run("UPDATE gym_memberships SET sessions_total = sessions_total + 1, last_session_at = ? WHERE id = ?", afterIso, membership.id);
  const eventId = hook.recordEvent(playerId, "gym.trained", { gymId: gym.id, programme: programme.id, gain: realGain }, "player_action");
  hook.notify(playerId, "world", `Trained at ${gym.name}`, `${programme.label}. Stamina gain ${realGain}%. Fitness is now ${Math.round(after * 10) / 10}%.`, eventId, { sender: "Gym desk", action: "/life?focus=gym" });
  return {
    message: `${SIM.gymSessionMinutes} minutes of ${programme.label.toLowerCase()} at ${gym.name}. Fitness +${realGain}%, now ${Math.round(after * 10) / 10}%.`,
  };
}

/**
 * Daily gym work: recurring charges, the seven-day grace, and the slow loss of
 * fitness after ten days without training. Runs every game day.
 */
export function advanceFitness(playerId: string, now: string): void {
  const hook = gameHooks();
  const membership = membershipRow(playerId);
  if (membership) {
    if (membership.status === "active" && String(membership.next_due_at) <= now) {
      const fee = Number(membership.monthly_fee);
      const gym = gymById(membership.gym_id);
      if (hook.charge(playerId, fee, "gym", `Gym membership - ${gym?.name ?? "gym"}`, now)) {
        run("UPDATE gym_memberships SET next_due_at = ? WHERE id = ?", addDays(now, 30), membership.id);
      } else {
        run("UPDATE gym_memberships SET status = 'overdue', overdue_since = ? WHERE id = ?", now, membership.id);
        hook.notify(playerId, "mail", "Gym payment failed", `The ₦${fee.toLocaleString("en-NG")} gym charge did not go through. Pay within 7 days or the membership is suspended.`, null, { sender: "Gym desk", action: "/life?focus=gym", priority: "high" });
      }
    } else if (membership.status === "overdue" && membership.overdue_since) {
      const graceEnd = addDays(String(membership.overdue_since), SIM.gymOverdueGraceDays);
      if (now >= graceEnd) {
        run("UPDATE gym_memberships SET status = 'suspended', suspended_at = ? WHERE id = ?", now, membership.id);
        hook.notify(playerId, "mail", "Gym membership suspended", "Seven days passed without payment. Training is blocked until the arrears are paid.", null, { sender: "Gym desk", action: "/life?focus=gym", priority: "high" });
      }
    }
  }
  // Fitness fades after ten quiet days, at most 0.2 points a day.
  const character = one("SELECT fitness, fitness_updated_at FROM characters WHERE player_id = ?", playerId);
  const fitness = Number(character?.fitness ?? 0);
  const last = character?.fitness_updated_at ? Date.parse(String(character.fitness_updated_at)) : Date.parse(now);
  if (fitness > 0 && Number.isFinite(last) && Date.parse(now) - last >= SIM.gymInactivityDays * 86400000) {
    run(
      "UPDATE characters SET fitness = MAX(0, fitness - ?), fitness_updated_at = ? WHERE player_id = ?",
      SIM.gymDecayPerDay,
      now,
      playerId,
    );
  }
}
