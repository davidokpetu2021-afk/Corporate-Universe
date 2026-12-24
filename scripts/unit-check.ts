// Unit checks for pure helpers in server/domain.ts.
// Run with: npx tsx scripts/unit-check.ts
import assert from "node:assert/strict";
import { addDays, formatAccount, formatPhone, npcRank, phoneForNpc, accountNumberFor } from "../server/domain.ts";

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

console.log("Unit check passed.");