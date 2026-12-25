// Unit checks for pure helpers in server/domain.ts and src/lib.
// Run with: npx tsx scripts/unit-check.ts
import assert from "node:assert/strict";
import { addDays, formatAccount, formatPhone, npcRank, phoneForNpc, accountNumberFor } from "../server/domain.ts";
import { nextStepFor } from "../src/lib/nextStep.ts";
import { monthlySpendingFromRows, weeklyFromRows } from "../server/weekly.ts";
import type { GameState } from "../src/types.ts";

assert.equal(npcRank("Chief Executive Officer"), 10);
assert.equal(npcRank("Junior Clerk"), 2);
assert.equal(npcRank("Software Engineer"), 4);
assert.equal(npcRank("Unknown role"), 3);

const phone = phoneForNpc("npc-1");
assert.equal(phone.length, 8);
assert.equal(formatPhone(phone), `${phone.slice(0, 4)} ${phone.slice(4)}`);

const acct = accountNumberFor("seed-1");
assert.equal(acct.length, 10);
assert.equal(formatAccount(acct), `${acct.slice(0, 3)} ${acct.slice(3, 6)} ${acct.slice(6)}`);
assert.equal(formatAccount("abc"), "");

const next = addDays("2026-12-20T12:00:00.000Z", 2);
assert.ok(next > "2026-12-20");

// --- Home "Next step" choice.
const base = {
  character: { energy: 80, food: 80, hydration: 80, location_id: "civic-quarter" },
  jail: { active: false, reason: null, daysLeft: 0 },
  bills: [],
  calendar: [],
  employment: null,
  workTasks: [],
  notifications: [],
  housing: null,
};
const asState = (patch: Record<string, unknown>) => ({ ...base, ...patch }) as unknown as GameState;

assert.equal(nextStepFor(asState({})).title, "Find work");
assert.equal(nextStepFor(asState({ jail: { active: true, reason: "Unpaid loan", daysLeft: 2 } })).title, "Serve your sentence");
assert.equal(
  nextStepFor(asState({ character: { ...base.character, energy: 12 } })).title,
  "Restore your energy",
);
assert.equal(
  nextStepFor(asState({ calendar: [{ status: "overdue", title: "Rent review" }] })).title,
  "Rent review",
);
const job = { company_location: "orbit-tower", access_card: 1, onboarding_completed_at: "2026-01-06" };
assert.equal(
  nextStepFor(asState({ employment: job, character: { ...base.character, location_id: "orbit-tower" }, workTasks: [{ status: "open", title: "Send report" }] })).to,
  undefined,
  "at the office there is no travel button",
);
assert.equal(
  nextStepFor(asState({ employment: job, workTasks: [{ status: "open", title: "Send report" }] })).to,
  "/world/orbit-tower",
);
assert.equal(
  nextStepFor(asState({ employment: { company_location: "orbit-tower", access_card: 0, onboarding_completed_at: null } })).title,
  "Collect your access card",
);

// --- Weekly totals ignore old entries, pending entries and own-account transfers.
const now = "2026-01-20T12:00:00.000Z";
const tx = (daysAgo: number, amount: number, type: string, status = "posted") => ({
  timestamp: new Date(Date.parse(now) - daysAgo * 86400_000).toISOString(),
  amount,
  type,
  status,
});

// The server weekly totals apply the rules to any number of rows.
const serverWeek = weeklyFromRows(
  [
    { timestamp: tx(1, 1000, "salary").timestamp, amount: 1000, type: "salary", status: "posted" },
    { timestamp: tx(2, -250, "bill_electricity").timestamp, amount: -250, type: "bill_electricity", status: "posted" },
    { timestamp: tx(3, -5000, "transfer").timestamp, amount: -5000, type: "transfer", status: "posted" },
    { timestamp: tx(8, 9999, "salary").timestamp, amount: 9999, type: "salary", status: "posted" },
    { timestamp: tx(1, -70, "share_purchase").timestamp, amount: -70, type: "share_purchase", status: "pending" },
  ],
  [
    new Date(Date.parse(now) - 2 * 86400_000).toISOString(),
    new Date(Date.parse(now) - 9 * 86400_000).toISOString(),
    null,
  ],
  now,
);
assert.equal(serverWeek.moneyIn, 1000);
assert.equal(serverWeek.moneyOut, 250);
assert.equal(serverWeek.net, 750);
assert.equal(serverWeek.tasksDone, 1);
assert.equal(serverWeek.windowDays, 7);

// --- Monthly spending counts outflows and skips own-account moves.
const spendingRows = [
  { timestamp: "2026-01-05T10:00:00.000Z", amount: -250, type: "food", status: "posted" },
  { timestamp: "2026-01-06T10:00:00.000Z", amount: -5000, type: "transfer_out", status: "posted" },
  { timestamp: "2026-01-07T10:00:00.000Z", amount: -900, type: "capital_contribution", status: "posted" },
  { timestamp: "2026-01-08T10:00:00.000Z", amount: 50000, type: "salary", status: "posted" },
  { timestamp: "2025-12-10T10:00:00.000Z", amount: -1000, type: "rent", status: "posted" },
  { timestamp: "2025-11-11T10:00:00.000Z", amount: -700, type: "bill", status: "posted" },
  { timestamp: "2025-07-11T10:00:00.000Z", amount: -50, type: "food", status: "posted" },
];
const spending = monthlySpendingFromRows(spendingRows, now);
assert.equal(spending.length, 6, "spending covers six months");
assert.equal(spending[spending.length - 1].month, "2026-01");
assert.equal(spending[spending.length - 1].spent, 250, "own-account moves and income are not spending");
assert.equal(spending.find((entry) => entry.month === "2025-12")?.spent, 1000, "older months keep their spending");
assert.equal(spending.find((entry) => entry.month === "2025-11")?.spent, 700, "each month adds only its own rows");
assert.equal(spending[0].spent, 0, "a month with no outflows is zero");

console.log("Unit check passed.");
