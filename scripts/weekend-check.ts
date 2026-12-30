// Checks the weekend work rules: shifts, applications, interviews, offers and
// manual reviews wait for Monday, while weekday work still works.
// Run with: npx tsx scripts/weekend-check.ts
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const mode = process.argv[2];

async function checkWeekend(): Promise<void> {
  const { db } = await import("../server/db.ts");
  const {
    createCharacter,
    advanceTime,
    getState,
    doHustleShift,
    applyToVacancy,
    submitInterview,
    respondToOffer,
    requestPerformanceReview,
  } = await import("../server/domain.ts");

  const playerId = createCharacter("weekend-check-key-1234", {
    playerName: "Weekend Check",
    password: "secret123",
    firstName: "Ada",
    surname: "Eze",
    age: 27,
    face: "Round",
    skinTone: "brown",
    hair: "Braids",
    attire: "Business formal",
    background: "state-university",
    personality: "analytical",
    path: "employed",
    allocation: { intelligence: 4, discipline: 4, professionalism: 3 },
  } as never);

  // The game starts on Monday 5 Jan 2026. Advance to Friday 9 Jan.
  advanceTime(playerId, 4);
  const friday = String(getState(playerId).save.now);
  assert.equal(new Date(friday).getUTCDay(), 5, "Friday setup");

  const shift = doHustleShift(playerId, "flyer");
  assert.match(shift.message, /shift done/, "a Friday shift works");

  const applied = applyToVacancy(playerId, "vac-2");
  assert.ok(applied.applicationId, "a Friday application is recorded");
  if (applied.status === "interview") {
    assert.equal(new Date(String(applied.interviewAt)).getUTCDay(), 1, "a Friday interview moves to Monday");
  }

  // Saturday 10 Jan.
  advanceTime(playerId, 1);
  const saturday = String(getState(playerId).save.now);
  assert.equal(new Date(saturday).getUTCDay(), 6, "Saturday setup");

  const { LOCATIONS, locationOpenAt } = await import("../server/world.ts");
  const hope = LOCATIONS.find((l) => l.id === "hope-harbour-orphanage");
  assert.ok(hope && hope.communityId === "railway-quarters", "Hope Harbour is on the world map");
  assert.equal(locationOpenAt("hope-harbour-orphanage", saturday), true, "Hope Harbour is open on weekends");

  const saturdayShift = doHustleShift(playerId, "flyer");
  assert.match(saturdayShift.message, /shift done/, "City Hustle shifts work on weekends");
  assert.throws(
    () => applyToVacancy(playerId, "vac-1"),
    /No new job applications on weekends/,
    "new applications are blocked on weekends",
  );
  if (applied.status === "interview") {
    assert.throws(
      () => submitInterview(playerId, applied.applicationId, []),
      /Interviews run on weekdays/,
      "interviews are blocked on weekends",
    );
  }

  // An open offer cannot be accepted on a weekend.
  const vacancy = db.prepare("SELECT company_id FROM vacancies WHERE id = 'vac-1'").get() as { company_id: string };
  const offerId = "weekend-offer-1";
  db.prepare(
    `INSERT INTO applications
      (id, player_id, vacancy_id, company_id, status, note, created_at, offer_salary, offer_expires_at)
     VALUES (?, ?, 'vac-1', ?, 'offered', '', ?, 200000, ?)`,
  ).run(offerId, playerId, vacancy.company_id, saturday, "2026-01-12T09:00:00.000Z");
  assert.throws(
    () => respondToOffer(playerId, offerId, "accept"),
    /No new work on weekends/,
    "offer acceptance is blocked on weekends",
  );

  const review = requestPerformanceReview(playerId);
  assert.match(review.message, /Reviews run on weekdays/, "manual reviews wait for Monday");

  console.log("Weekend rules check passed: City Hustle works every day; applications, interviews, offers and reviews wait for Monday.");
}

if (mode === "run") {
  await checkWeekend();
} else {
  const dir = mkdtempSync(join(tmpdir(), "cu-weekend-check-"));
  try {
    const result = spawnSync(process.execPath, ["--import", "tsx", SELF, "run"], {
      env: { ...process.env, DB_PATH: join(dir, "weekend.db") },
      encoding: "utf8",
    });
    if (result.status !== 0) {
      throw new Error(`Weekend check failed:\n${result.stdout}\n${result.stderr}`);
    }
    console.log("Weekend rules check passed.");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
