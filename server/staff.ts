// Shop staff for CUNIVERSE.
//
// Every restaurant and salon gets a named assistant who works the shop during
// opening hours. Hope Harbour gets a manager and a caregiver. Staff are normal
// residents: they have a home, a routine and a phone.
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { BUSINESSES } from "./world.ts";

type Row = Record<string, unknown>;

function one(sql: string, ...params: unknown[]): Row | undefined {
  return db.prepare(sql).get(...(params as never[])) as Row | undefined;
}
function run(sql: string, ...params: unknown[]) {
  return db.prepare(sql).run(...(params as never[]));
}

const STAFF_NAMES: ["male" | "female", string, string][] = [
  ["male", "Akpan", "Etim"],
  ["female", "Ngozi", "Uche"],
  ["male", "Tunde", "Bakare"],
  ["male", "Edward", "Oghene"],
  ["female", "Halima", "Musa"],
  ["male", "Samuel", "Adegoke"],
  ["female", "Chiamaka", "Eze"],
  ["male", "Ibrahim", "Sanni"],
  ["female", "Grace", "Akin"],
  ["female", "Ruth", "Danjuma"],
  ["male", "Emeka", "Obi"],
  ["female", "Fatima", "Yakubu"],
  ["male", "Kunle", "Adebayo"],
  ["female", "Precious", "Ikhide"],
  ["male", "Musa", "Aliyu"],
  ["female", "Ada", "Nweze"],
  ["male", "Dapo", "Olurin"],
  ["female", "Zainab", "Bello"],
  ["male", "Peter", "Fashola"],
  ["female", "Grace", "Terna"],
];

/** Add one staff member per shop that has no owner. */
export function ensureShopStaff(): void {
  const shops = BUSINESSES.filter(
    (business) => (business.type === "restaurant" || business.type === "salon") && !business.ownerNpcId,
  );
  shops.forEach((shop, index) => {
    const id = `npc-staff-${shop.id.replace(/^biz-/, "")}`;
    if (one("SELECT id FROM npcs WHERE id = ?", id)) return;
    const [gender, first, last] = STAFF_NAMES[index % STAFF_NAMES.length];
    const age = 23 + ((index * 7) % 22);
    const birth = new Date(Date.UTC(2026 - age, (index * 3) % 12, 1 + (index % 27))).toISOString();
    run(
      `INSERT INTO npcs (id, name, role, company_id, age, personality, bio, location_id, knowledge_scope,
         neighbourhood_id, health_status, extra, birth_date, gender, life_stage, stamina)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, 'new-market-gardens', 'healthy', 0, ?, ?, 'adult', 100)`,
      id,
      `${first} ${last}`,
      `Shop assistant, ${shop.name}`,
      age,
      `${shop.type === "salon" ? "Neat, quick with customers." : "Friendly, works fast at the counter."}`,
      `Serves customers at ${shop.name}. Knows the prices and the regulars.`,
      shop.centreId,
      `${shop.name}, its stock and its customers.`,
      birth,
      gender,
    );
    run("UPDATE businesses SET owner_npc_id = ?, employee_ids = ? WHERE id = ?", id, JSON.stringify([id]), shop.id);
  });

  const homeStaff: { id: string; name: string; role: string; bio: string }[] = [
    {
      id: "npc-orphanage-manager",
      name: "Ify Nwosu",
      role: "Manager, Hope Harbour Children's Home",
      bio: "Runs the children's home and the adoption files. Careful and formal.",
    },
    {
      id: "npc-orphanage-caregiver",
      name: "Blessing Otu",
      role: "Caregiver, Hope Harbour Children's Home",
      bio: "Looks after the children at Hope Harbour every day.",
    },
  ];
  for (const staff of homeStaff) {
    if (one("SELECT id FROM npcs WHERE id = ?", staff.id)) continue;
    run(
      `INSERT INTO npcs (id, name, role, company_id, age, personality, bio, location_id, knowledge_scope,
         neighbourhood_id, health_status, extra, birth_date, gender, life_stage, stamina)
       VALUES (?, ?, ?, NULL, ?, ?, ?, 'hope-harbour-orphanage', ?, 'railway-quarters', 'healthy', 0, ?, ?, 'adult', 100)`,
      staff.id,
      staff.name,
      staff.role,
      staff.id === "npc-orphanage-manager" ? 46 : 34,
      staff.id === "npc-orphanage-manager" ? "Organised, patient, strict with paperwork." : "Warm and patient with children.",
      staff.bio,
      "Hope Harbour, the adoption process and every child in the home.",
      new Date(Date.UTC(staff.id === "npc-orphanage-manager" ? 1980 : 1992, 4, 12)).toISOString(),
      staff.id === "npc-orphanage-manager" ? "female" : "female",
    );
  }

  // Old saves already had players before the staff existed. Add them to every
  // player's contacts so they can be messaged.
  const players = db.prepare("SELECT id FROM players").all() as Row[];
  for (const player of players) ensureStaffContacts(String(player.id));
}

/** Put every shop and home staff member in the player's contacts. */
export function ensureStaffContacts(playerId: string): void {
  const staff = db
    .prepare(
      `SELECT id FROM npcs WHERE id LIKE 'npc-staff-%'
       OR id IN ('npc-orphanage-manager','npc-orphanage-caregiver')`,
    )
    .all() as Row[];
  const now = new Date().toISOString();
  for (const row of staff) {
    run(
      `INSERT OR IGNORE INTO relationships
         (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence,
          summary, updated_at, kind, stage, phone_shared)
       VALUES (?, ?, ?, 42, 40, 20, 10, 0, 0, 5, ?, ?, 'stranger', 'stranger', 1)`,
      randomUUID(),
      playerId,
      row.id,
      "Works at the shop. Will answer your messages.",
      now,
    );
  }
}
