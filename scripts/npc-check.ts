// Checks NPC money awareness, action execution, receipts, agreements,
// insufficient funds, refusals, witness memory and relationship calibration.
// Run with: npx tsx scripts/npc-check.ts
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const mode = process.argv[2];

async function checkNpc(): Promise<void> {
  process.env.AI_API_KEY = "test-npc-key";
  process.env.AI_BASE_URL = "https://ai.test/v1";
  process.env.AI_MODEL = "test-model";
  delete process.env.AI_FALLBACK_API_KEY;
  delete process.env.AI_FALLBACK_MODEL;

  let nextAi: Record<string, unknown> = {};
  let lastSystemPrompt = "";
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { messages?: { role?: string; content?: string }[] };
    lastSystemPrompt = body.messages?.find((m) => m.role === "system")?.content ?? "";
    const content = JSON.stringify({
      dialogue: "Fine. Let us do that.",
      intent: "propose_action",
      suggested_action: null,
      relationship_delta: { trust: 0, respect: 0, loyalty: 0, affection: 0, fear: 0, rivalry: 0 },
      agreements: [],
      agreement_updates: [],
      referenced_facts: [],
      memory_candidate: null,
      uncertainty: "knows",
      safety_flags: [],
      ...nextAi,
    });
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content } }] }),
    } as Response;
  }) as typeof fetch;

  const { db } = await import("../server/db.ts");
  const domain = await import("../server/domain.ts");
  const ai = await import("../server/ai.ts");
  const {
    createCharacter,
    getState,
    sendMessage,
    transferToPerson,
    executeNpcAction,
    postTransaction,
    accountNumberFor,
  } = domain;

  const playerId = createCharacter("npc-check-key-1234", {
    firstName: "Tunde",
    surname: "Bello",
    age: 28,
    face: "Round",
    skinTone: "brown",
    hair: "Short",
    attire: "Business formal",
    background: "state-university",
    personality: "analytical",
    path: "employed",
    allocation: { intelligence: 4, discipline: 4, professionalism: 3 },
  } as never);

  // A clear midday hour, both at home, and enough money for the tests.
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-05T17:00:00.000Z", playerId);
  // Keep background NPC-initiated chats from spending the hourly AI budget during the test.
  db.prepare("UPDATE relationships SET last_npc_message_at = ? WHERE player_id = ?").run("2026-01-05T16:00:00.000Z", playerId);
  db.prepare("UPDATE characters SET location_id = 'old-town-market' WHERE player_id = ?").run(playerId);
  const personal = db
    .prepare("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'")
    .get(playerId) as { id: string };
  const credit = (amount: number) =>
    postTransaction({
      playerId,
      accountId: personal.id,
      amount,
      type: "test_credit",
      description: "Test credit",
      reference: `test-${Math.random().toString(36).slice(2)}`,
      timestamp: "2026-01-05T17:00:00.000Z",
    });
  credit(5_000_000);
  const balance = () =>
    Number(
      (db
        .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE player_id = ? AND account_id = ? AND status = 'posted'")
        .get(playerId, personal.id) as { total: number }).total,
    );
  const boundNpc = (await getState(playerId)).relationships.find((r) => r.npc_id === "npc-kemi");
  assert.ok(boundNpc, "Kemi is in the player's relationships");
  const kemiAccount = accountNumberFor("npc-kemi");
  assert.equal(boundNpc?.account_number, kemiAccount, "Kemi's account number is exposed");
  const kemiBalance = () =>
    Number((db.prepare("SELECT balance FROM kemi_accounts WHERE player_id = ?").get(playerId) as { balance: number } | undefined)?.balance ?? 0);

  // 1. An agreed action from conversation becomes a pending button with real local prices.
  nextAi = {
    dialogue: "Yes. Drinks are on you, then.",
    intent: "propose_action",
    suggested_action: {
      type: "buy_drinks",
      label: "Buy drinks for both of you",
      actor: "both",
      location_id: "old-town-market",
      item: "drinks",
      quantity: 1,
      duration_minutes: 30,
    },
  };
  await sendMessage(playerId, "npc-kemi", "Let us get a drink. My treat.");
  let state = await getState(playerId);
  const drinkAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi");
  assert.ok(drinkAction, "the agreement creates a clickable action");
  assert.equal(drinkAction?.label, "Buy drinks for both of you");
  const drinkParams = drinkAction!.params;
  const unit = Number(drinkParams.unit_price);
  assert.ok(unit > 0, "the server priced the drinks at the local rate");
  assert.equal(Number(drinkParams.total_cost), unit * 2, "two people mean two drinks");
  assert.ok(lastSystemPrompt.includes("Action button (suggested_action)"), "the prompt explains executable actions");
  assert.ok(lastSystemPrompt.includes("Relationship calibration (relationship_delta)"), "the prompt asks for calibrated bars");

  // 2. A witness is placed at the same place, to check witness memory.
  const witness = state.relationships.find((r) => !r.extra && r.npc_id !== "npc-kemi" && r.npc_id !== "npc-adaeze" && r.npc_id !== "npc-tola");
  assert.ok(witness, "a normal witness contact exists");
  db.prepare(
    "INSERT INTO npc_overrides (player_id, npc_id, location_id, activity, until, created_at) VALUES (?, ?, 'old-town-market', 'walking', ?, ?) ON CONFLICT(player_id, npc_id) DO UPDATE SET location_id = excluded.location_id, until = excluded.until",
  ).run(playerId, witness!.npc_id, "2026-01-06T00:00:00.000Z", "2026-01-05T17:00:00.000Z");

  // 3. Clicking executes at once: exact money, both people move, receipt and memory.
  const beforeDrinks = balance();
  const kemiBeforeAction = (await getState(playerId)).relationships.find((r) => r.npc_id === "npc-kemi");
  assert.ok(kemiBeforeAction, "Kemi is present before the action");
  const drinkCost = Number(drinkParams.total_cost);
  const done = await executeNpcAction(playerId, drinkAction!.id);
  assert.equal(done.ok, true, "the action executes");
  assert.equal(done.status, "done");
  assert.equal(done.cost, drinkCost, "the result reports the exact cost");
  assert.equal(balance(), beforeDrinks - drinkCost, "the exact price for two drinks is charged");
  assert.match(String(done.receipt), /^Paid ₦[\d,]+ for two drinks with Kemi/, "the receipt reads like a log entry");
  assert.match(String(done.receipt), /(AM|PM)$/, "the receipt carries the time");
  state = await getState(playerId);
  assert.ok((state.actionReceipts ?? []).some((r) => r.receipt === done.receipt), "the receipt is visible in state");
  assert.equal(state.npcActions?.some((a) => a.id === drinkAction!.id), false, "the used button is gone");
  const kemiAfter = state.relationships.find((r) => r.npc_id === "npc-kemi");
  assert.equal(kemiAfter?.current_location, "old-town-market", "Kemi is placed where the action happened");
  assert.equal(state.character.location_id, "old-town-market", "the player stays at the action place");
  const witnessMemory = db
    .prepare("SELECT summary FROM memories WHERE player_id = ? AND npc_id = ? AND memory_type = 'witness'")
    .all(playerId, witness!.npc_id) as { summary: string }[];
  assert.ok(witnessMemory.some((m) => /two drinks with Kemi/.test(m.summary)), "a present NPC remembers the action");
  const agreement = db.prepare("SELECT status FROM agreements WHERE action_id = ?").get(drinkAction!.id) as { status: string };
  assert.equal(agreement.status, "fulfilled", "the agreement ledger marks the promise kept");

  // 4. Duplicate click protection: the same click again never charges twice.
  const afterDrinks = balance();
  const again = await executeNpcAction(playerId, drinkAction!.id);
  assert.equal(again.ok, true);
  assert.equal(again.status, "duplicate");
  assert.equal(again.receipt, done.receipt, "the duplicate returns the same receipt");
  assert.equal(balance(), afterDrinks, "a second click does not charge again");

  // 5. Relationship bars come from the model's calibrated delta, not fixed keywords.
  const trustBefore = Number((db.prepare("SELECT trust FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(playerId) as { trust: number }).trust);
  const respectBefore = Number((db.prepare("SELECT respect FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(playerId) as { respect: number }).respect);
  nextAi = {
    dialogue: "You kept your word. That means something to me.",
    intent: "inform",
    relationship_delta: { trust: 4, respect: 2, loyalty: 1, affection: 3, fear: 0, rivalry: 0 },
  };
  await sendMessage(playerId, "npc-kemi", "I always keep my word to you.");
  const relRow = db.prepare("SELECT trust, respect, affection, loyalty FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(playerId) as {
    trust: number;
    respect: number;
    affection: number;
    loyalty: number;
  };
  assert.equal(relRow.trust, Math.min(100, trustBefore + 4), "trust moves by the calibrated amount");
  assert.equal(relRow.respect, Math.min(100, respectBefore + 2), "respect moves by the calibrated amount");
  assert.ok(relRow.affection >= 3, "affection can move too");
  nextAi = { relationship_delta: { trust: 50, respect: -50, loyalty: 0, affection: 0, fear: 0, rivalry: 0 } };
  const trustBeforeClamp = relRow.trust;
  await sendMessage(playerId, "npc-kemi", "Anyway, how was your day?");
  const clamped = db.prepare("SELECT trust, respect FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(playerId) as {
    trust: number;
    respect: number;
  };
  assert.ok(clamped.trust <= Math.min(100, trustBeforeClamp + 10), "a wild positive delta is capped at +10");
  assert.ok(clamped.respect >= 0, "bars stay inside 0-100");

  // 6. A money agreement and a transfer: the NPC notices at once and knows the purpose and coverage.
  nextAi = {
    dialogue: "Send me the ₦5,000 you promised and we are even.",
    intent: "request",
    suggested_action: { type: "send_money", label: "Send Kemi ₦5,000", actor: "player", amount: 5000 },
  };
  await sendMessage(playerId, "npc-kemi", "I will send you the money now.");
  state = await getState(playerId);
  const payAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label.includes("₦5,000"));
  assert.ok(payAction, "a money agreement becomes an action with its amount");
  assert.equal(Number(payAction?.params.total_cost), 5000, "the money action carries the agreed amount");
  db.prepare("UPDATE characters SET location_id = 'ogene-villa' WHERE player_id = ?").run(playerId);
  const kemiCashBefore = kemiBalance();
  const beforeTransfer = balance();
  nextAi = { dialogue: "Got it.", intent: "inform" };
  const sent = transferToPerson(playerId, kemiAccount, 5000);
  assert.equal(balance(), beforeTransfer - 5000, "the transfer leaves the player's wallet");
  assert.equal(kemiBalance(), kemiCashBefore + 5000, "Kemi's own balance rises");
  assert.match(sent.message, /settles|settles the ₦5,000/i, "the player sees that Kemi noticed the agreed amount");
  state = sent.state;
  const ack = state.messages.filter((m) => m.npc_id === "npc-kemi" && m.sender === "npc").slice(-1)[0];
  assert.match(ack.body, /₦5,000/, "Kemi replies at once with the exact amount");
  assert.match(ack.body, /settles/i, "Kemi says the money covers what was agreed");
  const transferRow = db.prepare("SELECT coverage, acknowledged, purpose, agreed_amount FROM npc_transfers WHERE player_id = ? ORDER BY created_at DESC LIMIT 1").get(playerId) as {
    coverage: string;
    acknowledged: number;
    purpose: string;
    agreed_amount: number;
  };
  assert.equal(transferRow.coverage, "full", "the ledger records full coverage");
  assert.equal(transferRow.acknowledged, 1, "the transfer is marked noticed");
  assert.equal(Number(transferRow.agreed_amount), 5000);
  assert.match(String(transferRow.purpose), /Send Kemi ₦5,000/, "the purpose comes from the agreement");
  const payStatus = db.prepare("SELECT status FROM agreements WHERE id = ?").get(payAction!.id ? (db.prepare("SELECT agreement_id FROM npc_actions WHERE id = ?").get(payAction!.id) as { agreement_id: string }).agreement_id : "") as { status: string };
  assert.equal(payStatus.status, "fulfilled", "the paid agreement is fulfilled");
  const moneyMemory = db
    .prepare("SELECT summary FROM memories WHERE player_id = ? AND npc_id = 'npc-kemi' AND memory_type = 'money' ORDER BY created_at DESC LIMIT 1")
    .get(playerId) as { summary: string };
  assert.match(moneyMemory.summary, /₦5,000/, "the transfer is recorded in Kemi's memory");
  assert.equal(
    ((await getState(playerId)).npcActions ?? []).some((a) => a.id === payAction!.id),
    false,
    "paying by transfer removes the matching action button",
  );
  assert.throws(() => executeNpcAction(playerId, payAction!.id), /no longer available/, "the paid button cannot charge again");
  nextAi = { dialogue: "Thanks for the money." };
  await sendMessage(playerId, "npc-kemi", "I transferred the money to you.");
  assert.ok(lastSystemPrompt.includes("Money the player sent you"), "Kemi's next AI prompt includes the transfer");
  assert.ok(lastSystemPrompt.includes("Agreement ledger"), "Kemi's next AI prompt includes the agreement ledger");

  // 7. A partial transfer: exact shortfall, still pending.
  nextAi = {
    dialogue: "The debt is ₦10,000 in all.",
    intent: "request",
    suggested_action: { type: "repay_debt", label: "Pay Kemi ₦10,000", actor: "player", amount: 10000 },
  };
  await sendMessage(playerId, "npc-kemi", "I owe you ten thousand.");
  state = await getState(playerId);
  const debtAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label.includes("10,000"));
  assert.ok(debtAction);
  const partial = transferToPerson(playerId, kemiAccount, 4000);
  assert.match(partial.message, /₦6,000 short/i, "the NPC states the exact remaining amount");
  const partialRow = db.prepare("SELECT coverage, purpose FROM npc_transfers WHERE player_id = ? ORDER BY created_at DESC LIMIT 1").get(playerId) as {
    coverage: string;
    purpose: string;
  };
  assert.equal(partialRow.coverage, "partial", "a short transfer is recorded as partial");
  const debtAgreementId = (db.prepare("SELECT agreement_id FROM npc_actions WHERE id = ?").get(debtAction!.id) as { agreement_id: string }).agreement_id;
  const debtRow = db.prepare("SELECT status, detail FROM agreements WHERE id = ?").get(debtAgreementId) as { status: string; detail: string };
  assert.equal(debtRow.status, "pending", "a partial payment keeps the agreement pending");
  assert.match(debtRow.detail, /still owed/, "the ledger shows the outstanding part");

  // 8. Insufficient funds: exact shortfall, an in-context NPC reply, no charge, retry button.
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status = 'proposed'").run(playerId);
  nextAi = {
    dialogue: "One more round?",
    intent: "propose_action",
    suggested_action: { type: "buy_drinks", label: "Buy drinks for both of you", actor: "both", location_id: "old-town-market", item: "drinks", quantity: 1 },
  };
  db.prepare("UPDATE characters SET location_id = 'old-town-market' WHERE player_id = ?").run(playerId);
  await sendMessage(playerId, "npc-kemi", "Another round, my treat.");
  state = await getState(playerId);
  const secondDrinks = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi");
  assert.ok(secondDrinks, "a new drinks button appears");
  const secondCost = Number(secondDrinks!.params.total_cost);
  const current = balance();
  postTransaction({
    playerId,
    accountId: personal.id,
    amount: -(current - 100),
    type: "test_debit",
    description: "Test debit",
    reference: `debit-${Math.random().toString(36).slice(2)}`,
    timestamp: "2026-01-05T17:00:00.000Z",
  });
  assert.equal(balance(), 100, "the player is left with ₦100");
  const short = await executeNpcAction(playerId, secondDrinks!.id);
  assert.equal(short.ok, false, "the action does not run without money");
  assert.equal(short.status, "insufficient");
  assert.equal(short.shortfall, secondCost - 100, "the exact shortfall is reported");
  assert.equal(short.balance, 100, "no money is taken");
  assert.equal(balance(), 100);
  assert.match(short.message, /short/i);
  state = await getState(playerId);
  const reaction = state.messages.filter((m) => m.npc_id === "npc-kemi" && m.sender === "npc").slice(-1)[0];
  assert.match(reaction.body, /short/i, "Kemi reacts to the shortfall");
  assert.match(reaction.body, new RegExp(`₦${(secondCost - 100).toLocaleString("en-NG")}`), "the NPC line gives the exact shortfall");
  const retry = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi");
  assert.ok(retry && retry.id !== secondDrinks!.id, "a fresh retry button waits for the money");
  assert.throws(() => executeNpcAction(playerId, secondDrinks!.id), /no longer available/, "the paid-off button cannot be used again");
  postTransaction({
    playerId,
    accountId: personal.id,
    amount: secondCost,
    type: "test_credit",
    description: "Top up",
    reference: `top-${Math.random().toString(36).slice(2)}`,
    timestamp: "2026-01-05T17:00:00.000Z",
  });
  const retried = await executeNpcAction(playerId, retry!.id);
  assert.equal(retried.ok, true, "the retry works once the money is there");
  assert.equal(balance(), 100, "the exact price is charged once");

  // 9. NPC refusal by trust: no charge, a refusal line, the agreement is marked broken.
  db.prepare("UPDATE relationships SET trust = 40 WHERE player_id = ? AND npc_id = 'npc-kemi'").run(playerId);
  nextAi = {
    dialogue: "Lend me your car.",
    intent: "request",
    suggested_action: { type: "lend_car", label: "Lend Kemi your car", actor: "player", requires_trust: 90, condition: "Only when I trust you completely." },
  };
  await sendMessage(playerId, "npc-kemi", "Give me the car.");
  state = await getState(playerId);
  const risky = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label.includes("Lend"));
  assert.ok(risky, "the action button shows a trust condition");
  const beforeRefuse = balance();
  const refused = await executeNpcAction(playerId, risky!.id);
  assert.equal(refused.ok, false);
  assert.equal(refused.status, "refused");
  assert.equal(balance(), beforeRefuse, "a refusal never moves money");
  state = await getState(playerId);
  const refusalLine = state.messages.filter((m) => m.npc_id === "npc-kemi" && m.sender === "npc").slice(-1)[0];
  assert.match(refusalLine.body, /trust you completely/i, "the NPC gives the condition in context");
  assert.equal(/holds back/i.test(refusalLine.body), false, "the NPC comment carries only the spoken line");
  assert.ok(
    (state.actionReceipts ?? []).some((r) => r.receipt === refused.receipt && /^Kemi refused: Lend Kemi your car/.test(r.receipt)),
    "the refusal is logged as a receipt line before the comment",
  );

  // 10. Agreements expire when their due time passes.
  db.prepare(
    "INSERT INTO agreements (id, player_id, npc_id, action_id, title, kind, amount, status, due_at, detail, created_at, updated_at) VALUES ('ag-expire-test', ?, 'npc-kemi', NULL, 'Old promise', 'promise', NULL, 'pending', ?, '', ?, ?)",
  ).run(playerId, "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z");
  await getState(playerId);
  const expired = db.prepare("SELECT status FROM agreements WHERE id = 'ag-expire-test'").get() as { status: string };
  assert.equal(expired.status, "expired", "old pending agreements expire");

  // 11. The old suggested-lines framework is gone and action labels are free-form.
  assert.equal("suggestReplies" in domain, false, "the server suggestions API is removed");
  assert.equal("suggestion" in ai.aiModelInfo(), false, "the suggestion model is removed");
  nextAi = {
    dialogue: "Something unusual, then.",
    intent: "propose_action",
    suggested_action: { type: "unusual_personal_ritual", label: "Walk the old market at dawn with Kemi", actor: "both", location_id: "old-town-market", duration_minutes: 20 },
  };
  await sendMessage(playerId, "npc-kemi", "Let us do something strange.");
  state = await getState(playerId);
  assert.ok(
    (state.npcActions ?? []).some((a) => a.kind === "unusual_personal_ritual"),
    "unusual agreement topics are not filtered by a whitelist",
  );

  // 12. A travel action reuses the normal move: fare, opening hours, travel time, place.
  credit(1_000_000);
  db.prepare("UPDATE characters SET location_id = 'ogene-villa' WHERE player_id = ?").run(playerId);
  nextAi = {
    dialogue: "Go ahead. I will meet you there.",
    intent: "propose_action",
    suggested_action: { type: "go_to_market", label: "Go to the market", actor: "player", location_id: "old-town-market", duration_minutes: 15 },
  };
  await sendMessage(playerId, "npc-kemi", "I am heading to the market now.");
  state = await getState(playerId);
  const moveAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label === "Go to the market");
  assert.ok(moveAction, "a travel agreement becomes an action button");
  const beforeMove = balance();
  const transportCount = () =>
    Number((db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE player_id = ? AND type = 'transport'").get(playerId) as { n: number }).n);
  const transportBefore = transportCount();
  const moved = await executeNpcAction(playerId, moveAction!.id);
  assert.equal(moved.ok, true, "the travel action runs");
  assert.equal(moved.moved, true);
  assert.match(String(moved.receipt), /^Moved to Old Town Market/);
  assert.equal((await getState(playerId)).character.location_id, "old-town-market", "the player arrives");
  assert.equal(transportCount(), transportBefore + 1, "the normal transport fare is charged once");
  assert.equal(balance(), beforeMove - Number(moved.cost), "fare only, no invented cost");

  // 13. Paying through an action button credits Kemi and tells her at once.
  nextAi = {
    dialogue: "Thank you. I will buy what I need.",
    intent: "propose_action",
    suggested_action: { type: "give_gift", label: "Send Kemi ₦2,000", actor: "player", amount: 2000 },
  };
  await sendMessage(playerId, "npc-kemi", "Here, take this for your mother.");
  state = await getState(playerId);
  const giftAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label.includes("2,000"));
  assert.ok(giftAction, "a gift agreement becomes an action button");
  const beforeGift = balance();
  const kemiBeforeGift = kemiBalance();
  const gifted = await executeNpcAction(playerId, giftAction!.id);
  assert.equal(gifted.ok, true);
  assert.equal(balance(), beforeGift - 2000, "the agreed gift is charged once");
  assert.equal(kemiBalance(), kemiBeforeGift + 2000, "Kemi's own balance rises");
  assert.match(String(gifted.receipt), /^Gave ₦2,000 to Kemi/);
  state = await getState(playerId);
  const giftAck = state.messages.filter((m) => m.npc_id === "npc-kemi" && m.sender === "npc").slice(-1)[0];
  assert.match(giftAck.body, /I got the ₦2,000/, "Kemi acknowledges the gift at once");
  const giftMemory = db
    .prepare("SELECT summary FROM memories WHERE player_id = ? AND npc_id = 'npc-kemi' AND memory_type = 'money' ORDER BY created_at DESC, rowid DESC LIMIT 1")
    .get(playerId) as { summary: string };
  assert.match(giftMemory.summary, /Purpose: Send Kemi ₦2,000/, "the gift is recorded in Kemi's memory");

  // 14. A button dies with its agreement when the due time passes.
  nextAi = {
    dialogue: "Meet me at the market at noon.",
    intent: "propose_action",
    suggested_action: { type: "meet_at_market", label: "Meet Kemi at the market", actor: "both", location_id: "old-town-market", duration_minutes: 10 },
  };
  await sendMessage(playerId, "npc-kemi", "See you at noon.");
  state = await getState(playerId);
  const meetAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label.includes("Meet Kemi"));
  assert.ok(meetAction, "the meeting button is offered");
  const meetRow = db.prepare("SELECT agreement_id FROM npc_actions WHERE id = ?").get(meetAction!.id) as { agreement_id: string };
  db.prepare("UPDATE agreements SET due_at = ? WHERE id = ?").run("2026-01-05T00:00:00.000Z", meetRow.agreement_id);
  state = await getState(playerId);
  assert.equal((state.npcActions ?? []).some((a) => a.id === meetAction!.id), false, "an overdue agreement removes its button");
  assert.throws(() => executeNpcAction(playerId, meetAction!.id), /no longer available/, "an overdue button cannot run");

  // 15. Follow-up actions come from context: after a meal and a short talk, "Continue eating together"
  // reappears from the AI context, and the continuation does not charge for the meal again.
  db.prepare("UPDATE characters SET location_id = 'old-town-market' WHERE player_id = ?").run(playerId);
  nextAi = {
    dialogue: "Let us eat, then.",
    intent: "propose_action",
    suggested_action: { type: "eat_together", label: "Eat together", actor: "both", location_id: "old-town-market", item: "meals", quantity: 1, duration_minutes: 30 },
  };
  await sendMessage(playerId, "npc-kemi", "I am hungry. Let us eat together.");
  state = await getState(playerId);
  const eatAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label === "Eat together");
  assert.ok(eatAction, "the meal action is offered");
  const beforeEat = balance();
  const ate = await executeNpcAction(playerId, eatAction!.id);
  assert.equal(ate.ok, true, "the meal action runs");
  assert.ok(balance() < beforeEat, "the meal is charged once");
  nextAi = {
    dialogue: "Yes. Where were we? Let us keep going.",
    intent: "propose_action",
    suggested_action: { type: "eat_together", label: "Continue eating together", actor: "both", location_id: "old-town-market", duration_minutes: 20 },
  };
  await sendMessage(playerId, "npc-kemi", "Sorry for the interruption. Tell me about your day.");
  assert.ok(lastSystemPrompt.includes("Actions already done with the player here"), "the prompt lists earlier actions");
  assert.match(lastSystemPrompt, /Eat together with you/, "the earlier meal is in the prompt context");
  assert.ok(
    lastSystemPrompt.includes("'Continue eating together' after 'Eat together'"),
    "the prompt allows context-based follow-up actions",
  );
  state = await getState(playerId);
  const contAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label === "Continue eating together");
  assert.ok(contAction, "the follow-up button appears from context");
  assert.equal(Number(contAction?.params.total_cost), 0, "a continuation does not charge for the meal again");
  const beforeContinue = balance();
  const continued = await executeNpcAction(playerId, contAction!.id);
  assert.equal(continued.ok, true, "the follow-up action runs");
  assert.equal(balance(), beforeContinue, "the continuation costs nothing");

  // 16. Relationship bars set the tone and cooperation. An all-time low is hostile.
  const hostilePrompt = ai.relationshipPrompt({ trust: 5, respect: 5, loyalty: 0, affection: 10, fear: 20, rivalry: 80 });
  assert.match(hostilePrompt, /all-time low/i, "the prompt flags an all-time-low relationship");
  assert.match(hostilePrompt, /Refuse to cooperate/i, "an all-time-low NPC refuses to cooperate");
  assert.match(hostilePrompt, /Diss the player/i, "an all-time-low NPC shows contempt");
  const highPrompt = ai.relationshipPrompt({ trust: 80, respect: 70, loyalty: 60, affection: 70, fear: 0, rivalry: 0 });
  assert.match(highPrompt, /willing to cooperate/i, "high bars make the NPC cooperative");
  db.prepare("UPDATE relationships SET trust = 5, respect = 5, loyalty = 0 WHERE player_id = ? AND npc_id = 'npc-kemi'").run(playerId);
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status = 'proposed'").run(playerId);
  nextAi = {
    dialogue: "Not with you. Leave me alone.",
    intent: "refuse",
    suggested_action: { type: "share_lunch", label: "Share lunch with Kemi", actor: "both", location_id: "old-town-market", item: "meals" },
  };
  db.prepare("UPDATE characters SET location_id = 'old-town-market' WHERE player_id = ?").run(playerId);
  await sendMessage(playerId, "npc-kemi", "Let us have lunch together.");
  assert.ok(lastSystemPrompt.includes("all-time low"), "the live prompt carries the hostile tone");
  state = await getState(playerId);
  assert.equal((state.npcActions ?? []).some((a) => a.label === "Share lunch with Kemi"), false, "no joint action is offered at rock bottom");

  // 17. Each thread keeps only its newest 50 messages.
  const insertMsg = db.prepare(
    "INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, channel, deliver_at) VALUES (?, ?, 'npc-kemi', 'npc', ?, ?, 'phone', ?)",
  );
  for (let i = 0; i < 55; i++) {
    const stamp = new Date(Date.parse("2025-12-01T00:00:00.000Z") + i * 1000).toISOString();
    insertMsg.run(`old-thread-${i}`, playerId, `Old line ${i}`, stamp, stamp);
  }
  state = await getState(playerId);
  const kemiPhoneCount = Number(
    (db.prepare("SELECT COUNT(*) AS n FROM messages WHERE player_id = ? AND npc_id = 'npc-kemi' AND channel = 'phone'").get(playerId) as { n: number }).n,
  );
  assert.equal(kemiPhoneCount, 50, "the thread is cut to its newest 50 messages");
  const kemiPhone = (state.messages ?? []).filter((m) => m.npc_id === "npc-kemi" && (m.channel ?? "phone") === "phone");
  assert.ok(kemiPhone.length <= 50, "the state shows at most 50 messages per thread");
  assert.equal(kemiPhone.some((m) => m.id === "old-thread-0"), false, "the oldest message is deleted");

  // 18. Older messages move to the archive, and Clear chat clears the live thread.
  const archived = domain.threadArchive(playerId, "npc-kemi", "phone");
  assert.ok(archived.some((m: any) => m.id === "old-thread-0"), "trimmed messages are kept in the archive");
  const cleared = domain.clearChat(playerId, "npc-kemi", "phone");
  assert.ok(cleared.cleared > 0, "clear chat removes the live messages");
  assert.equal(
    Number((db.prepare("SELECT COUNT(*) AS n FROM messages WHERE player_id = ? AND npc_id = 'npc-kemi' AND channel = 'phone'").get(playerId) as { n: number }).n),
    0,
    "the cleared thread is empty",
  );
  const afterClear = domain.threadArchive(playerId, "npc-kemi", "phone");
  assert.ok(afterClear.some((m: any) => m.id === "old-thread-0"), "cleared messages stay in the archive");

  // 19. An all-time-low NPC offers one repair route: a face-to-face apology.
  db.prepare("UPDATE relationships SET trust = 5, respect = 5, loyalty = 0 WHERE player_id = ? AND npc_id = 'npc-kemi'").run(playerId);
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status = 'proposed'").run(playerId);
  state = await getState(playerId);
  const kemiNow = state.relationships.find((r: any) => r.npc_id === "npc-kemi");
  db.prepare("UPDATE characters SET location_id = ? WHERE player_id = ?").run(kemiNow.current_location, playerId);
  nextAi = { dialogue: "I have nothing to say to you.", intent: "refuse", suggested_action: null };
  await sendMessage(playerId, "npc-kemi", "I am sorry. I want to make this right.", "face_to_face");
  state = await getState(playerId);
  const repair = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.kind === "repair_apology");
  assert.ok(repair, "the hostile NPC offers an apology route");
  const repaired = await executeNpcAction(playerId, repair!.id);
  assert.equal(repaired.ok, true, "the apology route runs");
  assert.match(String(repaired.receipt), /^Apologised to Kemi/, "the apology leaves a receipt");
  const relAfterRepair = db.prepare("SELECT trust, respect, loyalty FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(playerId) as { trust: number; respect: number; loyalty: number };
  assert.ok(relAfterRepair.trust > 10 && relAfterRepair.respect > 10 && relAfterRepair.loyalty > 10, "the apology lifts the relationship off rock bottom");

  // 20. On maternity leave Kemi stays home at any hour, not at school.
  const { kemiRoutine } = await import("../server/family.ts");
  db.prepare("DELETE FROM family_pregnancies WHERE player_id = ?").run(playerId);
  db.prepare(
    "INSERT INTO family_pregnancies (id, player_id, mother_id, father_id, household_id, stage, number, created_at) VALUES ('check-preg', ?, 'npc-kemi', 'npc-father', NULL, 'first', 1, ?)",
  ).run(playerId, "2026-01-05T17:00:00.000Z");
  const early = kemiRoutine("2026-01-05T06:30:00.000Z", "ogene-villa", playerId);
  const late = kemiRoutine("2026-01-05T21:30:00.000Z", "ogene-villa", playerId);
  assert.equal(early?.activity, "resting at home on maternity leave", "Kemi rests at home on leave in the early morning");
  assert.equal(early?.location, "ogene-villa", "Kemi does not leave for school on maternity leave");
  assert.equal(late?.activity, "resting at home on maternity leave", "Kemi stays on maternity leave at night too");

  console.log("NPC check passed: transfer awareness, calibrated bars, executable actions, receipts, refusals, witnesses, hostile lows, thread limit, archive, clear, repair route, Kemi leave and the agreement ledger all work.");
}

if (mode === "child") {
  await checkNpc();
} else {
  const dir = mkdtempSync(join(tmpdir(), "cu-npc-check-"));
  try {
    const result = spawnSync(process.execPath, ["--import", "tsx", SELF, "child"], {
      env: { ...process.env, DB_PATH: join(dir, "npc.db") },
      encoding: "utf8",
    });
    if (result.status !== 0) {
      throw new Error(`NPC check failed:\n${result.stdout}\n${result.stderr}`);
    }
    console.log(result.stdout.trim());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
