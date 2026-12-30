// Admin access for CUNIVERSE: one admin password, sessions and a read-only
// summary of every player in the current game world.
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db } from "./db.ts";
import { RuleError } from "./hooks.ts";
import { deletePlayerById } from "./account.ts";
import { aiEnabled, aiModelInfo } from "./ai.ts";
import { SIM } from "./sim.ts";
import { LOCATIONS, WORLD_ID } from "./world.ts";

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
const RATE_WINDOW_MS = 15 * 60_000;

type AdminAction = "setup" | "login" | "reset" | "rotate" | "restore";

/** Attempts allowed in one window for each guarded action. */
const RATE_LIMITS: Record<AdminAction, number> = {
  setup: 5,
  login: 5,
  reset: 5,
  rotate: 10,
  restore: 5,
};

interface RateEntry {
  count: number;
  resetAt: number;
}

const adminAttempts = new Map<string, RateEntry>();

function rateKey(action: AdminAction, ip: string): string {
  return `${action}:${ip || "unknown"}`;
}

/** Allow a few tries per window, then block the address for a short time. */
export function checkAdminRateLimit(action: AdminAction, ip: string): void {
  const key = rateKey(action, ip);
  const now = Date.now();
  const entry = adminAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    adminAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (adminAttempts.size > 5000) {
      for (const [oldKey, oldValue] of adminAttempts) {
        if (oldValue.resetAt <= now) adminAttempts.delete(oldKey);
      }
    }
    return;
  }
  if (entry.count >= RATE_LIMITS[action]) {
    const minutes = Math.max(1, Math.ceil((entry.resetAt - now) / 60_000));
    throw new RuleError(
      `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      429,
    );
  }
  entry.count += 1;
  adminAttempts.set(key, entry);
}

/** Clear the block after a successful attempt. */
export function clearAdminRateLimit(action: AdminAction, ip: string): void {
  adminAttempts.delete(rateKey(action, ip));
}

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

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function normalizeRecovery(raw: unknown): string {
  return typeof raw === "string" ? raw.toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
}

function newRecoveryCode(): string {
  const bytes = randomBytes(16);
  let code = "";
  for (let i = 0; i < 16; i += 1) {
    code += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
    if (i % 4 === 3 && i < 15) code += "-";
  }
  return code;
}

/** Write a fresh recovery code. Only its hash is kept. */
function createRecoveryCode(): string {
  const code = newRecoveryCode();
  const salt = randomBytes(16).toString("hex");
  setSetting("recovery_salt", salt);
  setSetting("recovery_hash", passwordHash(normalizeRecovery(code), salt));
  setSetting("recovery_set_at", new Date().toISOString());
  return code;
}

function verifyRecoveryCode(raw: unknown): boolean {
  const stored = getSetting("recovery_hash");
  const salt = getSetting("recovery_salt");
  const normalized = normalizeRecovery(raw);
  if (!stored || !salt || !normalized) return false;
  const expected = Buffer.from(stored, "hex");
  const actual = Buffer.from(passwordHash(normalized, salt), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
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

export function adminStatus(): { hasPassword: boolean; hasRecoveryCode: boolean } {
  return {
    hasPassword: Boolean(getSetting("password_hash")),
    hasRecoveryCode: Boolean(getSetting("recovery_hash")),
  };
}

/** First-time setup. Works only while no admin password exists. */
export function setupAdminPassword(raw: unknown): { token: string; recoveryCode: string } {
  const password = checkPasswordShape(raw);
  if (getSetting("password_hash")) throw new RuleError("Admin password is already set. Sign in instead.");
  const salt = randomBytes(16).toString("hex");
  setSetting("password_salt", salt);
  setSetting("password_hash", passwordHash(password, salt));
  setSetting("password_set_at", new Date().toISOString());
  const recoveryCode = createRecoveryCode();
  return { token: createSession(), recoveryCode };
}

export function adminLogin(raw: unknown): { token: string; recoveryCode?: string } {
  const stored = getSetting("password_hash");
  const salt = getSetting("password_salt");
  if (!stored || !salt) throw new RuleError("No admin password is set yet.");
  if (typeof raw !== "string" || raw.length === 0) throw new RuleError("Enter the admin password.");
  const expected = Buffer.from(stored, "hex");
  const actual = Buffer.from(passwordHash(raw, salt), "hex");
  const valid = expected.length === actual.length && timingSafeEqual(expected, actual);
  if (!valid) throw new RuleError("Wrong admin password.", 401);
  // Older setups have no recovery code yet. Give one on the next sign-in.
  const recoveryCode = getSetting("recovery_hash") ? undefined : createRecoveryCode();
  return recoveryCode ? { token: createSession(), recoveryCode } : { token: createSession() };
}

/** Use a recovery code to set a new password. Old sessions are closed. */
export function resetAdminPassword(
  rawRecoveryCode: unknown,
  rawPassword: unknown,
): { token: string; recoveryCode: string } {
  const password = checkPasswordShape(rawPassword);
  if (!getSetting("recovery_hash") || !getSetting("recovery_salt")) {
    throw new RuleError("No recovery code is set yet. Sign in with your password once to create one.");
  }
  if (!verifyRecoveryCode(rawRecoveryCode)) throw new RuleError("Recovery code is wrong.", 401);
  const salt = randomBytes(16).toString("hex");
  setSetting("password_salt", salt);
  setSetting("password_hash", passwordHash(password, salt));
  setSetting("password_set_at", new Date().toISOString());
  const recoveryCode = createRecoveryCode();
  run("DELETE FROM admin_sessions");
  return { token: createSession(), recoveryCode };
}

/** Replace the recovery code from an already signed-in admin page. */
export function regenerateAdminRecoveryCode(): { recoveryCode: string } {
  return { recoveryCode: createRecoveryCode() };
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

/** Delete one player profile and all of its save data. */
export function adminDeletePlayer(rawPlayerId: unknown): { ok: true; id: string } {
  const id = String(rawPlayerId ?? "");
  deletePlayerById(id);
  return { ok: true, id };
}

/** Read-only summary of every player in the current database. */
export function adminPlayers() {
  const players = many("SELECT id, display_name, created_at, password_hash FROM players ORDER BY created_at DESC");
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
      hasPassword: Boolean(player.password_hash),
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
  const saveVersion = Number(one("SELECT MAX(save_version) AS v FROM saves")?.v ?? 1);
  return {
    generatedAt: new Date().toISOString(),
    totalPlayers: summaries.length,
    players: summaries,
    build: {
      aiAvailable: aiEnabled(),
      aiModels: aiModelInfo(),
      worldId: WORLD_ID,
      saveVersion,
      timeScale: SIM.timeScale,
      realHoursPerGameDay: SIM.realHoursPerGameDay,
    },
  };
}
