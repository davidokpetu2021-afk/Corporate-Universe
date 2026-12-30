// Permanent deletion of one player account and all data tied to it.
// Used when the player starts a new game: the old game is erased for good.
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { db } from "./db.ts";
import { RuleError } from "./hooks.ts";

type Row = Record<string, unknown>;

const ORPHANAGE_LOCATION = "hope-harbour-orphanage";

function rows(sql: string, ...params: unknown[]): Row[] {
  return db.prepare(sql).all(...(params as never[])) as Row[];
}
function row(sql: string, ...params: unknown[]): Row | undefined {
  return db.prepare(sql).get(...(params as never[])) as Row | undefined;
}
function hasTable(table: string): boolean {
  return Boolean(row("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", table));
}
function columns(table: string): string[] {
  return (db.prepare(`PRAGMA table_info("${table}")`).all() as Row[]).map((r) => String(r.name));
}
function deleteBy(table: string, where: string, ...params: unknown[]): void {
  if (!hasTable(table)) return;
  db.prepare(`DELETE FROM "${table}" WHERE ${where}`).run(...(params as never[]));
}
function updateBy(table: string, set: string, where: string, ...params: unknown[]): void {
  if (!hasTable(table)) return;
  db.prepare(`UPDATE "${table}" SET ${set} WHERE ${where}`).run(...(params as never[]));
}

/** Remove one NPC and the rows that point only to that person. */
function deleteNpc(npcId: string): void {
  deleteBy("npc_life_events", "npc_id = ?", npcId);
  deleteBy("npc_pregnancies", "mother_id = ? OR father_id = ?", npcId, npcId);
  deleteBy("relationships", "npc_id = ?", npcId);
  deleteBy("messages", "npc_id = ?", npcId);
  deleteBy("memories", "npc_id = ?", npcId);
  deleteBy("pending_replies", "npc_id = ?", npcId);
  deleteBy("npcs", "id = ?", npcId);
}

function deleteOwnedCompany(companyId: string): void {
  const meetings = rows("SELECT id FROM board_meetings WHERE company_id = ?", companyId).map((r) => String(r.id));
  for (const meetingId of meetings) {
    for (const table of [
      "board_votes",
      "board_agenda_items",
      "board_minutes",
      "board_documents",
      "board_action_items",
      "board_participants",
    ]) {
      if (hasTable(table) && columns(table).includes("meeting_id")) deleteBy(table, "meeting_id = ?", meetingId);
    }
  }
  for (const table of [
    "board_meetings",
    "board_documents",
    "board_action_items",
    "board_agenda_items",
    "board_votes",
    "work_tasks",
    "employments",
    "applications",
    "vacancies",
    "company_departments",
    "company_projects",
    "business_registrations",
    "business_statements",
    "shareholdings",
  ]) {
    if (hasTable(table) && columns(table).includes("company_id")) deleteBy(table, "company_id = ?", companyId);
  }
  deleteBy("companies", "id = ?", companyId);
}

/** Replace a save's recovery code. The old code stops working at once. */
export function rotatePlayerKey(rawPlayerKey: unknown): { playerKey: string } {
  if (typeof rawPlayerKey !== "string" || rawPlayerKey.length < 8) {
    throw new RuleError("Missing recovery code.", 401);
  }
  const player = row("SELECT id FROM players WHERE player_key = ?", rawPlayerKey);
  if (!player) throw new RuleError("No save was found for that recovery code.", 404);
  const nextKey = randomUUID();
  db.prepare("UPDATE players SET player_key = ? WHERE id = ?").run(nextKey, String(player.id));
  return { playerKey: nextKey };
}

/** True when the password has a usable shape. */
export function checkPlayerPasswordShape(raw: unknown): string {
  if (typeof raw !== "string" || raw.length < 6) {
    throw new RuleError("Password must be at least 6 characters.");
  }
  if (raw.length > 100) throw new RuleError("Password is too long.");
  return raw;
}

/** Hash one player password with a fresh salt. */
export function newPlayerPassword(raw: unknown): { salt: string; hash: string } {
  const password = checkPlayerPasswordShape(raw);
  const salt = randomBytes(16).toString("hex");
  return { salt, hash: scryptSync(password, salt, 64).toString("hex") };
}

/** Open a save with the player name and password set at character creation. */
export function loginPlayer(rawName: unknown, rawPassword: unknown): { playerKey: string } {
  const name = typeof rawName === "string" ? rawName.trim().toLowerCase() : "";
  const password = typeof rawPassword === "string" ? rawPassword : "";
  if (!name || !password) throw new RuleError("Enter your player name and password.", 401);
  const players = rows("SELECT id, player_key, password_salt, password_hash FROM players WHERE lower(display_name) = ?", name);
  for (const player of players) {
    const salt = player.password_salt ? String(player.password_salt) : "";
    const stored = player.password_hash ? String(player.password_hash) : "";
    if (!salt || !stored) continue;
    const expected = Buffer.from(stored, "hex");
    const actual = Buffer.from(scryptSync(password, salt, 64).toString("hex"), "hex");
    if (expected.length === actual.length && timingSafeEqual(expected, actual)) {
      return { playerKey: String(player.player_key) };
    }
  }
  throw new RuleError("Wrong player name or password.", 401);
}

/** Give a password to an old save that has none yet. */
export function setPlayerPassword(rawPlayerKey: unknown, rawPassword: unknown): { ok: true } {
  if (typeof rawPlayerKey !== "string" || rawPlayerKey.length < 8) {
    throw new RuleError("Missing player key.", 401);
  }
  const player = row("SELECT id, password_hash FROM players WHERE player_key = ?", rawPlayerKey);
  if (!player) throw new RuleError("No save was found for that key.", 404);
  if (player.password_hash) throw new RuleError("This save already has a password.");
  const { salt, hash } = newPlayerPassword(rawPassword);
  db.prepare("UPDATE players SET password_salt = ?, password_hash = ? WHERE id = ?").run(salt, hash, String(player.id));
  return { ok: true };
}

/**
 * Delete a player and every row that belongs to their game. Shared world data
 * (seeded NPCs, other players, Kemi, the orphanage children) is kept.
 */
export function deletePlayerByKey(rawPlayerKey: unknown): { ok: true } {
  if (typeof rawPlayerKey !== "string" || rawPlayerKey.length < 8) {
    throw new RuleError("Missing player key.", 401);
  }
  const player = row("SELECT id FROM players WHERE player_key = ?", rawPlayerKey);
  if (!player) throw new RuleError("No save to delete on this device.", 404);
  return deletePlayerById(String(player.id));
}

/** Delete one player profile by its id. Admins use this to clear old saves. */
export function deletePlayerById(rawPlayerId: unknown): { ok: true } {
  if (typeof rawPlayerId !== "string" || rawPlayerId.length < 8) {
    throw new RuleError("Choose a player to delete.", 400);
  }
  const player = row("SELECT id FROM players WHERE id = ?", rawPlayerId);
  if (!player) throw new RuleError("That player no longer exists.", 404);
  const playerId = String(player.id);

  db.exec("PRAGMA defer_foreign_keys = ON");
  db.exec("BEGIN IMMEDIATE");
  try {
    // Remember every flat tied to this player before rows are removed.
    const householdIds = new Set<string>();
    for (const r of rows("SELECT household_id FROM characters WHERE player_id = ?", playerId)) {
      if (r.household_id) householdIds.add(String(r.household_id));
    }
    for (const r of rows("SELECT household_id FROM tenancies WHERE player_id = ?", playerId)) {
      if (r.household_id) householdIds.add(String(r.household_id));
    }

    // Owned companies and all records tied to them.
    const ownedCompanies = rows(
      `SELECT DISTINCT c.id FROM companies c
       WHERE c.player_owned = 1
         AND (c.id LIKE ? OR EXISTS (SELECT 1 FROM shareholdings s WHERE s.company_id = c.id AND s.shareholder_id = ?))`,
      `co-player-${playerId.slice(0, 8)}%`,
      playerId,
    ).map((r) => String(r.id));
    for (const companyId of ownedCompanies) deleteOwnedCompany(companyId);

    // Employment, board seats and shareholdings held as this player.
    deleteBy("employments", "person_id = ? AND person_kind = 'player'", playerId);
    deleteBy("board_participants", "person_id = ? AND person_kind = 'player'", playerId);
    deleteBy("shareholdings", "shareholder_id = ?", playerId);

    // Family and home: return Kemi to the world, return adopted children to the
    // orphanage, remove old babies, and free the flat.
    for (const householdId of householdIds) {
      const others = Number(row("SELECT COUNT(*) AS n FROM characters WHERE household_id = ? AND player_id != ?", householdId, playerId)?.n ?? 0);
      if (others > 0) continue;
      for (const npc of rows("SELECT id, name FROM npcs WHERE household_id = ?", householdId)) {
        const npcId = String(npc.id);
        if (npcId === "npc-kemi") {
          updateBy("npcs", "household_id = NULL", "id = ?", npcId);
          continue;
        }
        if (npcId.startsWith("npc-orphan-")) {
          const first = String(npc.name ?? "").trim().split(/\s+/)[0] || "The child";
          updateBy(
            "npcs",
            "household_id = NULL, mother_id = NULL, father_id = NULL, role = 'Child at Hope Harbour', location_id = ?, neighbourhood_id = 'railway-quarters', bio = ?",
            "id = ?",
            ORPHANAGE_LOCATION,
            `${first} lives at Hope Harbour Children's Home. Waiting for a family.`,
            npcId,
          );
          continue;
        }
        deleteNpc(npcId);
      }
      // Old Kemi pregnancies belong to this game, not to the next one.
      deleteBy("npc_pregnancies", "household_id = ? OR mother_id = 'npc-kemi'", householdId);
      updateBy("households", "kind = 'resident', tenancy = NULL, monthly_rent = 0", "id = ?", householdId);
    }

    // Every table that carries this player's id.
    const tables = rows(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    ).map((r) => String(r.name));
    for (const table of tables) {
      if (table === "players") continue;
      if (!columns(table).includes("player_id")) continue;
      deleteBy(table, "player_id = ?", playerId);
    }
    // Shared references that are keyed only by the player id string.
    deleteBy("audit_log", "player_id = ?", playerId);
    deleteBy("tenancies", "player_id = ?", playerId);

    deleteBy("players", "id = ?", playerId);

    // Free the old flats when nobody lives there any more.
    const now = new Date().toISOString();
    if (hasTable("home_listings")) {
      for (const householdId of householdIds) {
        const residents =
          Number(row("SELECT COUNT(*) AS n FROM npcs WHERE household_id = ? AND death_date IS NULL", householdId)?.n ?? 0) +
          Number(row("SELECT COUNT(*) AS n FROM characters WHERE household_id = ?", householdId)?.n ?? 0);
        const pending = Number(row("SELECT COUNT(*) AS n FROM tenancies WHERE household_id = ? AND status IN ('active','awaiting_move_in')", householdId)?.n ?? 0);
        const status = residents > 0 ? "occupied" : pending > 0 ? "reserved" : "available";
        db.prepare("UPDATE home_listings SET status = ?, updated_at = ? WHERE id = ?").run(status, now, householdId);
      }
    }

    db.exec("COMMIT");
    return { ok: true };
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // The original error is the useful one.
    }
    throw error;
  } finally {
    try {
      db.exec("PRAGMA defer_foreign_keys = OFF");
    } catch {
      // Connection state resets on the next transaction anyway.
    }
  }
}
