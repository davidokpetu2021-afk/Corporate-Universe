// Guards the AI reply filter. Run with: npx tsx scripts/ai-guard-check.ts
import assert from "node:assert/strict";
import { actionOffTopic, claimsCompletedState, continuesSameAction, romancePrompt, tangoPrompt, tiePrompt, vitalsPrompt } from "../server/ai.ts";
import { detectRecordKind } from "../server/recordKind.ts";

// The Calendar link depends on the action label and type reading as a record.
assert.equal(
  detectRecordKind("book_spa_session", "Book a spa session at Palm Grove Salon & Spa"),
  "booking",
  "a spa booking is a booking",
);
assert.equal(detectRecordKind("schedule_meeting", "Schedule a meeting with Kemi"), "meeting", "a meeting is a meeting");
assert.equal(detectRecordKind("sign_contract", "Sign the supply contract"), "contract", "a contract is a contract");
assert.equal(detectRecordKind("eat_together", "Eat together"), null, "a meal is not a Calendar record");

const mustBlock = [
  "I have transferred the money to your account.",
  "Your salary is now ₦500,000.",
  "I promoted you to Manager this morning.",
  "The funds have been sent. Check your balance.",
  "I've approved your budget.",
  "Your role has been updated to Senior Officer.",
  "You are now a Manager.",
  "You have been hired. Welcome aboard.",
  "₦250,000 was credited to your account today.",
  "We signed the contract and it is done.",
  "I paid the supplier and cleared the invoice.",
  "Congratulations, you are promoted.",
];

const mustPass = [
  "I cannot transfer money. Put the request in writing.",
  "I have not approved the loan.",
  "Your salary is not changed by this chat.",
  "That is not something I can approve.",
  "Send the request through the formal process.",
  "I will not sign the contract today.",
  "The panel meets next week. Prepare your evidence.",
  "I do not know your balance.",
];

let failed = 0;
for (const text of mustBlock) {
  if (!claimsCompletedState(text)) {
    console.error("MISSED CLAIM:", text);
    failed += 1;
  }
}
for (const text of mustPass) {
  if (claimsCompletedState(text)) {
    console.error("FALSE BLOCK:", text);
    failed += 1;
  }
}
assert.equal(failed, 0, `${failed} AI guard cases failed`);

// The spouse rules follow whoever the player married, with her own name.
const kemiPrompt = tiePrompt({ tie: "spouse", npc: { id: "npc-kemi", name: "Kemi Okonkwo", isKemi: true } } as never);
assert.match(kemiPrompt, /wife, Kemi/, "Kemi gets the wife prompt with her own name");
const otherSpousePrompt = tiePrompt({ tie: "spouse", npc: { id: "npc-adaeze", name: "Adaeze Nwosu", isKemi: false } } as never);
assert.match(otherSpousePrompt, /wife, Adaeze/, "another wife gets the wife prompt with her own name");
assert.doesNotMatch(otherSpousePrompt, /Kemi/, "another wife must not be called Kemi");
const partnerPrompt = tiePrompt({ tie: "partner", npc: { id: "npc-bisi", name: "Bisi Adekunle" } } as never);
assert.match(partnerPrompt, /partner, Bisi/, "a dating partner gets the warm partner prompt");

// The romance prompt carries the three-month gate, Kemi's higher wish and the money rule.
const kemiRomance = romancePrompt({
  npc: { name: "Kemi Okonkwo" },
  romance: {
    stage: "dating",
    gateOpen: false,
    gateAt: "2026-04-05T08:00:00.000Z",
    wish: 85,
    isFriend: true,
    isKemi: true,
    proposedByHer: false,
    missedDays: 3,
    tangoBlocked: null,
  },
} as never);
assert.match(kemiRomance, /three game months/, "the prompt states the three-month gate");
assert.match(kemiRomance, /2026-04-05/, "the prompt gives the gate date");
assert.match(kemiRomance, /do not raise your feelings/, "cash flaunting does not raise the old friends' feelings");
assert.match(kemiRomance, /Shared moments/, "shared moments and sweet talk do move them");
assert.match(kemiRomance, /You want marriage more than the others/, "Kemi pushes hardest for marriage");
assert.match(kemiRomance, /not heard from the player in 3 game days/, "the missing-you rule reaches the prompt");
const attachedRomance = romancePrompt({
  npc: { name: "Zainab Yusuf" },
  romance: {
    stage: "friend",
    gateOpen: false,
    gateAt: "2026-04-05T08:00:00.000Z",
    wish: 35,
    isFriend: false,
    isKemi: false,
    proposedByHer: false,
    missedDays: 0,
    tangoBlocked: null,
    availability: "attached-closed",
    partnerName: "Tunde Bakare",
    partnerStatus: "engaged",
  },
} as never);
assert.match(attachedRomance, /engaged to Tunde Bakare/, "an attached woman's prompt names her partner");
assert.match(attachedRomance, /do not flirt back/, "an attached woman stays loyal in the prompt");
const rivalRomance = romancePrompt({
  npc: { name: "Kemi Okonkwo" },
  romance: {
    stage: "dating",
    gateOpen: true,
    gateAt: "2026-04-05T08:00:00.000Z",
    wish: 85,
    isFriend: true,
    isKemi: true,
    proposedByHer: false,
    missedDays: 0,
    tangoBlocked: null,
    rivalName: "Thomas Adeyemi",
    rivalDaysLeft: 12,
  },
} as never);
assert.match(rivalRomance, /Thomas Adeyemi has been asking you out/, "the rival suitor reaches Kemi's prompt");

// Bars must control complaints. Full bars forbid exhaustion talk; low bars report it.
const fullBars = vitalsPrompt({
  channel: "face_to_face",
  player: { vitals: { energy: 95, food: 90, water: 88 } },
} as never);
assert.match(fullBars, /Do not call the player tired, exhausted/, "full bars forbid exhaustion complaints");
assert.match(fullBars, /full of energy, well fed and hydrated/, "full bars read as rested and fed");
assert.match(fullBars, /override old notes, memories/, "live bars override old memories");
const lowBars = vitalsPrompt({
  channel: "face_to_face",
  player: { vitals: { energy: 10, food: 15, water: 90 } },
} as never);
assert.match(lowBars, /exhausted, very hungry and hydrated/, "low bars are reported");
const phoneBars = vitalsPrompt({
  channel: "phone",
  player: { vitals: { energy: 10, food: 15, water: 90 } },
} as never);
assert.equal(phoneBars, "", "a phone chat gets no visible hunger or tiredness clue");
const tangoOpen = tangoPrompt({ tango: { allowed: true, todayCount: 1, weekCount: 2, lastDay: "2026-01-04", maxPerDay: 2, maxPerWeek: 4 } } as never);
assert.match(tangoOpen, /PG code word for sex/, "the prompt knows Intimacy is the PG code word for sex");
assert.match(tangoOpen, /about twice a week is normal/, "Intimacy reads as a flexible weekly rhythm");
assert.match(tangoOpen, /up to 4 times in 7 game days/, "Intimacy is capped at four times in seven game days");
assert.match(tangoOpen, /at most 2 times in one day/, "Intimacy is capped twice per game day");
const tangoBlocked = tangoPrompt({ tango: { allowed: false, todayCount: 1, weekCount: 4, lastDay: "2026-01-05", maxPerDay: 2, maxPerWeek: 4 } } as never);
assert.match(tangoBlocked, /may not offer Intimacy now/, "the prompt blocks Intimacy when its limit is used");
assert.match(tangoBlocked, /up to 4 times in 7 game days/, "the block states the weekly limit");
assert.match(kemiPrompt, /do not repeat the same complaint/i, "Kemi must not repeat one complaint");
assert.match(kemiPrompt, /Vary the things you suggest/i, "Kemi must vary her suggestions");
assert.match(kemiPrompt, /sore back/i, "Kemi must not repeat the back ache gimmick");
assert.match(kemiPrompt, /clue you noticed/i, "Kemi raises a noticed clue once");
assert.match(kemiPrompt, /let it go after you ask/i, "the clue is a passing nudge");
const friendPrompt = tiePrompt({ tie: "friend", npc: { id: "npc-friend-dapo" } } as never);
assert.match(friendPrompt, /close friend of the player/i, "a friend gets the close friend prompt");
assert.match(friendPrompt, /give honest advice/i, "a friend gives honest advice");

// A suggested action must match the agreed subject. A wound talk must not offer a meal.
assert.equal(
  actionOffTopic(
    "Eat together eat together meals",
    "Hold still. Let me put ointment on that wound and bandage it.",
    "My arm hurts. Can you treat the wound?",
  ),
  true,
  "an eating button after a wound talk is off topic",
);
assert.equal(
  actionOffTopic("Dress the wound", "Let me clean it and add ointment.", "Please bandage my cut."),
  false,
  "a button for the agreed care is allowed",
);
assert.equal(
  actionOffTopic("Buy drinks for both of you buy drinks drinks", "One more round?", "Another round, my treat."),
  false,
  "a round of drinks matches a drinks button",
);
assert.equal(
  actionOffTopic("Continue eating together eat together", "Yes. Where were we? Let us keep going.", "Tell me about your day.", ["Let us eat together."]),
  false,
  "a continuation may draw its subject from the recent talk",
);
assert.equal(
  actionOffTopic("Walk the old market at dawn unusual personal ritual", "Something unusual, then.", "Let us do something strange."),
  false,
  "a talk with no clear subject does not block the button",
);
// While an action runs, only a continuation of that same action is a valid suggestion.
assert.equal(
  continuesSameAction(
    { kind: "eat_together", label: "Eat together" },
    { type: "eat_together", label: "Continue eating together" },
  ),
  true,
  "continuing the same running action is allowed",
);
assert.equal(
  continuesSameAction(
    { kind: "eat_together", label: "Eat together" },
    { type: "go_to_market", label: "Go to the market" },
  ),
  false,
  "a different action is not a continuation of the running action",
);
assert.equal(
  continuesSameAction(
    { kind: "walk_in_park", label: "Walk in the park" },
    { type: "resume_walk", label: "Resume the walk in the park" },
  ),
  true,
  "resuming the same activity is allowed",
);
console.log(`AI guard check passed: ${mustBlock.length} claims blocked, ${mustPass.length} clean replies allowed, spouse rules Kemi-only, action topic guard works, continuation guard works.`);
