// Admin access for CUNIVERSE: one admin password, sessions and a read-only
// summary of every player in the current game world.
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db } from "./db.ts";
import { RuleError } from "./hooks.ts";
import { LOCATIONS } from "./world.ts";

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

db.exec(`
CREATE TABLE IF NOT EXISTS admin_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_sessions (
  token TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
`);

const SESSION_HOURS = 12;
const MIN_PASSWORD_LENGTH = 6;

function getSetting(key: string): string | null {
  const row = one("SELECT value FROM admin_settings WHERE key = ?", key);
  return row ? String(row.value) : null;
}

function setSetting(key: string, value: string): void {
  run(
    "INSERT INTO admin_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    value,
  );
}

function passwordHash(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString("hex");
}

function checkPasswordShape(raw: unknown): string {
  if (typeof raw !== "string" || raw.length < MIN_PASSWORD_LENGTH) {
    throw new RuleError(`Admin password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (raw.length > 200) throw new RuleError("Admin password is too long.");
  return raw;
}

function createSession(): string {
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_HOURS * 3600_000);
  run("DELETE FROM admin_sessions WHERE expires_at <= ?", now.toISOString());
  run(
    "INSERT INTO admin_sessions (token, created_at, expires_at) VALUES (?, ?, ?)",
    token,
    now.toISOString(),
    expires.toISOString(),
  );
  return token;
}

export function adminStatus(): { hasPassword: boolean } {
  return { hasPassword: Boolean(getSetting("password_hash")) };
}

/** First-time setup. Works only while no admin password exists. */
export function setupAdminPassword(raw: unknown): { token: string } {
  const password = checkPasswordShape(raw);
  if (getSetting("password_hash")) throw new RuleError("Admin password is already set. Sign in instead.");
  const salt = randomBytes(16).toString("hex");
  setSetting("password_salt", salt);
  setSetting("password_hash", passwordHash(password, salt));
  setSetting("password_set_at", new Date().toISOString());
  return { token: createSession() };
}

export function adminLogin(raw: unknown): { token: string } {
  const stored = getSetting("password_hash");
  const salt = getSetting("password_salt");
  if (!stored || !salt) throw new RuleError("No admin password is set yet.");
  if (typeof raw !== "string" || raw.length === 0) throw new RuleError("Enter the admin password.");
  const expected = Buffer.from(stored, "hex");
  const actual = Buffer.from(passwordHash(raw, salt), "hex");
  const valid = expected.length === actual.length && timingSafeEqual(expected, actual);
  if (!valid) throw new RuleError("Wrong admin password.", 401);
  return { token: createSession() };
}

export function adminLogout(raw: unknown): { ok: true } {
  if (typeof raw === "string" && raw.length > 0) run("DELETE FROM admin_sessions WHERE token = ?", raw);
  return { ok: true };
}

function bearerToken(header: unknown): string {
  if (typeof header !== "string") return "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : "";
}

/** Check the admin session token from the Authorization header. */
export function requireAdmin(header: unknown): string {
  const token = bearerToken(header);
  if (!token) throw new RuleError("Admin sign-in is required.", 401);
  const session = one("SELECT expires_at FROM admin_sessions WHERE token = ?", token);
  if (!session || String(session.expires_at) <= new Date().toISOString()) {
    if (session) run("DELETE FROM admin_sessions WHERE token = ?", token);
    throw new RuleError("Admin session has expired. Sign in again.", 401);
  }
  return token;
}

function locationName(id: unknown): string {
  const key = String(id ?? "");
  return LOCATIONS.find((loc) => loc.id === key)?.name ?? key ?? "";
}

function lifeStatus(character: Row | undefined, now: string | null): string {
  if (!character) return "No character yet";
  if (character.jail_until && now && String(character.jail_until) > now) return "In a police cell";
  if (character.hospital_until && now && String(character.hospital_until) > now) return "In hospital";
  return "Active";
}

/** Read-only summary of every player in the current database. */
export function adminPlayers() {
  const players = many("SELECT id, display_name, created_at FROM players ORDER BY created_at DESC");
  const summaries = players.map((player) => {
    const playerId = String(player.id);
    const save = one(
      "SELECT now, day, objective, last_seen_at FROM saves WHERE player_id = ? ORDER BY rowid DESC LIMIT 1",
      playerId,
    );
    const now = save?.now ? String(save.now) : null;
    const character = one("SELECT * FROM characters WHERE player_id = ? ORDER BY rowid LIMIT 1", playerId);
    const home = character?.household_id
      ? one("SELECT label, location_id, kind, tenancy, monthly_rent FROM households WHERE id = ?", character.household_id)
      : undefined;
    const householdSize = character?.household_id
      ? Number(
          one(
            "SELECT COUNT(*) AS n FROM npcs WHERE household_id = ? AND death_date IS NULL",
            character.household_id,
          )?.n ?? 0,
        ) + 1
      : 0;
    const employment = one(
      `SELECT e.role, e.salary, e.status, e.department, c.name AS company_name
       FROM employments e LEFT JOIN companies c ON c.id = e.company_id
       WHERE e.person_id = ? AND e.person_kind = 'player'
       ORDER BY e.start_date DESC LIMIT 1`,
      playerId,
    );
    const accounts = many(
      `SELECT a.kind, a.label, a.credit_limit,
         COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.account_id = a.id AND t.status = 'posted'), 0) AS balance
       FROM ledger_accounts a WHERE a.player_id = ?`,
      playerId,
    );
    const personal = accounts.find((a) => a.kind === "personal");
    const totalBalance = accounts.reduce((sum, a) => sum + Number(a.balance ?? 0), 0);
    const companies = many(
      `SELECT DISTINCT c.id, c.name, c.status, c.valuation, c.cash, c.industry
       FROM companies c JOIN shareholdings s ON s.company_id = c.id
       WHERE s.shareholder_id = ? AND c.player_owned = 1 AND c.status != 'sold'`,
      playerId,
    ).map((c) => ({
      id: String(c.id),
      name: String(c.name),
      industry: String(c.industry ?? ""),
      status: String(c.status ?? ""),
      valuation: Number(c.valuation ?? 0),
      cash: Number(c.cash ?? 0),
    }));
    const assets = one(
      "SELECT COUNT(*) AS n, COALESCE(SUM(value), 0) AS value FROM player_assets WHERE player_id = ? AND status != 'sold'",
      playerId,
    );
    const loans = one(
      "SELECT COUNT(*) AS n, COALESCE(SUM(amount - COALESCE(paid, 0)), 0) AS outstanding FROM loans WHERE player_id = ? AND status = 'active'",
      playerId,
    );
    const unread = Number(
      one("SELECT COUNT(*) AS n FROM notifications WHERE player_id = ? AND read = 0", playerId)?.n ?? 0,
    );
    const contacts = Number(
      one("SELECT COUNT(*) AS n FROM relationships WHERE player_id = ?", playerId)?.n ?? 0,
    );
    const messages = Number(
      one("SELECT COUNT(*) AS n FROM messages WHERE player_id = ?", playerId)?.n ?? 0,
    );
    return {
      id: playerId,
      displayName: String(player.display_name),
      createdAt: String(player.created_at),
      game: save
        ? {
            now,
            day: Number(save.day ?? 1),
            objective: String(save.objective ?? ""),
            lastSeenAt: save.last_seen_at ? String(save.last_seen_at) : null,
          }
        : null,
      character: character
        ? {
            name:
              String(character.preferred_name ?? "").trim() ||
              `${String(character.first_name)} ${String(character.surname)}`.trim(),
            age: Number(character.age ?? 0),
            background: String(character.background ?? ""),
            personality: String(character.personality ?? ""),
            startPath: String(character.start_path ?? ""),
            xp: Number(character.xp ?? 0),
            energy: Number(character.energy ?? 100),
            food: Number(character.food ?? 100),
            hydration: Number(character.hydration ?? 100),
            status: lifeStatus(character, now),
            locationId: String(character.location_id ?? ""),
            locationName: locationName(character.location_id),
          }
        : null,
      home: home
        ? {
            label: String(home.label ?? ""),
            locationId: String(home.location_id ?? ""),
            locationName: locationName(home.location_id),
            kind: String(home.kind ?? ""),
            tenancy: home.tenancy ? String(home.tenancy) : null,
            monthlyRent: Number(home.monthly_rent ?? 0),
            householdSize,
          }
        : null,
      job: employment
        ? {
            role: String(employment.role ?? ""),
            company: employment.company_name ? String(employment.company_name) : null,
            department: String(employment.department ?? ""),
            salary: Number(employment.salary ?? 0),
            status: String(employment.status ?? ""),
          }
        : null,
      accounts: {
        count: accounts.length,
        wallet: Number(personal?.balance ?? 0),
        totalBalance,
      },
      companies,
      assets: {
        count: Number(assets?.n ?? 0),
        value: Number(assets?.value ?? 0),
      },
      loans: {
        active: Number(loans?.n ?? 0),
        outstanding: Number(loans?.outstanding ?? 0),
      },
      activity: { unreadNotifications: unread, contacts, messages },
    };
  });
  return {
    generatedAt: new Date().toISOString(),
    totalPlayers: summaries.length,
    players: summaries,
  };
}
