// Guards the AI reply filter. Run with: npx tsx scripts/ai-guard-check.ts
import assert from "node:assert/strict";
import { claimsCompletedState } from "../server/ai.ts";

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
console.log(`AI guard check passed: ${mustBlock.length} claims blocked, ${mustPass.length} clean replies allowed.`);
