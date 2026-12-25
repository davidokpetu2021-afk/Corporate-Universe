// Checks that startup works on a fresh database and migrates an old one.
// Run with: npx tsx scripts/db-check.ts
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const mode = process.argv[2];

async function checkFresh(): Promise<void> {
  const { db, backupDatabase, backupStale, backupStatus, checkBackup, listBackups, restoreBackup } = await import(
    "../server/db.ts"
  );
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(
    (r) => r.name,
  );
  assert.ok(tables.includes("adoptions"), "fresh database has the adoptions table");
  assert.ok(tables.includes("notifications"), "fresh database has the notifications table");
  for (const table of ["npc_actions", "agreements", "npc_transfers", "npc_overrides"]) {
    assert.ok(tables.includes(table), `fresh database has the ${table} table`);
  }
  const adoptionCols = (db.prepare("PRAGMA table_info(adoptions)").all() as { name: string }[]).map((c) => c.name);
  assert.ok(adoptionCols.includes("dismissed"), "fresh adoptions table has dismissed");
  const noticeCols = (db.prepare("PRAGMA table_info(notifications)").all() as { name: string }[]).map((c) => c.name);
  for (const col of ["sender", "attachment", "action", "priority", "banner_at", "repeat_count"]) {
    assert.ok(noticeCols.includes(col), `fresh notifications table has ${col}`);
  }
  // A row can be written to adoptions at once.
  db.prepare(
    "INSERT INTO adoptions (id, player_id, stage, started_at, stage_at) VALUES ('ad-1', 'p-1', 'waiting', '2026-01-01', '2026-01-01')",
  ).run();
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM adoptions").get() as { n: number }).n, 1);
  const backup = backupDatabase();
  assert.ok(backup && existsSync(backup), "a database backup file is written");
  const status = backupStatus();
  assert.ok(status.backupCount >= 1, "backup status counts the backup files");
  assert.ok(status.databaseBytes > 0, "backup status reports the database size");
  assert.equal(status.stale, false, "a new backup is not stale");
  const now = Date.now();
  assert.equal(backupStale(null, now), true, "no backup counts as stale");
  assert.equal(
    backupStale(new Date(now - 47 * 3600_000).toISOString(), now),
    false,
    "a backup under two days old is not stale",
  );
  assert.equal(
    backupStale(new Date(now - 49 * 3600_000).toISOString(), now),
    true,
    "a backup over two days old is stale",
  );

  const name = backup!.split(/[\\/]/).pop()!;
  const checked = checkBackup(name);
  assert.equal(checked.ok, true, "backup check reports a healthy copy");
  assert.ok(checked.tables > 0, "backup check counts the tables");
  assert.ok(checked.players >= 0 && checked.saves >= 0, "backup check counts the players and saves");
  assert.throws(() => checkBackup("../outside.db"), /valid backup file/i, "bad backup names are rejected");
  const corruptName = "corporate-universe-19990101T000000.db";
  const corruptPath = join(dirname(backup!), corruptName);
  writeFileSync(corruptPath, "not a database");
  assert.throws(
    () => checkBackup(corruptName),
    /cannot be opened|integrity|not a game backup/i,
    "a damaged backup fails the check",
  );
  unlinkSync(corruptPath);

  db.prepare("DELETE FROM adoptions WHERE id = 'ad-1'").run();
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM adoptions").get() as { n: number }).n, 0);
  const restored = restoreBackup(name);
  assert.equal(restored.ok, true, "restore reports success");
  assert.ok(existsSync(restored.safetyBackup ?? ""), "restore saves the current data first");
  assert.equal(
    (db.prepare("SELECT COUNT(*) AS n FROM adoptions").get() as { n: number }).n,
    1,
    "restore brings back the backed-up rows",
  );
  assert.ok(listBackups().length >= 1, "backup list is not empty");

  // Guarded actions stop after their attempt limit.
  const { checkAdminRateLimit, clearAdminRateLimit } = await import("../server/admin.ts");
  const ip = "db-check-ip";
  for (let i = 0; i < 10; i += 1) checkAdminRateLimit("rotate", ip);
  assert.throws(
    () => checkAdminRateLimit("rotate", ip),
    (err: unknown) =>
      err instanceof Error && /Too many attempts/.test(err.message) && (err as { status?: number }).status === 429,
    "recovery-code rotation is rate limited",
  );
  clearAdminRateLimit("rotate", ip);
  checkAdminRateLimit("rotate", ip);
  for (let i = 0; i < 5; i += 1) checkAdminRateLimit("restore", ip);
  assert.throws(() => checkAdminRateLimit("restore", ip), /Too many attempts/, "backup restore is rate limited");
  clearAdminRateLimit("restore", ip);
}

async function checkOld(): Promise<void> {
  const { db } = await import("../server/db.ts");
  const noticeCols = (db.prepare("PRAGMA table_info(notifications)").all() as { name: string }[]).map((c) => c.name);
  for (const col of ["sender", "attachment", "action", "priority", "banner_at", "repeat_count"]) {
    assert.ok(noticeCols.includes(col), `old notifications table gets ${col}`);
  }
  const adoptionCols = (db.prepare("PRAGMA table_info(adoptions)").all() as { name: string }[]).map((c) => c.name);
  assert.ok(adoptionCols.includes("dismissed"), "old adoptions table gets dismissed");

  const rows = db.prepare("SELECT id, app, action FROM notifications ORDER BY id").all() as {
    id: string;
    app: string;
    action: string | null;
  }[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  assert.equal(byId.get("n1")?.app, "hospital", "hospital mail moves to the hospital app");
  assert.equal(byId.get("n1")?.action, "/phone/hospital", "old hospital link moves to the phone");
  assert.equal(byId.get("n2")?.app, "gym", "gym mail moves to the gym app");
  assert.equal(byId.get("n2")?.action, "/phone/gym", "old gym link moves to the phone");
  assert.equal(byId.get("n3")?.app, "hospital", "hospital title moves to the hospital app");
  assert.equal(byId.get("n3")?.action, "/phone/hospital", "old hospital world link moves to the phone");
  assert.equal(byId.get("n4")?.app, "housing", "housing mail moves to the housing app");
  assert.equal(byId.get("n5")?.app, "mail", "plain mail stays in mail");
  assert.equal(byId.get("n5")?.action, null, "plain mail keeps its empty action");
  assert.equal(byId.get("n6")?.app, "bank", "other apps stay as they are");
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM adoptions").get() as { n: number }).n, 1, "old adoption row stays");
}

function runChild(childMode: string, dbPath: string): void {
  const result = spawnSync(process.execPath, ["--import", "tsx", SELF, childMode], {
    env: { ...process.env, DB_PATH: dbPath },
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`DB check ${childMode} failed:\n${result.stdout}\n${result.stderr}`);
  }
}

if (mode === "fresh") {
  await checkFresh();
  console.log("Fresh database check passed.");
} else if (mode === "old") {
  await checkOld();
} else {
  const dir = mkdtempSync(join(tmpdir(), "cu-db-check-"));
  try {
    runChild("fresh", join(dir, "fresh.db"));

    // A database from the build before the notice migration and the
    // adoptions.dismissed column.
    const oldPath = join(dir, "old.db");
    const fixture = new DatabaseSync(oldPath);
    fixture.exec(`
      CREATE TABLE players (
        id TEXT PRIMARY KEY,
        player_key TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE notifications (
        id TEXT PRIMARY KEY,
        player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
        app TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        event_id TEXT,
        read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        sender TEXT,
        attachment TEXT,
        action TEXT
      );
      CREATE TABLE adoptions (
        id TEXT PRIMARY KEY,
        player_id TEXT NOT NULL,
        stage TEXT NOT NULL,
        child_id TEXT,
        child_name TEXT,
        child_age INTEGER,
        child_gender TEXT,
        started_at TEXT NOT NULL,
        stage_at TEXT NOT NULL,
        wait_until TEXT,
        court_at TEXT,
        approved INTEGER,
        note TEXT
      );
      INSERT INTO players VALUES ('p1', 'player-key-1234', 'Ada', '2026-01-01');
      INSERT INTO adoptions (id, player_id, stage, started_at, stage_at) VALUES ('a1', 'p1', 'home', '2026-01-01', '2026-01-01');
      INSERT INTO notifications (id, player_id, app, title, body, created_at, sender, action) VALUES
        ('n1', 'p1', 'mail', 'Hospital bill - Antenatal visit', 'Pay the bill.', '2026-01-01', 'Hospital billing', '/life?focus=hospital'),
        ('n2', 'p1', 'mail', 'Gym membership restored', 'Welcome back.', '2026-01-01', 'Gym desk', '/life?focus=gym'),
        ('n3', 'p1', 'mail', 'Birth registered', 'The birth is recorded.', '2026-01-01', 'Hospital', '/world/birth'),
        ('n4', 'p1', 'mail', 'New home ready', 'Your keys are ready.', '2026-01-01', 'Estate office', '/life?focus=housing'),
        ('n5', 'p1', 'mail', 'Offer letter', 'Please review the offer.', '2026-01-01', 'Ada', NULL),
        ('n6', 'p1', 'bank', 'Wallet cover active', 'Cover is on.', '2026-01-01', 'Bank', NULL);
    `);
    fixture.close();
    runChild("old", oldPath);
    // A second start on the same old database must also pass.
    runChild("old", oldPath);
    console.log("Old database migration check passed.");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log("Database startup and migration check passed.");
}
