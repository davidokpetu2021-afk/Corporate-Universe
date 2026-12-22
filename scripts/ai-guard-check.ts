// Guards the AI reply filter. Run with: npx tsx scripts/ai-guard-check.ts
import assert from "node:assert/strict";
import { claimsCompletedState, tiePrompt, vitalsPrompt } from "../server/ai.ts";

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
assert.match(kemiPrompt, /do not repeat the same complaint/i, "Kemi must not repeat one complaint");
console.log(`AI guard check passed: ${mustBlock.length} claims blocked, ${mustPass.length} clean replies allowed, spouse rules Kemi-only.`);
