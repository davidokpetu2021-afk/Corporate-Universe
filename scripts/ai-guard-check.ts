// Guards the AI reply filter. Run with: npx tsx scripts/ai-guard-check.ts
import assert from "node:assert/strict";
import { actionOffTopic, claimsCompletedState, continuesSameAction, tangoPrompt, tiePrompt, vitalsPrompt } from "../server/ai.ts";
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

// The wife-only AI rules apply to Kemi alone. Other spouses get the generic tone.
const kemiPrompt = tiePrompt({ tie: "spouse", npc: { id: "npc-kemi", isKemi: true } } as never);
assert.match(kemiPrompt, /wife, Kemi/, "Kemi gets her wife-only prompt");
const otherSpousePrompt = tiePrompt({ tie: "spouse", npc: { id: "npc-adaeze", isKemi: false } } as never);
assert.doesNotMatch(otherSpousePrompt, /Kemi/, "another spouse must not get Kemi's rules");
const spoofedPrompt = tiePrompt({ tie: "spouse", npc: { id: "npc-kemi", isKemi: false } } as never);
assert.doesNotMatch(spoofedPrompt, /wife, Kemi/, "the id alone must not unlock Kemi's rules");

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
const tangoOpen = tangoPrompt({ tango: { allowed: true, todayCount: 1, lastDay: "2026-01-04", maxPerDay: 2 } } as never);
assert.match(tangoOpen, /PG code word for sex/, "the prompt knows Tango is the PG code word for sex");
assert.match(tangoOpen, /at most 2 times in one game day/, "Tango is capped twice per game day");
const tangoBlocked = tangoPrompt({ tango: { allowed: false, todayCount: 2, lastDay: "2026-01-05", maxPerDay: 2 } } as never);
assert.match(tangoBlocked, /may not offer Tango now/, "the prompt blocks Tango when its limit is used");
assert.match(tangoBlocked, /never on two days in a row/, "Tango never happens on two days in a row");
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
