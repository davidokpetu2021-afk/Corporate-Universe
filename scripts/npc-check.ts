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
  process.env.AI_MAX_MESSAGES_PER_HOUR = "1000";
  delete process.env.AI_FALLBACK_API_KEY;
  delete process.env.AI_FALLBACK_MODEL;

  let nextAi: Record<string, unknown> = {};
  let failAi = false;
  let lastSystemPrompt = "";
  let aiCalls = 0;
  let finishPrompts: string[] = [];
  let lastAiPayload: Record<string, unknown> = {};
  const promptLog: string[] = [];
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { messages?: { role?: string; content?: string }[] };
    lastSystemPrompt = body.messages?.find((m) => m.role === "system")?.content ?? "";
    promptLog.push(lastSystemPrompt);
    if (/An action with the player just finished|Several actions with the player just ended together/.test(lastSystemPrompt)) {
      finishPrompts.push(lastSystemPrompt);
    }
    const userContent = body.messages?.find((m) => m.role === "user")?.content ?? "{}";
    try {
      lastAiPayload = JSON.parse(userContent) as Record<string, unknown>;
    } catch {
      lastAiPayload = {};
    }
    aiCalls += 1;
    if (failAi) {
      return { ok: false, status: 503, json: async () => ({}) } as Response;
    }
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
  const business = await import("../server/business.ts");
  const ai = await import("../server/ai.ts");
  const romance = await import("../server/romance.ts");
  const adoption = await import("../server/adoption.ts");
  const {
    createCharacter,
    getState,
    sendMessage,
    transferToPerson,
    executeNpcAction,
    completeNpcAction,
    postTransaction,
    accountNumberFor,
  } = domain;

  const playerId = createCharacter("npc-check-key-1234", {
    playerName: "Npc Check",
    password: "secret123",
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
  // New saves start single: Kemi, Yetunde and Bisi are close friends only.
  let fresh = await getState(playerId);
  assert.equal(fresh.character.marital_status, "Single", "a new player starts single");
  assert.equal(fresh.relationships.find((r) => r.npc_id === "npc-kemi")?.kind, "friend", "Kemi starts as a friend, not a wife");
  assert.equal(fresh.relationships.find((r) => r.npc_id === "npc-bisi")?.kind, "friend", "Bisi starts as a friend");
  assert.equal(fresh.relationships.find((r) => r.npc_id === "npc-friend-yetunde")?.kind, "friend", "Yetunde starts as a friend");
  assert.equal(fresh.family?.married, false, "the family page starts with no spouse");
  assert.equal(fresh.romance?.gateOpen, false, "proposals are closed for the first three game months");
  assert.equal(
    fresh.romance?.candidates.find((c: any) => c.npc_id === "npc-kemi")?.stage,
    "friend",
    "Kemi's courtship starts at friend",
  );
  assert.equal(
    Number((db.prepare("SELECT COUNT(*) AS n FROM kemi_accounts WHERE player_id = ?").get(playerId) as { n: number }).n),
    0,
    "a single player has no spouse account yet",
  );
  assert.notEqual(
    db.prepare("SELECT household_id FROM npcs WHERE id = 'npc-kemi'").get()?.household_id,
    db.prepare("SELECT household_id FROM characters WHERE player_id = ?").get(playerId)?.household_id,
    "Kemi does not move into the player's home at the start",
  );

  // Old save path: a Kemi spouse tie stays a marriage and keeps her account.
  db.prepare("DELETE FROM courtships WHERE player_id = ? AND npc_id = 'npc-kemi'").run(playerId);
  db.prepare("UPDATE relationships SET kind = 'spouse', phone_shared = 1, stage = 'close' WHERE player_id = ? AND npc_id = 'npc-kemi'").run(playerId);
  db.prepare("UPDATE characters SET marital_status = 'Married', married_at = '2026-01-05T08:00:00.000Z' WHERE player_id = ?").run(playerId);
  db.prepare(
    "INSERT OR IGNORE INTO kemi_accounts (player_id, balance, monthly_income, last_paid_period, created_at) VALUES (?, 250000, 180000, '2026-01', '2026-01-05T08:00:00.000Z')",
  ).run(playerId);
  fresh = await getState(playerId);
  assert.equal(fresh.romance?.spouse?.name, "Kemi Okonkwo", "an old save keeps Kemi as the wife");
  assert.equal(fresh.family?.spouse?.name, "Kemi Okonkwo", "the family page reads the old Kemi marriage");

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
  assert.ok(lastSystemPrompt.includes("must match the exact act"), "the prompt requires the button to match the agreement");

  // 1b. A suggested action must match what was agreed: a wound talk must not offer a meal.
  nextAi = {
    dialogue: "Hold still. Let me put ointment on that wound and bandage it.",
    intent: "propose_action",
    suggested_action: { type: "eat_together", label: "Eat together", actor: "both", location_id: "old-town-market", item: "meals", quantity: 1 },
  };
  await sendMessage(playerId, "npc-kemi", "My arm hurts. Can you treat the wound?");
  state = await getState(playerId);
  assert.equal(
    (state.npcActions ?? []).some((a) => a.label === "Eat together"),
    false,
    "an action off the agreed subject is not offered",
  );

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
  const startedDrink = await executeNpcAction(playerId, drinkAction!.id);
  assert.equal(startedDrink.status, "in_progress", "a timed action starts in progress");
  const done = await completeNpcAction(playerId, drinkAction!.id);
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
  await assert.rejects(() => executeNpcAction(playerId, payAction!.id), /no longer available/, "the paid button cannot charge again");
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
  await assert.rejects(() => executeNpcAction(playerId, secondDrinks!.id), /no longer available/, "the paid-off button cannot be used again");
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
  assert.ok(lastSystemPrompt.includes("Heading to a location through an action"), "the prompt says a move is instant like the travel button");
  assert.ok(lastSystemPrompt.includes("walk together"), "the prompt notes the walk-together exception");
  const timeBeforeMove = String((await getState(playerId)).save.now);
  const startedMove = await executeNpcAction(playerId, moveAction!.id);
  assert.equal(startedMove.status, "done", "a player move is instant, like tapping the travel button");
  const moved = startedMove;
  assert.equal(moved.ok, true, "the travel action runs");
  assert.equal(moved.moved, true, "the move happens at once");
  assert.match(String(moved.receipt), /^Moved to Old Town Market/);
  assert.equal((await getState(playerId)).character.location_id, "old-town-market", "the player arrives");
  assert.ok(
    Date.parse(String((await getState(playerId)).save.now)) > Date.parse(timeBeforeMove) + 20 * 60_000,
    "the move skips travel time like the travel button",
  );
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
  await assert.rejects(() => executeNpcAction(playerId, meetAction!.id), /no longer available/, "an overdue button cannot run");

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
  const startedEat = await executeNpcAction(playerId, eatAction!.id);
  assert.equal(startedEat.status, "in_progress");
  const ate = await completeNpcAction(playerId, eatAction!.id);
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
  const startedCont = await executeNpcAction(playerId, contAction!.id);
  assert.equal(startedCont.status, "in_progress");
  const continued = await completeNpcAction(playerId, contAction!.id);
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

  // 21. Receipts older than 48 game hours are archived, not deleted. A receipt
  // from another game day carries that date in the chat.
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-05T17:00:00.000Z", playerId);
  const receiptRows = db
    .prepare("SELECT id FROM npc_actions WHERE player_id = ? AND status IN ('done','declined') AND receipt IS NOT NULL ORDER BY executed_at DESC LIMIT 2")
    .all(playerId) as { id: string }[];
  assert.ok(receiptRows.length >= 2, "there are receipts to age");
  const agedId = receiptRows[0].id;
  const datedId = receiptRows[1].id;
  const datedOriginal = (db.prepare("SELECT receipt FROM npc_actions WHERE id = ?").get(datedId) as { receipt: string }).receipt;
  db.prepare("UPDATE npc_actions SET executed_at = ?, archived_at = NULL WHERE id = ?").run("2026-01-02T10:00:00.000Z", agedId);
  db.prepare("UPDATE npc_actions SET executed_at = ?, archived_at = NULL WHERE id = ?").run("2026-01-04T10:00:00.000Z", datedId);
  state = await getState(playerId);
  const liveReceipts = state.actionReceipts ?? [];
  assert.equal(liveReceipts.some((r: any) => r.id === agedId), false, "a receipt older than 48 hours leaves the live chat");
  const agedRow = db.prepare("SELECT archived_at FROM npc_actions WHERE id = ?").get(agedId) as { archived_at: string | null };
  assert.ok(agedRow.archived_at, "the old receipt is archived, not deleted");
  const datedLive = liveReceipts.find((r: any) => r.id === datedId);
  assert.ok(datedLive, "a receipt within 48 hours stays in the chat");
  assert.equal((datedLive as any).receipt, `Sun 4 Jan · ${datedOriginal}`, "a receipt from another game day shows its date");
  db.prepare("UPDATE npc_actions SET executed_at = ?, archived_at = NULL WHERE id = ?").run("2026-01-05T17:00:00.000Z", datedId);

  // 22. An NPC stops starting chats after two messages with no player reply, and
  // opens any later chat as a fresh opener, not a mid-conversation line.
  db.prepare("DELETE FROM messages WHERE player_id = ? AND npc_id = 'npc-kemi' AND channel = 'phone'").run(playerId);
  db.prepare("DELETE FROM pending_replies WHERE player_id = ?").run(playerId);
  const insertSpam = db.prepare("INSERT INTO messages (id, player_id, npc_id, sender, body, created_at, channel) VALUES (?, ?, 'npc-kemi', ?, ?, ?, 'phone')");
  insertSpam.run("spam-1", playerId, "npc", "Hey, how are you?", "2026-01-05T13:00:00.000Z");
  insertSpam.run("spam-2", playerId, "npc", "Are you free later?", "2026-01-05T12:00:00.000Z");
  db.prepare("UPDATE relationships SET stage = 'close', last_npc_message_at = ? WHERE player_id = ? AND npc_id = 'npc-kemi'").run("2026-01-01T17:00:00.000Z", playerId);
  const callsBeforeSpam = aiCalls;
  domain.scheduleNpcInitiatedMessages(playerId, "2026-01-05T17:00:00.000Z");
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(aiCalls, callsBeforeSpam, "the NPC does not start a third chat with no reply from the player");

  db.prepare("UPDATE relationships SET last_npc_message_at = ? WHERE player_id = ? AND npc_id = 'npc-kemi'").run("2026-01-03T17:00:00.000Z", playerId);
  insertSpam.run("player-reply", playerId, "player", "Sorry, busy day. What is up?", "2026-01-05T13:00:00.000Z");
  insertSpam.run("npc-reply", playerId, "npc", "No worries. We can talk later.", "2026-01-05T14:00:00.000Z");
  nextAi = { dialogue: "Hi. Do you have a minute to talk about something new?", intent: "ask", suggested_action: null };
  domain.scheduleNpcInitiatedMessages(playerId, "2026-01-05T17:00:00.000Z");
  await new Promise((r) => setTimeout(r, 120));
  assert.ok(aiCalls > callsBeforeSpam, "a player reply lets the NPC start a new chat");
  assert.match(lastSystemPrompt, /brand-new phone chat/i, "the opener prompt starts a fresh chat");
  assert.match(lastSystemPrompt, /middle of a conversation/i, "the opener prompt bans mid-conversation lines");
  assert.deepEqual(lastAiPayload.recent_conversation, [], "an opener chat gets no earlier messages");

  // 23. The claimed_at guard stops a pending reply from being processed twice.
  db.prepare("DELETE FROM pending_action_replies WHERE player_id = ?").run(playerId);
  const claimRow = "claim-guard-row";
  db.prepare(
    "INSERT INTO pending_action_replies (id, player_id, npc_id, action_id, channel, kind, label, receipt, detail, created_at) VALUES (?, ?, 'npc-kemi', NULL, 'phone', 'done', 'Eat together', 'Paid', NULL, ?)",
  ).run(claimRow, playerId, "2026-01-05T17:00:00.000Z");
  db.prepare("UPDATE pending_action_replies SET claimed_at = ? WHERE id = ?").run(new Date().toISOString(), claimRow);
  const claimedResult = await domain.flushPendingActionReplies(playerId);
  assert.equal(claimedResult, 0, "a claimed row is not processed twice");
  const claimedRow = db.prepare("SELECT done_at FROM pending_action_replies WHERE id = ?").get(claimRow) as { done_at: string | null };
  assert.equal(claimedRow.done_at, null, "the claimed row stays pending");
  db.prepare("UPDATE pending_action_replies SET claimed_at = ? WHERE id = ?").run(new Date(Date.now() - 3 * 60_000).toISOString(), claimRow);
  const reclaimedResult = await domain.flushPendingActionReplies(playerId);
  assert.equal(reclaimedResult, 1, "a stale claim is reclaimed and processed");
  const doneRow = db.prepare("SELECT done_at FROM pending_action_replies WHERE id = ?").get(claimRow) as { done_at: string | null };
  assert.ok(doneRow.done_at, "the reclaimed row is marked done");

  // 24. A heavily pregnant non-Kemi partner refuses intimacy (monthly rule extends beyond Kemi).
  const partnerRel = (await getState(playerId)).relationships.find((r: any) => r.npc_id !== "npc-kemi");
  assert.ok(partnerRel, "a non-Kemi NPC exists");
  const partnerId = String(partnerRel.npc_id);
  db.prepare("DELETE FROM courtships WHERE player_id = ? AND npc_id = ?").run(playerId, partnerId);
  db.prepare("UPDATE relationships SET kind = 'partner', stage = 'close', affection = 80 WHERE player_id = ? AND npc_id = ?").run(playerId, partnerId);
  romance.ensureCourtships(playerId);
  db.prepare("DELETE FROM npc_pregnancies WHERE mother_id = ?").run(partnerId);
  db.prepare(
    "INSERT INTO npc_pregnancies (id, mother_id, father_id, household_id, conceived_at, due_at, status) VALUES (?, ?, NULL, 'hh-check', ?, ?, 'expecting')",
  ).run("intim-preg-check", partnerId, "2026-01-05T17:00:00.000Z", "2026-02-20T17:00:00.000Z");
  db.prepare(
    "INSERT INTO npc_actions (id, player_id, npc_id, kind, label, params, status, channel, agreement_id, created_at) VALUES (?, ?, ?, 'intimate', 'Be intimate', '{}', 'proposed', 'phone', NULL, ?)",
  ).run("intim-action-check", playerId, partnerId, "2026-01-05T17:00:00.000Z");
  const intimResult = await executeNpcAction(playerId, "intim-action-check");
  assert.equal(intimResult.status, "refused", "a heavily pregnant non-Kemi partner refuses intimacy");
  assert.match(String(intimResult.receipt), /refused/, "the intimacy action is refused");
  db.prepare("DELETE FROM npc_pregnancies WHERE mother_id = ?").run(partnerId);

  // 25. Fares apply only to travel, visits and delivery orders, never to a walk or a home-cooked meal.
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status = 'proposed'").run(playerId);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-05T17:00:00.000Z", playerId);
  nextAi = {
    dialogue: "Let us walk together.",
    intent: "propose_action",
    suggested_action: { type: "walk_in_park", label: "Walk in the park with Kemi", actor: "both", location_id: "unity-community-park", duration_minutes: 20 },
  };
  await sendMessage(playerId, "npc-kemi", "Let us go for a walk in the park.");
  state = await getState(playerId);
  const walkAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label === "Walk in the park with Kemi");
  assert.ok(walkAction, "the walk button appears");
  assert.equal(Number(walkAction?.params.fare), 0, "a walk pays no fare");
  assert.equal(Number(walkAction?.params.duration_minutes), 20, "a walk together keeps its time");
  const walkRun = await executeNpcAction(playerId, walkAction!.id);
  assert.equal(walkRun.status, "in_progress", "a walk together stays a timed action");
  db.prepare("DELETE FROM npc_actions WHERE id = ?").run(walkAction!.id);
  nextAi = {
    dialogue: "I will cook something nice.",
    intent: "propose_action",
    suggested_action: { type: "home_cooked_meal", label: "Home-cooked meal with Kemi", actor: "both", location_id: "ogene-villa" },
  };
  await sendMessage(playerId, "npc-kemi", "Let us have a home-cooked meal tonight.");
  state = await getState(playerId);
  const homeMealAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label === "Home-cooked meal with Kemi");
  assert.ok(homeMealAction, "the home meal button appears");
  assert.equal(Number(homeMealAction?.params.fare), 0, "a home-cooked meal pays no fare");
  nextAi = {
    dialogue: "I will order food for us.",
    intent: "propose_action",
    suggested_action: { type: "order_food", label: "Order food delivery", actor: "both", location_id: "meridian-galleria", item: "meals" },
  };
  await sendMessage(playerId, "npc-kemi", "Let us order food delivery.");
  assert.ok(lastSystemPrompt.includes("warm couple intimacy"), "a spouse gets the easy intimacy rule");
  assert.ok(lastSystemPrompt.includes("You are the player's wife, Kemi"), "the spouse prompt uses the married woman's own name");
  state = await getState(playerId);
  const deliveryAction = (state.npcActions ?? []).find((a) => a.npc_id === "npc-kemi" && a.label === "Order food delivery");
  assert.ok(deliveryAction, "the delivery button appears");
  assert.ok(Number(deliveryAction?.params.fare) > 0, "a delivery order carries a fee");
  assert.equal(Boolean(deliveryAction?.params.moving), false, "a delivery order does not move the player");

  // 26. Mall and park regulars exist, are out in the afternoon, and can be chatted with.
  state = await getState(playerId);
  const mallNpc = state.relationships.find((r: any) => r.npc_id === "npc-chinelo-galleria");
  assert.ok(mallNpc, "the mall regular is in the player's contacts list");
  assert.equal(mallNpc?.current_location, "meridian-galleria", "the mall regular is out at the mall in the afternoon");
  const parkNpc = state.relationships.find((r: any) => r.npc_id === "npc-ify-park");
  assert.equal(parkNpc?.current_location, "unity-community-park", "the park regular is out at the park in the afternoon");
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status = 'proposed'").run(playerId);
  db.prepare("UPDATE relationships SET phone_shared = 1 WHERE player_id = ? AND npc_id = 'npc-chinelo-galleria'").run(playerId);
  nextAi = { dialogue: "Nice to meet you too.", intent: "inform", suggested_action: null };
  await sendMessage(playerId, "npc-chinelo-galleria", "You look lovely today. Can I buy you a drink?");
  assert.ok(lastSystemPrompt.includes("make romantic advances"), "a non-spouse woman gets the flirting rule");
  assert.ok(lastSystemPrompt.includes("Small shared moments and sweet talk move you most"), "shared moments and sweet talk move other women more than money");
  assert.ok(lastSystemPrompt.includes("delivery order, travel or a visit"), "the prompt states the fare rule");

  // 27. Only some affairs leak to Kemi, and they arrive as a clue she can raise.
  // Put the other woman at dating level so the intimacy gate lets the kiss run.
  db.prepare("DELETE FROM courtships WHERE player_id = ? AND npc_id = 'npc-adaeze'").run(playerId);
  db.prepare("UPDATE relationships SET kind = 'partner', stage = 'close', affection = MAX(affection, 60) WHERE player_id = ? AND npc_id = 'npc-adaeze'").run(playerId);
  romance.ensureCourtships(playerId);
  db.prepare("DELETE FROM memories WHERE player_id = ? AND npc_id = 'npc-kemi' AND memory_type = 'suspicion'").run(playerId);
  const leakAction = (id: string, label: string) => {
    db.prepare("DELETE FROM npc_actions WHERE id = ?").run(id);
    db.prepare(
      "INSERT INTO npc_actions (id, player_id, npc_id, kind, label, params, status, channel, agreement_id, created_at) VALUES (?, ?, 'npc-adaeze', 'intimate', ?, '{\"actor\":\"player\",\"location_id\":\"old-town-market\"}', 'proposed', 'phone', NULL, ?)",
    ).run(id, playerId, label, "2026-01-05T17:00:00.000Z");
    return executeNpcAction(playerId, id);
  };
  const realRandom = Math.random;
  Math.random = () => 0.99;
  try {
    const quiet = await leakAction("affair-quiet-check", "Kiss and cuddle");
    assert.equal(quiet.ok, true, "the quiet affair action runs");
  } finally {
    Math.random = realRandom;
  }
  const noClue = db.prepare("SELECT id FROM memories WHERE player_id = ? AND npc_id = 'npc-kemi' AND memory_type = 'suspicion'").get(playerId);
  assert.equal(noClue, undefined, "not every affair leaks to Kemi");
  Math.random = () => 0.05;
  try {
    const loud = await leakAction("affair-leak-check", "Kiss and cuddle");
    assert.equal(loud.ok, true, "the leaking affair action runs");
  } finally {
    Math.random = realRandom;
  }
  const clueRow = db
    .prepare("SELECT summary FROM memories WHERE player_id = ? AND npc_id = 'npc-kemi' AND memory_type = 'suspicion' ORDER BY created_at DESC LIMIT 1")
    .get(playerId) as { summary: string } | undefined;
  assert.ok(clueRow, "some affairs do leak to Kemi");
  assert.match(String(clueRow?.summary), /Clue you noticed/, "the leak arrives as a clue Kemi can raise");

  // 28. The player has a set of close friends: a womanizer, a footballer mostly
  // on his phone, and two women who give grounded advice.
  state = await getState(playerId);
  const friendIds = ["npc-friend-dapo", "npc-friend-nnamdi", "npc-friend-yetunde", "npc-friend-amara"];
  for (const id of friendIds) {
    const rel = state.relationships.find((r: any) => r.npc_id === id);
    assert.ok(rel, `the friend ${id} is in the player's contacts`);
    assert.equal(rel?.kind, "friend", `the friend ${id} has a friend tie`);
    assert.equal(Number(rel?.phone_shared), 1, `the friend ${id} has the player's number`);
  }
  const womanizer = state.relationships.find((r: any) => r.npc_id === "npc-friend-dapo");
  assert.equal(womanizer?.current_location, "meridian-galleria", "the womanizer friend is out at the mall in the afternoon");
  const footballer = state.relationships.find((r: any) => r.npc_id === "npc-friend-nnamdi");
  assert.equal(footballer?.current_location, "airport-hub", "the footballer friend is away at the airport");
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status = 'proposed'").run(playerId);
  nextAi = { dialogue: "Relax, I will teach you how to talk to her.", intent: "inform", suggested_action: null };
  await sendMessage(playerId, "npc-friend-dapo", "How do I approach women?");
  assert.ok(lastSystemPrompt.includes("close friend"), "a friend gets the close friend prompt");
  assert.ok(lastSystemPrompt.includes("give honest advice"), "a friend gives honest advice");
  assert.ok(lastSystemPrompt.includes("emoji or two"), "NPCs may use emojis in conversation");
  assert.ok(lastSystemPrompt.includes("brief moment in plain adult words"), "PG explicit talk is allowed for brief moments");
  assert.ok(lastSystemPrompt.includes("Never write graphic"), "graphic sexual content stays banned");

  // 29. The affair clue is one-time: it fades after Kemi raises it, or after two game days.
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-05T20:00:00.000Z", playerId);
  nextAi = { dialogue: "I smell perfume on you. Who were you with?", intent: "ask", suggested_action: null };
  await sendMessage(playerId, "npc-kemi", "I just got home.");
  const raisedGone = db
    .prepare("SELECT id FROM memories WHERE player_id = ? AND npc_id = 'npc-kemi' AND memory_type = 'suspicion'")
    .get(playerId);
  assert.equal(raisedGone, undefined, "the clue fades after Kemi raises it");
  Math.random = () => 0.05;
  try {
    const fresh = await leakAction("affair-leak-fresh", "Kiss and cuddle");
    assert.equal(fresh.ok, true, "the fresh affair action runs");
  } finally {
    Math.random = realRandom;
  }
  assert.ok(
    db.prepare("SELECT id FROM memories WHERE player_id = ? AND npc_id = 'npc-kemi' AND memory_type = 'suspicion'").get(playerId),
    "a fresh clue is stored",
  );
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-08T20:00:00.000Z", playerId);
  await getState(playerId);
  const fadedGone = db
    .prepare("SELECT id FROM memories WHERE player_id = ? AND npc_id = 'npc-kemi' AND memory_type = 'suspicion'")
    .get(playerId);
  assert.equal(fadedGone, undefined, "a clue fades after a short time even if Kemi never raises it");

  // 30. While one action is running, only a continuation of that same action may
  // be suggested, inside the time left on the attempt. One reply covers them all.
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status IN ('proposed', 'in_progress')").run(playerId);
  db.prepare("DELETE FROM pending_action_replies WHERE player_id = ?").run(playerId);
  db.prepare("DELETE FROM pending_replies WHERE player_id = ?").run(playerId);
  db.prepare("UPDATE characters SET location_id = 'old-town-market' WHERE player_id = ?").run(playerId);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-08T20:00:00.000Z", playerId);
  nextAi = {
    dialogue: "Let us eat, then.",
    intent: "propose_action",
    suggested_action: { type: "eat_together", label: "Eat together", actor: "both", location_id: "old-town-market", item: "meals", quantity: 1, duration_minutes: 30 },
  };
  await sendMessage(playerId, "npc-kemi", "I am hungry. Let us eat together.");
  state = await getState(playerId);
  const runningEat = (state.npcActions ?? []).find((a: any) => a.npc_id === "npc-kemi" && (a.channel ?? "phone") === "phone" && a.label === "Eat together");
  assert.ok(runningEat, "the timed action button is offered");
  const startedRunning = await executeNpcAction(playerId, runningEat!.id);
  assert.equal(startedRunning.status, "in_progress", "the meal starts running");

  // A different suggestion during the running attempt is dropped.
  nextAi = {
    dialogue: "After this we could walk.",
    intent: "propose_action",
    suggested_action: { type: "go_to_market", label: "Go to the market", actor: "player", location_id: "old-town-market", duration_minutes: 15 },
  };
  await sendMessage(playerId, "npc-kemi", "What next?");
  state = await getState(playerId);
  assert.equal(
    (state.npcActions ?? []).some((a: any) => a.npc_id === "npc-kemi" && (a.channel ?? "phone") === "phone" && a.label === "Go to the market"),
    false,
    "a different suggestion is blocked while an action is running",
  );
  assert.ok(lastSystemPrompt.includes("only button you may offer is one that continues"), "the prompt keeps suggestions to the running action");
  assert.ok(lastSystemPrompt.includes("Offer at most one action button"), "the prompt asks for one suggestion at a time");

  // The same-context continuation shows, and lives only inside the time left.
  nextAi = {
    dialogue: "Let us keep going.",
    intent: "propose_action",
    suggested_action: { type: "eat_together", label: "Continue eating together", actor: "both", location_id: "old-town-market", duration_minutes: 20 },
  };
  await sendMessage(playerId, "npc-kemi", "Shall we keep eating?");
  state = await getState(playerId);
  const contButtons = (state.npcActions ?? []).filter((a: any) => a.npc_id === "npc-kemi" && (a.channel ?? "phone") === "phone" && a.label === "Continue eating together");
  assert.equal(contButtons.length, 1, "the continuation of the running action is offered");
  assert.equal(
    (state.npcActions ?? []).filter((a: any) => a.npc_id === "npc-kemi" && (a.channel ?? "phone") === "phone").length,
    1,
    "two suggestions never sit together",
  );
  const runningBefore = db.prepare("SELECT completes_at FROM npc_actions WHERE id = ?").get(runningEat!.id) as { completes_at: string };
  const contAgr = db.prepare("SELECT agreement_id FROM npc_actions WHERE id = ?").get(contButtons[0].id) as { agreement_id: string };
  const contDue = db.prepare("SELECT due_at FROM agreements WHERE id = ?").get(contAgr.agreement_id) as { due_at: string };
  assert.equal(contDue.due_at, runningBefore.completes_at, "the suggestion lives only for the time left on the attempt");

  // Clicking the continuation folds into the running attempt: no second attempt, no extra reply.
  const contRun = await executeNpcAction(playerId, contButtons[0].id);
  assert.equal(contRun.status, "in_progress", "the continuation keeps the attempt running");
  const stillRunning = db
    .prepare("SELECT id, completes_at FROM npc_actions WHERE player_id = ? AND status = 'in_progress'")
    .all(playerId) as { id: string; completes_at: string }[];
  assert.equal(stillRunning.length, 1, "only one attempt runs at a time");
  assert.equal(stillRunning[0].id, runningEat!.id, "the continuation folds into the running attempt");
  assert.equal(stillRunning[0].completes_at, runningBefore.completes_at, "the continuation stays inside the original time bracket");
  const queuedCont = db.prepare("SELECT COUNT(*) AS n FROM pending_action_replies WHERE player_id = ? AND done_at IS NULL").get(playerId) as { n: number };
  assert.equal(queuedCont.n, 0, "a folded continuation queues no extra reply");

  // Finishing gives one follow-up reply for the attempt and its continuation.
  finishPrompts = [];
  nextAi = { dialogue: "That was a good meal. I feel full.", intent: "inform", suggested_action: null };
  const finishedEat = await completeNpcAction(playerId, runningEat!.id);
  assert.equal(finishedEat.ok, true, "the running meal finishes");
  const finishRows = db.prepare("SELECT action_id FROM pending_action_replies WHERE player_id = ?").all(playerId) as { action_id: string | null }[];
  assert.equal(finishRows.filter((r) => r.action_id === runningEat!.id).length, 1, "the finished attempt queues one follow-up reply");
  assert.equal(finishRows.filter((r) => r.action_id === contButtons[0].id).length, 0, "the folded continuation queues no extra reply");
  const finishCalls = finishPrompts.filter((p) => p.includes("An action with the player just finished: Eat together"));
  assert.equal(finishCalls.length, 1, "one AI follow-up reply covers the attempt");
  const undoneEat = db.prepare("SELECT COUNT(*) AS n FROM pending_action_replies WHERE player_id = ? AND done_at IS NULL").get(playerId) as { n: number };
  assert.equal(undoneEat.n, 0, "the attempt's follow-up reply is delivered once");

  // Two follow-ups ending together also get one reply for all of them.
  const insertPending = db.prepare(
    "INSERT INTO pending_action_replies (id, player_id, npc_id, action_id, channel, kind, label, receipt, detail, created_at) VALUES (?, ?, 'npc-kemi', NULL, 'phone', 'done', ?, ?, NULL, ?)",
  );
  insertPending.run("group-reply-1", playerId, "Eat together", "Paid for two meals", "2026-01-08T21:00:00.000Z");
  insertPending.run("group-reply-2", playerId, "Continue eating together", "Continued the meal", "2026-01-08T21:00:00.000Z");
  finishPrompts = [];
  nextAi = { dialogue: "Good meal, and good company.", intent: "inform", suggested_action: null };
  const grouped = await domain.flushPendingActionReplies(playerId);
  assert.equal(grouped, 1, "two finished follow-ups are delivered as one");
  assert.equal(finishPrompts.length, 1, "one AI reply covers all follow-ups");
  assert.match(finishPrompts[0], /Several actions with the player just ended together/, "the prompt asks for one reply for all ended actions");
  assert.match(finishPrompts[0], /Eat together finished/, "the grouped prompt lists the first action");
  assert.match(finishPrompts[0], /Continue eating together finished/, "the grouped prompt lists the second action");
  assert.match(finishPrompts[0], /ONE short follow-up reply for all of them together/, "the prompt asks for one reply for all ended actions");
  const leftovers = db.prepare("SELECT COUNT(*) AS n FROM pending_action_replies WHERE player_id = ? AND done_at IS NULL").get(playerId) as { n: number };
  assert.equal(leftovers.n, 0, "all grouped follow-ups are closed");

  // The continuation suggestion expires when the running attempt's time runs out.
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status IN ('proposed', 'in_progress')").run(playerId);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-08T20:00:00.000Z", playerId);
  nextAi = {
    dialogue: "Let us eat.",
    intent: "propose_action",
    suggested_action: { type: "eat_together", label: "Eat together", actor: "both", location_id: "old-town-market", item: "meals", quantity: 1, duration_minutes: 30 },
  };
  await sendMessage(playerId, "npc-kemi", "Let us eat together now.");
  state = await getState(playerId);
  const eatAgain = (state.npcActions ?? []).find((a: any) => a.npc_id === "npc-kemi" && (a.channel ?? "phone") === "phone" && a.label === "Eat together");
  assert.ok(eatAgain, "a fresh meal button is offered");
  const startedAgain = await executeNpcAction(playerId, eatAgain!.id);
  assert.equal(startedAgain.status, "in_progress");
  nextAi = {
    dialogue: "Keep going.",
    intent: "propose_action",
    suggested_action: { type: "eat_together", label: "Continue eating together", actor: "both", location_id: "old-town-market", duration_minutes: 20 },
  };
  await sendMessage(playerId, "npc-kemi", "Should we continue eating?");
  state = await getState(playerId);
  const contAgain = (state.npcActions ?? []).find((a: any) => a.npc_id === "npc-kemi" && (a.channel ?? "phone") === "phone" && a.label === "Continue eating together");
  assert.ok(contAgain, "the continuation button shows while the meal runs");
  const eatAgainEnd = String((db.prepare("SELECT completes_at FROM npc_actions WHERE id = ?").get(eatAgain!.id) as { completes_at: string }).completes_at);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(eatAgainEnd, playerId);
  state = await getState(playerId);
  assert.equal(
    (state.npcActions ?? []).some((a: any) => a.id === contAgain!.id),
    false,
    "the continuation suggestion expires when the attempt's time is up",
  );
  const contAgainRow = db.prepare("SELECT status FROM npc_actions WHERE id = ?").get(contAgain!.id) as { status: string };
  assert.equal(contAgainRow.status, "expired", "the expired suggestion is closed");

  // 31. A running action can be stopped with the cancel x, and Tango is limited
  // to two per game day and never on two days in a row.
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status IN ('proposed', 'in_progress')").run(playerId);
  db.prepare("DELETE FROM tango_memory WHERE player_id = ?").run(playerId);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-10T19:00:00.000Z", playerId);
  nextAi = {
    dialogue: "Let us eat first.",
    intent: "propose_action",
    suggested_action: { type: "eat_together", label: "Eat together", actor: "both", location_id: "old-town-market", item: "meals", quantity: 1, duration_minutes: 30 },
  };
  await sendMessage(playerId, "npc-kemi", "I am hungry. Let us eat together.");
  state = await getState(playerId);
  const stopMeal = (state.npcActions ?? []).find((a: any) => a.npc_id === "npc-kemi" && (a.channel ?? "phone") === "phone" && a.label === "Eat together");
  assert.ok(stopMeal, "a timed meal button shows");
  await executeNpcAction(playerId, stopMeal!.id);
  const stopped = domain.cancelNpcAction(playerId, stopMeal!.id);
  assert.equal(stopped.status, "cancelled", "a running action can be cancelled");
  const stoppedRow = db.prepare("SELECT status, receipt FROM npc_actions WHERE id = ?").get(stopMeal!.id) as { status: string; receipt: string | null };
  assert.equal(stoppedRow.status, "declined", "the stopped action is closed");
  assert.match(String(stoppedRow.receipt), /stopped/i, "the stopped action logs a receipt");
  assert.equal(
    ((await getState(playerId)).inProgressActions ?? []).some((a: any) => a.id === stopMeal!.id),
    false,
    "the stopped action leaves the running list",
  );

  // Tango: a flexible weekly rhythm. Up to twice per game day and up to four
  // times in seven days (about twice a week). Consecutive days are allowed.
  // It belongs to a dating partner or spouse, at home in private, at affection 60 or more.
  const tangoHome = String(
    (db
      .prepare("SELECT h.location_id FROM characters c JOIN households h ON h.id = c.household_id WHERE c.player_id = ?")
      .get(playerId) as { location_id: string }).location_id,
  );
  db.prepare("UPDATE characters SET location_id = ? WHERE player_id = ?").run(tangoHome, playerId);
  db.prepare("UPDATE relationships SET affection = MAX(affection, 80), kind = 'spouse' WHERE player_id = ? AND npc_id = 'npc-kemi'").run(playerId);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-10T19:00:00.000Z", playerId);
  const tangoSuggestion = {
    dialogue: "Come here, let us tango.",
    intent: "propose_action",
    suggested_action: { type: "tango", label: "Tango with Kemi", actor: "both", location_id: null, duration_minutes: 0 },
  };
  const sendTangoDay = async (body: string, day: string) => {
    // Keep random NPC-initiated chats out of this narrow check, and stay at home.
    // Pin the game clock so the weekly window is tested on exact days.
    db.prepare("UPDATE characters SET location_id = ? WHERE player_id = ?").run(tangoHome, playerId);
    db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(`${day}T19:00:00.000Z`, new Date().toISOString(), playerId);
    db.prepare("UPDATE relationships SET last_npc_message_at = ? WHERE player_id = ?").run(`${day}T19:00:00.000Z`, playerId);
    nextAi = tangoSuggestion;
    const sent = await sendMessage(playerId, "npc-kemi", body);
    if (sent && (sent as { waiting?: boolean }).waiting) await domain.retryPendingReplies();
  };
  await sendTangoDay("Let us tango.", "2026-01-10");
  state = await getState(playerId);
  const tango1 = (state.npcActions ?? []).find((a: any) => a.npc_id === "npc-kemi" && a.label === "Tango with Kemi");
  assert.ok(tango1, "the first Tango of the day is offered to a spouse at home");
  assert.ok(lastSystemPrompt.includes("PG code word for sex"), "the prompt knows Tango is the code word for sex");
  await executeNpcAction(playerId, tango1!.id);
  await sendTangoDay("One more tango?", "2026-01-10");
  state = await getState(playerId);
  const tango2 = (state.npcActions ?? []).find((a: any) => a.npc_id === "npc-kemi" && a.label === "Tango with Kemi");
  assert.ok(tango2, "the second Tango of the day is offered");
  await executeNpcAction(playerId, tango2!.id);
  await sendTangoDay("Tango again?", "2026-01-10");
  state = await getState(playerId);
  assert.equal(
    (state.npcActions ?? []).some((a: any) => a.npc_id === "npc-kemi" && a.label === "Tango with Kemi"),
    false,
    "no third Tango in one game day",
  );
  // The next day is fine: consecutive days are part of the flexible rhythm.
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-11T19:00:00.000Z", playerId);
  await sendTangoDay("Tango today?", "2026-01-11");
  state = await getState(playerId);
  const tango3 = (state.npcActions ?? []).find((a: any) => a.npc_id === "npc-kemi" && a.label === "Tango with Kemi");
  assert.ok(tango3, "Tango is allowed on the next day");
  await executeNpcAction(playerId, tango3!.id);
  await sendTangoDay("One more today?", "2026-01-11");
  state = await getState(playerId);
  const tango4 = (state.npcActions ?? []).find((a: any) => a.npc_id === "npc-kemi" && a.label === "Tango with Kemi");
  assert.ok(tango4, "the second Tango of the next day is offered");
  await executeNpcAction(playerId, tango4!.id);
  await sendTangoDay("Third today?", "2026-01-11");
  state = await getState(playerId);
  assert.equal(
    (state.npcActions ?? []).some((a: any) => a.npc_id === "npc-kemi" && a.label === "Tango with Kemi"),
    false,
    "no third Tango in one game day",
  );
  // Four times in seven days is the weekly cap. The next day is blocked.
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-12T19:00:00.000Z", playerId);
  await sendTangoDay("Tango again?", "2026-01-12");
  state = await getState(playerId);
  assert.equal(
    (state.npcActions ?? []).some((a: any) => a.npc_id === "npc-kemi" && a.label === "Tango with Kemi"),
    false,
    "a fifth Tango in seven days is blocked",
  );
  // Once the older pair is more than seven days old, the window clears and Tango returns.
  await sendTangoDay("Tango today?", "2026-01-18");
  state = await getState(playerId);
  assert.ok(
    (state.npcActions ?? []).some((a: any) => a.npc_id === "npc-kemi" && a.label === "Tango with Kemi"),
    "Tango returns when the seven-day window clears",
  );

  // 32. Busy NPCs: phone messages wait, in-person talks still get a hurried
  // answer, and a busy person only offers a short stretch of time.
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status IN ('proposed', 'in_progress')").run(playerId);
  db.prepare("DELETE FROM pending_replies WHERE player_id = ?").run(playerId);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-13T10:00:00.000Z", playerId);
  db.prepare("UPDATE relationships SET last_npc_message_at = ? WHERE player_id = ?").run("2026-01-13T10:00:00.000Z", playerId);
  state = await getState(playerId);
  const busyRel = state.relationships.find(
    (r: any) => r.busy && !r.extra && r.online !== false && r.current_location && r.npc_id !== "npc-kemi" && r.is_contact,
  );
  assert.ok(busyRel, "someone is busy at work on a Tuesday morning");
  nextAi = { dialogue: "Busy now, talk later.", intent: "inform", suggested_action: null };
  const phoneBusy = await sendMessage(playerId, busyRel!.npc_id, "Are you free to talk?");
  assert.equal(Boolean((phoneBusy as any)?.waiting), true, "a busy NPC stalls a phone message");
  db.prepare("DELETE FROM pending_replies WHERE player_id = ?").run(playerId);
  db.prepare("UPDATE characters SET location_id = ? WHERE player_id = ?").run(busyRel!.current_location, playerId);
  db.prepare("UPDATE relationships SET last_npc_message_at = ? WHERE player_id = ?").run("2026-01-13T10:00:00.000Z", playerId);
  nextAi = { dialogue: "I am working. Make it quick, I have to get back.", intent: "inform", suggested_action: null };
  const callsBeforeBusy = aiCalls;
  const promptStart = promptLog.length;
  const faceBusy = await sendMessage(playerId, busyRel!.npc_id, "Can I ask you something?", "face_to_face");
  assert.ok(aiCalls > callsBeforeBusy, "a busy NPC still answers in person");
  assert.equal(Boolean((faceBusy as any)?.waiting), false, "a busy NPC does not stall an in-person talk");
  assert.ok((faceBusy as any)?.reply, "the busy NPC sends a reply in person right away");
  const busyPrompt = promptLog.slice(promptStart).find((p) => /busy with work right now/i.test(p)) ?? "";
  assert.ok(busyPrompt, "the busy prompt reaches the AI in person");
  assert.match(busyPrompt, /hurried/i, "the busy prompt asks for a hurried reply");
  assert.match(busyPrompt, /get (?:straight )?back to (?:your task|work)/i, "the busy prompt sends the NPC back to work");
  assert.match(busyPrompt, /15 minutes or less/i, "a busy NPC only offers a short stretch");
  assert.ok(
    /spare one short stretch|keep the reply hurried/i.test(busyPrompt),
    "the busy prompt chooses between a short stretch and a quick brush-off",
  );

  // 33. The fake crowd fills every open location: at least 10 people, fake
  // crowd at least 55% of the total, dynamic peaks, and empty when closed.
  const crowdMod = await import("../server/crowd.ts");
  const worldMod = await import("../server/world.ts");
  const mallSatPeak = crowdMod.locationCrowdAt("meridian-galleria", "2026-01-10T18:30:00.000Z", 1);
  const mallTueQuiet = crowdMod.locationCrowdAt("meridian-galleria", "2026-01-13T10:00:00.000Z", 1);
  assert.equal(mallSatPeak.open, true, "the mall is open on Saturday evening");
  assert.ok(mallSatPeak.total >= 10, "a busy mall holds at least 10 people");
  assert.ok(mallSatPeak.total > mallTueQuiet.total, "the mall crowd grows at the weekend peak");
  const parkSat = crowdMod.locationCrowdAt("cedar-green-park", "2026-01-10T17:00:00.000Z", 0);
  const parkTue = crowdMod.locationCrowdAt("cedar-green-park", "2026-01-13T10:00:00.000Z", 0);
  assert.ok(parkSat.total >= 10 && parkSat.total > parkTue.total, "the park gets busier on a weekend afternoon");
  const churchSun = crowdMod.locationCrowdAt("gracefield-community-church", "2026-01-11T09:00:00.000Z", 1);
  const churchWed = crowdMod.locationCrowdAt("gracefield-community-church", "2026-01-14T10:00:00.000Z", 1);
  assert.ok(churchSun.total >= 25, "Sunday morning service draws a large church crowd");
  assert.ok(churchSun.total > churchWed.total, "the church crowd peaks at Sunday service");
  const mosqueFri = crowdMod.locationCrowdAt("unity-neighbourhood-mosque", "2026-01-09T12:30:00.000Z", 1);
  const mosqueTue = crowdMod.locationCrowdAt("unity-neighbourhood-mosque", "2026-01-13T15:30:00.000Z", 1);
  assert.ok(mosqueFri.total >= 25, "Friday Jumu'ah draws a large mosque crowd");
  assert.ok(mosqueFri.total > mosqueTue.total, "the mosque crowd peaks at Friday midday");
  const withReal = crowdMod.locationCrowdAt("meridian-galleria", "2026-01-10T14:00:00.000Z", 4);
  assert.ok(withReal.crowd >= Math.ceil(4 * 11 / 9), "fake crowd is at least 55% even when real contacts are there");
  assert.ok(withReal.crowd >= Math.ceil(withReal.total * 0.55), "fake crowd is at least 55% of everyone shown");
  const mallLater = crowdMod.locationCrowdAt("meridian-galleria", "2026-01-10T14:00:00.000Z", 4);
  assert.notEqual(mallSatPeak.people[0]?.id, mallLater.people[0]?.id, "the crowd changes through the day");
  const mallClosed = crowdMod.locationCrowdAt("meridian-galleria", "2026-01-10T03:00:00.000Z", 0);
  assert.equal(mallClosed.open, false, "the mall is closed at 3am");
  assert.equal(mallClosed.people.length, 0, "a closed place has no crowd");
  for (const loc of worldMod.LOCATIONS as { id: string }[]) {
    const weekend = worldMod.locationOpenAt(loc.id, "2026-01-10T14:00:00.000Z", false);
    if (!weekend) continue;
    const c = crowdMod.locationCrowdAt(loc.id, "2026-01-10T14:00:00.000Z", 0);
    assert.ok(c.total >= 10, `open location ${loc.id} holds at least 10 people`);
  }
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-10T14:00:00.000Z", playerId);
  db.prepare("UPDATE characters SET location_id = ? WHERE player_id = ?").run("meridian-galleria", playerId);
  state = await getState(playerId);
  const liveCrowd = state.locationCrowd;
  assert.ok(liveCrowd && liveCrowd.open, "the state carries the crowd for the current place");
  const realHere = state.relationships.filter((r: any) => r.current_location === "meridian-galleria").length;
  assert.ok(liveCrowd!.total >= 10, "the current place shows at least 10 people");
  assert.equal(liveCrowd!.total, realHere + liveCrowd!.people.length, "total people counts real contacts plus fake crowd");
  assert.ok(liveCrowd!.crowd >= Math.ceil(liveCrowd!.total * 0.55), "fake crowd is at least 55% of the place");

  // 34. A real NPC can be seen and talked to in person without a contact row.
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-11T09:00:00.000Z", playerId);
  db.prepare("UPDATE characters SET location_id = ? WHERE player_id = ?").run("gracefield-community-church", playerId);
  db.prepare("DELETE FROM relationships WHERE player_id = ? AND npc_id = 'npc-venue-gracefield-pastor'").run(playerId);
  state = await getState(playerId);
  const seenPastor = (state.locationPeople ?? []).find((p: any) => p.npc_id === "npc-venue-gracefield-pastor");
  assert.ok(seenPastor, "a real NPC in the building is seen without a contact row");
  assert.equal(seenPastor!.is_contact, false, "seeing the NPC does not make them a phone contact");
  assert.ok(
    state.locationCrowd!.total > state.locationCrowd!.people.length,
    "the real NPC counts toward the place total",
  );
  const callsBeforeSeen = aiCalls;
  const seenReply = await sendMessage(
    playerId,
    "npc-venue-gracefield-pastor",
    "Good morning, may I speak with you?",
    "face_to_face",
  );
  assert.ok(aiCalls > callsBeforeSeen, "an in-person talk works without a contact row");
  assert.ok((seenReply as any)?.reply, "the NPC answers the player in person");
  assert.ok(
    db.prepare("SELECT id FROM relationships WHERE player_id = ? AND npc_id = 'npc-venue-gracefield-pastor'").get(playerId),
    "the first talk records a relationship row",
  );

  // 35. A suggested action that waits for AI lands when AI comes back, and a
  // temporary AI outage does not fail the action response.
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status IN ('proposed', 'in_progress')").run(playerId);
  db.prepare("DELETE FROM pending_replies WHERE player_id = ?").run(playerId);
  db.prepare("DELETE FROM pending_action_replies WHERE player_id = ?").run(playerId);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-10T12:00:00.000Z", playerId);
  db.prepare("UPDATE characters SET location_id = 'old-town-market' WHERE player_id = ?").run(playerId);
  failAi = true;
  nextAi = {
    dialogue: "Book us a spa session, then.",
    intent: "propose_action",
    suggested_action: { type: "book_spa_session", label: "Book a spa session at Palm Grove Salon & Spa", actor: "both", location_id: "palm-grove-plaza", duration_minutes: 0 },
  };
  const downReply = await sendMessage(playerId, "npc-kemi", "Shall we book a spa session?");
  assert.equal(Boolean((downReply as any)?.aiPending), true, "the message waits while AI is down");
  state = await getState(playerId);
  assert.equal(
    (state.npcActions ?? []).some((a: any) => a.label === "Book a spa session at Palm Grove Salon & Spa"),
    false,
    "no suggestion button exists before the AI answers",
  );
  failAi = false;
  const retriedAfterAi = await domain.retryPendingReplies();
  assert.ok(retriedAfterAi >= 1, "the queued message is delivered when AI is back");
  state = await getState(playerId);
  const spaAction = (state.npcActions ?? []).find((a: any) => a.label === "Book a spa session at Palm Grove Salon & Spa");
  assert.ok(spaAction, "the suggested action follows when AI comes back");
  assert.equal(spaAction!.params.record_kind, "booking", "the spa action is marked as a booking");

  // 36. A booking lands in the Calendar, sends reminders and cancels there.
  const spaRun = await executeNpcAction(playerId, spaAction!.id);
  assert.equal(spaRun.ok, true, "the spa booking executes");
  state = await getState(playerId);
  let spaEvent = state.calendar.find((e: any) => e.source_id === spaAction!.id);
  assert.ok(spaEvent, "the booking is logged in the Calendar");
  assert.equal(spaEvent!.type, "booking", "the Calendar entry is a booking");
  assert.equal(spaEvent!.status, "scheduled", "the booking is scheduled");
  assert.ok(spaEvent!.start_time > state.save.now, "the booking sits in the future");
  // Booked inside the last 3 hours: one combined reminder, sent once.
  let spaNotices = db
    .prepare("SELECT body FROM notifications WHERE player_id = ? AND app = 'calendar' AND title LIKE 'Reminder: Book a spa session at Palm Grove Salon & Spa%'")
    .all(playerId) as { body: string }[];
  assert.equal(spaNotices.length, 1, "a booking made inside 3 hours sends one reminder");
  assert.match(spaNotices[0].body, /within 3 game days/, "the combined reminder covers the 3-day window");
  assert.match(spaNotices[0].body, /within 3 game hours/, "the combined reminder covers the 3-hour window");
  const combinedFlags = String(
    (db.prepare("SELECT reminder_flags FROM calendar_events WHERE id = ?").get(spaEvent!.id) as { reminder_flags: string }).reminder_flags,
  );
  assert.equal(combinedFlags.split(",").filter(Boolean).length, 2, "the combined reminder marks both windows as sent");
  await getState(playerId);
  spaNotices = db
    .prepare("SELECT body FROM notifications WHERE player_id = ? AND app = 'calendar' AND title LIKE 'Reminder: Book a spa session at Palm Grove Salon & Spa%'")
    .all(playerId) as { body: string }[];
  assert.equal(spaNotices.length, 1, "the combined reminder does not repeat");

  // 38. The approval pop-up slot sets the Calendar time and length; a booking
  // sits at its venue from the start, and a far-off booking gets both reminders.
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status IN ('proposed', 'in_progress')").run(playerId);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-10T12:00:00.000Z", playerId);
  db.prepare("UPDATE characters SET location_id = 'old-town-market' WHERE player_id = ?").run(playerId);
  nextAi = {
    dialogue: "Let us book the spa for two.",
    intent: "propose_action",
    suggested_action: { type: "book_spa_session", label: "Book a spa session for two", actor: "both", location_id: "palm-grove-plaza", duration_minutes: 0 },
  };
  await sendMessage(playerId, "npc-kemi", "Book the spa for two as well.");
  state = await getState(playerId);
  const spaTwo = (state.npcActions ?? []).find((a: any) => a.label === "Book a spa session for two");
  assert.ok(spaTwo, "the second spa booking button appears");
  const chosenStart = "2026-01-16T14:30:00.000Z";
  const spaTwoRun = await executeNpcAction(playerId, spaTwo!.id, { startAt: chosenStart, minutes: 90 });
  assert.equal(spaTwoRun.ok, true, "the second booking executes with a chosen slot");
  state = await getState(playerId);
  const spaTwoEvent = state.calendar.find((e: any) => e.source_id === spaTwo!.id);
  assert.ok(spaTwoEvent, "the chosen-slot booking is logged in the Calendar");
  assert.equal(spaTwoEvent!.start_time, chosenStart, "the Calendar keeps the slot chosen in the pop-up");
  assert.equal(spaTwoEvent!.location_id, "palm-grove-plaza", "the booking sits at the venue from the start");
  assert.match(String(spaTwoEvent!.detail), /Palm Grove Plaza/, "the booking detail names the venue");
  assert.match(String(spaTwoEvent!.detail), /About 90 min/, "the booking detail keeps the chosen length");
  const spaTwoRow = db.prepare("SELECT params FROM npc_actions WHERE id = ?").get(spaTwo!.id) as { params: string };
  assert.equal(JSON.parse(spaTwoRow.params).record_start_at, chosenStart, "the action remembers the chosen slot");
  assert.equal(spaTwoEvent!.reminder_flags, "", "a booking six days out has no reminder yet");
  const countTwoReminders = () =>
    (
      db
        .prepare("SELECT COUNT(*) AS n FROM notifications WHERE player_id = ? AND app = 'calendar' AND title LIKE 'Reminder: Book a spa session for two%'")
        .get(playerId) as { n: number }
    ).n;
  assert.equal(countTwoReminders(), 0, "a booking six days out sends no reminder yet");
  const twoStartMs = Date.parse(chosenStart);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(new Date(twoStartMs - 2 * 86400000).toISOString(), playerId);
  await getState(playerId);
  assert.equal(countTwoReminders(), 1, "the 3-day reminder fires once");
  const dayBody = (
    db.prepare("SELECT body FROM notifications WHERE player_id = ? AND app = 'calendar' AND title LIKE 'Reminder: Book a spa session for two%'").get(playerId) as { body: string }
  ).body;
  assert.match(dayBody, /3 game days/, "the 3-day reminder names its window");
  await getState(playerId);
  assert.equal(countTwoReminders(), 1, "the 3-day reminder does not repeat");
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(new Date(twoStartMs - 2 * 3600000).toISOString(), playerId);
  await getState(playerId);
  assert.equal(countTwoReminders(), 2, "the 3-hour reminder adds one notice");
  const hourBody = (
    db
      .prepare("SELECT body FROM notifications WHERE player_id = ? AND app = 'calendar' AND title LIKE 'Reminder: Book a spa session for two%' ORDER BY created_at DESC LIMIT 1")
      .get(playerId) as { body: string }
  ).body;
  assert.match(hourBody, /3 game hours/, "the 3-hour reminder names its window");
  await getState(playerId);
  assert.equal(countTwoReminders(), 2, "the 3-hour reminder does not repeat");
  // An invalid slot in the past is ignored.
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status IN ('proposed', 'in_progress')").run(playerId);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-10T19:00:00.000Z", playerId);
  const spaThreeId = "spa-booking-past-slot";
  db.prepare(
    "INSERT INTO npc_actions (id, player_id, npc_id, kind, label, params, status, channel, agreement_id, created_at, initiator) VALUES (?, ?, 'npc-friend-amara', 'book_spa_session', ?, ?, 'proposed', 'phone', NULL, ?, 'player')",
  ).run(
    spaThreeId,
    playerId,
    "Book a spa session on Friday",
    JSON.stringify({ type: "book_spa_session", label: "Book a spa session on Friday", actor: "both", location_id: "palm-grove-plaza", duration_minutes: 0, initiator: "player" }),
    "2026-01-10T19:00:00.000Z",
  );
  const spaThreeRun = await executeNpcAction(playerId, spaThreeId, { startAt: "2026-01-01T10:00:00.000Z", minutes: 30 });
  assert.equal(spaThreeRun.ok, true, "a past slot still books at the normal time");
  state = await getState(playerId);
  const spaThreeEvent = state.calendar.find((e: any) => e.source_id === spaThreeId);
  assert.ok(spaThreeEvent && spaThreeEvent.start_time > "2026-01-10T19:00:00.000Z", "the past slot is ignored");
  // Cancelling from the Calendar cancels the linked record.
  const calCancel = domain.cancelCalendarEvent(playerId, spaTwoEvent!.id);
  assert.match(calCancel.message, /Cancelled/, "the calendar event cancels");
  state = await getState(playerId);
  const cancelledTwo = state.calendar.find((e: any) => e.id === spaTwoEvent!.id)!;
  assert.equal(cancelledTwo.status, "cancelled", "the Calendar shows the booking as cancelled");

  // A chat cancellation also cancels the calendar entry.
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-10T12:00:00.000Z", playerId);
  db.prepare("DELETE FROM npc_actions WHERE player_id = ? AND status IN ('proposed', 'in_progress')").run(playerId);
  nextAi = {
    dialogue: "Let us book the meeting room.",
    intent: "propose_action",
    suggested_action: { type: "schedule_meeting", label: "Schedule a meeting with Kemi", actor: "both", location_id: "old-town-market", duration_minutes: 30 },
  };
  await sendMessage(playerId, "npc-kemi", "Can we schedule a meeting?");
  state = await getState(playerId);
  const meetingAction = (state.npcActions ?? []).find((a: any) => a.label === "Schedule a meeting with Kemi");
  assert.ok(meetingAction, "the meeting button appears");
  assert.equal(meetingAction!.params.record_kind, "meeting", "the meeting is marked for the Calendar");
  const meetStart = await executeNpcAction(playerId, meetingAction!.id);
  assert.equal(meetStart.status, "in_progress", "the timed meeting starts");
  state = await getState(playerId);
  const meetEvent = state.calendar.find((e: any) => e.source_id === meetingAction!.id);
  assert.ok(meetEvent && meetEvent.type === "meeting", "the meeting is logged in the Calendar");
  domain.cancelNpcAction(playerId, meetingAction!.id);
  state = await getState(playerId);
  assert.equal(
    state.calendar.find((e: any) => e.source_id === meetingAction!.id)!.status,
    "cancelled",
    "cancelling the chat action cancels the Calendar meeting",
  );

  // 37. NPCs know the live records of their own world: adoption home, spouse
  // household and shop spending.
  db.prepare("DELETE FROM adoptions WHERE player_id = ?").run(playerId);
  db.prepare(
    "INSERT INTO adoptions (id, player_id, stage, started_at, stage_at, wait_until, approved, note) VALUES ('facts-adoption', ?, 'social_worker', ?, ?, ?, NULL, ?)",
  ).run(playerId, "2026-01-01T09:00:00.000Z", "2026-01-02T09:00:00.000Z", "2026-07-01T09:00:00.000Z", "Checks complete. A social worker is assigned.");
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-10T12:00:00.000Z", playerId);
  state = await getState(playerId);
  const caregiverRel = state.relationships.find((r: any) => r.npc_id === "npc-orphanage-caregiver");
  assert.ok(caregiverRel, "the adoption home caregiver is a contact");
  db.prepare("UPDATE characters SET location_id = ? WHERE player_id = ?").run(caregiverRel!.current_location, playerId);
  await sendMessage(playerId, "npc-orphanage-caregiver", "How is my adoption going?", "face_to_face");
  assert.match(lastSystemPrompt, /adoption case at Hope Harbour: stage "Social worker assessment"/, "the adoption caregiver reads the real adoption record");
  assert.match(lastSystemPrompt, /child: no child matched yet/, "the caregiver knows no child is matched yet");

  db.prepare("INSERT INTO player_assets (id, player_id, property_id, kind, name, price, value, status, acquired_at) VALUES ('facts-car', ?, 'prop-city-hatchback', 'car', 'City hatchback', 1200000, 1200000, 'owned', ?)").run(playerId, "2026-01-03T09:00:00.000Z");
  const ownedCars = db.prepare("SELECT COUNT(*) AS n FROM player_assets WHERE player_id = ? AND kind = 'car' AND status = 'owned'").get(playerId) as { n: number };
  const kemiRel = state.relationships.find((r: any) => r.npc_id === "npc-kemi");
  db.prepare("UPDATE characters SET location_id = ? WHERE player_id = ?").run(kemiRel!.current_location, playerId);
  await sendMessage(playerId, "npc-kemi", "How many cars do we have?", "face_to_face");
  assert.match(lastSystemPrompt, new RegExp(`Cars the player owns: ${ownedCars.n}\\b`), "the wife knows the real number of cars");
  assert.match(lastSystemPrompt, /Items the player bought recently|Cars the player owns/, "the wife knows the household record");

  db.prepare("DELETE FROM game_events WHERE player_id = ? AND type = 'commerce.purchase'").run(playerId);
  const purchaseEvent = db.prepare("INSERT INTO game_events (id, player_id, type, payload, source, visibility, created_at) VALUES (?, ?, 'commerce.purchase', ?, 'player_action', 'player', ?)");
  purchaseEvent.run("vendor-buy-1", playerId, JSON.stringify({ businessId: "biz-pgp-salon", category: "spa treatment", quantity: 1, total: 20000 }), "2026-01-10T09:00:00.000Z");
  purchaseEvent.run("vendor-buy-2", playerId, JSON.stringify({ businessId: "biz-pgp-salon", category: "spa treatment", quantity: 1, total: 20000 }), "2026-01-10T10:00:00.000Z");
  purchaseEvent.run("vendor-buy-3", playerId, JSON.stringify({ businessId: "biz-pgp-salon", category: "haircut", quantity: 1, total: 5000 }), "2026-01-10T11:00:00.000Z");
  state = await getState(playerId);
  const vendorRel = state.relationships.find((r: any) => r.npc_id === "npc-staff-pgp-salon");
  assert.ok(vendorRel, "the salon assistant exists as a contact");
  db.prepare("UPDATE characters SET location_id = ? WHERE player_id = ?").run(vendorRel!.current_location, playerId);
  await sendMessage(playerId, "npc-staff-pgp-salon", "Do you remember me?", "face_to_face");
  assert.match(lastSystemPrompt, /record at this shop: 3 purchases/, "the vendor knows the player's purchase count");
  assert.match(lastSystemPrompt, /Spending spree noted/, "the vendor notes a spending spree");

  // 39. Doctors read visits, workplace contacts read performance and tasks,
  // and venue managers read the player's bookings at their place.
  db.prepare("DELETE FROM hospital_visits WHERE player_id = ?").run(playerId);
  db.prepare(
    `INSERT INTO hospital_visits (id, player_id, patient_id, patient_name, relationship, hospital_id, department, type,
       status, scheduled_at, attended_at, clinician, findings, instructions, follow_up_at, created_at)
     VALUES ('facts-visit', ?, ?, 'Tunde Bello', 'Self', 'palm-grove-private-clinic', 'General', 'consultation',
       'attended', ?, ?, 'Dr. Okon', 'Mild malaria', 'Rest for two days', ?, ?)`,
  ).run(playerId, playerId, "2026-01-09T09:00:00.000Z", "2026-01-09T09:30:00.000Z", "2026-01-11T09:00:00.000Z", "2026-01-09T09:00:00.000Z");
  db.prepare("DELETE FROM calendar_events WHERE id = 'facts-hotel-booking'").run();
  db.prepare(
    `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status)
     VALUES ('facts-hotel-booking', ?, 'booking', 'Book the banquet hall - Kemi', 'Booking with Kemi at Meridian Grand Hotel.', '2026-01-17T18:00:00.000Z', NULL, 'meridian-grand-hotel', 'scheduled')`,
  ).run(playerId);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-01-13T10:00:00.000Z", playerId);
  const ensureFactsRel = (npcId: string) => {
    const existing = db.prepare("SELECT id FROM relationships WHERE player_id = ? AND npc_id = ?").get(playerId, npcId);
    if (existing) return;
    db.prepare(
      `INSERT INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence,
         summary, updated_at, kind, stage, phone_shared)
       VALUES (?, ?, ?, 42, 40, 20, 10, 0, 0, 5, 'Works there.', '2026-01-13T10:00:00.000Z', 'stranger', 'stranger', 1)`,
    ).run(`facts-rel-${npcId}`, playerId, npcId);
  };
  const moveToNpc = async (npcId: string) => {
    ensureFactsRel(npcId);
    state = await getState(playerId);
    const rel = state.relationships.find((r: any) => r.npc_id === npcId);
    db.prepare("UPDATE characters SET location_id = ? WHERE player_id = ?").run(rel!.current_location, playerId);
  };
  await moveToNpc("npc-venue-palm-clinic-nurse");
  await sendMessage(playerId, "npc-venue-palm-clinic-nurse", "What do my records say?", "face_to_face");
  assert.match(lastSystemPrompt, /visits at Palm Grove Private (Hospital|Clinic) on record/i, "the clinic officer reads the player's visits");
  assert.match(lastSystemPrompt, /Mild malaria/, "the clinic officer knows the findings");
  assert.match(lastSystemPrompt, /Rest for two days/, "the clinic officer knows the instructions");

  const emp = db
    .prepare("SELECT * FROM employments WHERE person_id = ? AND person_kind = 'player' AND status IN ('probation','active') ORDER BY start_date DESC LIMIT 1")
    .get(playerId) as any;
  assert.ok(emp, "the player has an active job for the workplace facts check");
  const colleague = db
    .prepare(
      `SELECT n.id FROM npcs n JOIN relationships r ON r.npc_id = n.id
       WHERE r.player_id = ? AND n.company_id = ? AND n.death_date IS NULL ORDER BY r.trust DESC LIMIT 1`,
    )
    .get(playerId, emp.company_id) as { id: string } | undefined;
  const bossId = colleague?.id ?? "npc-friend-dapo";
  if (!colleague) db.prepare("UPDATE npcs SET company_id = ? WHERE id = ?").run(emp.company_id, bossId);
  db.prepare("DELETE FROM work_tasks WHERE id IN ('facts-task', 'facts-task-done')").run();
  db.prepare(
    `INSERT INTO work_tasks (id, player_id, employment_id, company_id, title, detail, department, status, due_at, created_at)
     VALUES ('facts-task', ?, ?, ?, 'Fact check task', 'Check the route report.', ?, 'open', '2026-01-15T09:00:00.000Z', '2026-01-12T09:00:00.000Z')`,
  ).run(playerId, emp.id, emp.company_id, emp.department ?? "Operations");
  db.prepare(
    `INSERT INTO work_tasks (id, player_id, employment_id, company_id, title, detail, department, status, due_at, created_at, completed_at, score)
     VALUES ('facts-task-done', ?, ?, ?, 'Done invoice review', 'Reviewed invoices.', ?, 'done', '2026-01-09T09:00:00.000Z', '2026-01-08T09:00:00.000Z', '2026-01-08T12:00:00.000Z', 88)`,
  ).run(playerId, emp.id, emp.company_id, emp.department ?? "Operations");
  db.prepare(
    `INSERT OR REPLACE INTO performance_reviews (id, player_id, employment_id, score, outcome, note, created_at)
     VALUES ('facts-review', ?, ?, 82, 'good', 'Reliable on reports.', '2026-01-09T10:00:00.000Z')`,
  ).run(playerId, emp.id);
  await moveToNpc(bossId);
  await sendMessage(playerId, bossId, "How is my work going?", "face_to_face");
  assert.match(lastSystemPrompt, /work record at .*role "/, "a workplace contact reads the job record");
  assert.match(lastSystemPrompt, /monthly performance \d+\/100/, "a workplace contact reads the performance bar");
  assert.match(lastSystemPrompt, /Fact check task/, "a workplace contact reads the open tasks");
  assert.match(lastSystemPrompt, /Done invoice review/, "a workplace contact reads recent closed tasks");
  assert.match(lastSystemPrompt, /Reliable on reports/, "a workplace contact reads the performance review note");
  if (!colleague) db.prepare("UPDATE npcs SET company_id = NULL WHERE id = ?").run(bossId);

  await moveToNpc("npc-venue-meridian-hotel-mgr");
  await sendMessage(playerId, "npc-venue-meridian-hotel-mgr", "Do you have my booking?", "face_to_face");
  assert.match(lastSystemPrompt, /Calendar at Meridian Grand Hotel: [1-9]\d* upcoming booking/, "the venue manager reads the player's bookings there");
  assert.match(
    lastSystemPrompt,
    /"Book the banquet hall - Kemi" \(Booking, 2026-01-17 18:00\)/,
    "the venue manager knows the booking title and time",
  );

  // 40. A Calendar reminder carries its booking, so the player can see the
  // slot, move it, or cancel the booking right from the reminder.
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-02-01T10:00:00.000Z", playerId);
  const remActionId = "ui-check-reminder-action";
  const remEventId = "ui-check-reminder-event";
  const remStart = "2026-02-04T09:00:00.000Z";
  db.prepare(
    "INSERT INTO npc_actions (id, player_id, npc_id, kind, label, params, status, channel, agreement_id, created_at, executed_at, initiator) VALUES (?, ?, 'npc-friend-amara', 'book_spa_session', ?, ?, 'done', 'phone', NULL, ?, ?, 'player')",
  ).run(
    remActionId,
    playerId,
    "Book the spa evening",
    JSON.stringify({ type: "book_spa_session", label: "Book the spa evening", actor: "both", location_id: "palm-grove-plaza", duration_minutes: 60, record_kind: "booking", record_title: "Book the spa evening", record_start_at: remStart, record_minutes: 60 }),
    "2026-02-01T10:00:00.000Z",
    "2026-02-01T10:00:00.000Z",
  );
  db.prepare(
    `INSERT INTO calendar_events (id, player_id, type, title, detail, start_time, deadline, location_id, status, source_id, reminder_flags)
     VALUES (?, ?, 'booking', ?, ?, ?, NULL, 'palm-grove-plaza', 'scheduled', ?, '')`,
  ).run(
    remEventId,
    playerId,
    "Book the spa evening - Kemi",
    "Booking with Kemi at Palm Grove Plaza. About 60 min. Reminders come 3 game days before and 3 hours before.",
    remStart,
    remActionId,
  );
  state = await getState(playerId);
  const remNotice = db
    .prepare("SELECT calendar_event_id, priority, body FROM notifications WHERE player_id = ? AND app = 'calendar' AND calendar_event_id = ? ORDER BY rowid DESC LIMIT 1")
    .get(playerId, remEventId) as { calendar_event_id: string; priority: string; body: string } | undefined;
  assert.ok(remNotice, "the reminder is linked to its Calendar entry");
  assert.equal(remNotice!.priority, "high", "the reminder pops up so the player can act on it");
  assert.match(remNotice!.body, /2026-02-04 at 9:00 AM/, "the reminder shows the booking slot");
  const remMoved = "2026-02-05T14:00:00.000Z";
  const remMovedOutcome = domain.rescheduleCalendarEvent(playerId, remNotice!.calendar_event_id, { startAt: remMoved, minutes: 45 });
  assert.match(remMovedOutcome.message, /Moved/, "the booking moves to a new slot");
  const remMovedEvent = remMovedOutcome.state.calendar.find((e: any) => e.id === remEventId)!;
  assert.equal(remMovedEvent.start_time, remMoved, "the Calendar keeps the new slot");
  assert.match(String(remMovedEvent.detail), /About 45 min/, "the Calendar keeps the new length");
  assert.equal(remMovedEvent.reminder_flags, "", "the old reminders reset for the new slot");
  assert.equal(
    JSON.parse((db.prepare("SELECT params FROM npc_actions WHERE id = ?").get(remActionId) as { params: string }).params).record_start_at,
    remMoved,
    "the linked chat booking keeps the new slot",
  );
  let badMove = "";
  try {
    domain.rescheduleCalendarEvent(playerId, remNotice!.calendar_event_id, { startAt: "2026-01-01T10:00:00.000Z", minutes: 30 });
  } catch (e) {
    badMove = (e as Error).message;
  }
  assert.ok(badMove, "a past slot cannot move a booking");
  const countReminders = () =>
    (db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE player_id = ? AND app = 'calendar' AND calendar_event_id = ?").get(playerId, remEventId) as { n: number }).n;
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(new Date(Date.parse(remMoved) - 2 * 86400000).toISOString(), playerId);
  await getState(playerId);
  assert.equal(countReminders(), 2, "the moved booking gets a fresh 3-day reminder");
  const remDayBody = (
    db.prepare("SELECT body FROM notifications WHERE player_id = ? AND app = 'calendar' AND calendar_event_id = ? ORDER BY rowid DESC LIMIT 1").get(playerId, remEventId) as { body: string }
  ).body;
  assert.match(remDayBody, /2026-02-05 at 2:00 PM/, "the fresh reminder names the new slot");
  assert.match(remDayBody, /About 45 min/, "the fresh reminder names the new length");
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(new Date(Date.parse(remMoved) - 2 * 3600000).toISOString(), playerId);
  await getState(playerId);
  assert.equal(countReminders(), 3, "the moved booking gets a fresh 3-hour reminder");
  const remCancel = domain.cancelCalendarEvent(playerId, remNotice!.calendar_event_id);
  assert.match(remCancel.message, /Cancelled/, "the booking cancels from the reminder");
  state = await getState(playerId);
  assert.equal(state.calendar.find((e: any) => e.id === remEventId)!.status, "cancelled", "the Calendar shows the cancelled booking");

  // 41. Dynamic DealRoom contracts need a staff quota, more staff means more
  // contracts at once, and bought businesses show their own income.
  const dealsId = createCharacter("npc-deals-check-key-5678", {
    playerName: "Deals Check",
    password: "secret123",
    firstName: "Ada",
    surname: "Obi",
    age: 30,
    face: "Round",
    skinTone: "brown",
    hair: "Short",
    attire: "Smart casual",
    background: "family-business",
    personality: "bold",
    path: "founder",
    allocation: { leadership: 4, negotiation: 4 },
  } as never);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-03-01T10:00:00.000Z", dealsId);
  const dealsPersonal = db
    .prepare("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'")
    .get(dealsId) as { id: string };
  const dealsCredit = (amount: number) =>
    postTransaction({
      playerId: dealsId,
      accountId: dealsPersonal.id,
      amount,
      type: "test_credit",
      description: "Test credit",
      reference: `deals-test-${Math.random().toString(36).slice(2)}`,
      timestamp: "2026-03-01T10:00:00.000Z",
    });
  dealsCredit(4_000_000);
  let dealState = await getState(dealsId);
  const ownDeals = dealState.deals;
  assert.equal(ownDeals.workType, "professional-services", "DealRoom shows jobs for the company's own work type");
  assert.equal(ownDeals.ownType, true, "the default board is the company's own type");
  assert.ok(ownDeals.totalJobs >= 100, "each work type window carries about 100 jobs");
  assert.ok(ownDeals.openJobs > 0 && ownDeals.openJobs < ownDeals.totalJobs, "jobs are already taken as the window moves on");
  assert.ok(ownDeals.offers.every((o: any) => o.workType === "professional-services"), "every offer matches the company's work type");
  const sectorNames = dealState.departments.map((d: any) => d.name);
  assert.ok(sectorNames.includes("Consulting") && sectorNames.includes("Accounting"), "a professional services company has its sector departments");
  assert.ok(
    ownDeals.offers.every((o: any) => o.requirements.every((r: any) => sectorNames.includes(r.department))),
    "offer departments belong to the sector",
  );
  assert.ok(ownDeals.offers.some((o: any) => /tax filing|bookkeeping|internal audit/i.test(o.name)), "the offers reflect the company's exact work");
  assert.ok(
    ownDeals.offers.some((o: any) => o.missing.length > 0),
    "a job without enough staff shows a shortfall before the player signs it",
  );
  const cleaningBoard = domain.dealOffersFor(dealsId, "2026-03-01T10:00:00.000Z", "cleaning");
  assert.ok(cleaningBoard.offers.length > 0, "the DealRoom filter loads jobs for another work type");
  assert.ok(cleaningBoard.offers.every((o: any) => o.workType === "cleaning"), "the filter board holds only that work type");
  assert.ok(
    cleaningBoard.offers.some((o: any) => /office deep cleaning|window cleaning|post-construction site cleaning/i.test(o.name)),
    "a cleaning agency sees cleaning jobs",
  );
  assert.equal(cleaningBoard.ownType, false, "another work type board is read only");
  let wrongTypeErr = "";
  try {
    domain.pursueDeal(dealsId, cleaningBoard.offers[0].id);
  } catch (e) {
    wrongTypeErr = (e as Error).message;
  }
  assert.match(wrongTypeErr, /Cleaning agency companies/, "a company cannot take a job from another work type");
  const bestOffer = ownDeals.offers[0];
  const dealsCompanyAccount = db
    .prepare("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'company' LIMIT 1")
    .get(dealsId) as { id: string };
  postTransaction({
    playerId: dealsId,
    accountId: dealsCompanyAccount.id,
    amount: 2_000_000,
    type: "test_credit",
    description: "Test credit",
    reference: `deals-company-test-${Math.random().toString(36).slice(2)}`,
    timestamp: "2026-03-01T10:00:00.000Z",
  });
  dealState = await getState(dealsId);
  const singleOffers = dealState.deals.offers.filter((o: any) => o.requirements.length === 1 && o.requirements[0].heads === 1);
  const countByDept = new Map<string, number>();
  for (const offer of singleOffers) {
    const dept = offer.requirements[0].department;
    countByDept.set(dept, (countByDept.get(dept) ?? 0) + 1);
  }
  const targetDept = [...countByDept.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const deptOffers = singleOffers.filter((o: any) => o.requirements[0].department === targetDept);
  assert.ok(deptOffers.length >= 3, "the window has several jobs for the same department");
  domain.hireCompanyStaff(dealsId, targetDept);
  domain.hireCompanyStaff(dealsId, targetDept);
  const firstDeal = domain.pursueDeal(dealsId, deptOffers[0].id);
  assert.match(firstDeal.message, /Contract started/, "a job starts after hiring the staff it needs");
  const secondDeal = domain.pursueDeal(dealsId, deptOffers[1].id);
  assert.match(secondDeal.message, /Contract started/, "a second job starts with second hired staff");
  dealState = secondDeal.state;
  assert.equal(dealState.projects.filter((p: any) => p.status === "active").length, 2, "two contracts run at the same time with enough staff");
  assert.ok(
    dealState.projects.some((p: any) => p.requirements?.[0]?.department === targetDept),
    "the running contract keeps its staff quota",
  );
  let quotaErr = "";
  try {
    domain.pursueDeal(dealsId, deptOffers[2].id);
  } catch (e) {
    quotaErr = (e as Error).message;
  }
  assert.match(quotaErr, /Not enough free staff/, "staff already on a contract cannot cover a second one");
  assert.equal(new Set(dealState.deals.offers.map((o: any) => o.id)).size, dealState.deals.offers.length, "offers are unique");
  const firstOfferIds = dealState.deals.offers.map((o: any) => o.id).join(",");
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-03-02T22:00:00.000Z", dealsId);
  const laterDeals = await getState(dealsId);
  assert.ok(laterDeals.deals.openJobs < ownDeals.openJobs, "the open job list shrinks as other firms take jobs");
  assert.ok(!laterDeals.deals.offers.some((o: any) => o.id === bestOffer.id), "the most lucrative job is taken first");
  assert.ok(!laterDeals.deals.offers.some((o: any) => o.profit > bestOffer.profit), "jobs left are less lucrative than the taken top job");
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-03-04T10:00:00.000Z", dealsId);
  dealState = await getState(dealsId);
  assert.notEqual(dealState.deals.offers.map((o: any) => o.id).join(","), firstOfferIds, "DealRoom offers refresh in a new window");
  dealsCredit(3_000_000);
  const walletBefore = Number(
    (db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE player_id = ? AND account_id = ? AND status = 'posted'").get(dealsId, dealsPersonal.id) as { total: number }).total,
  );
  const bought = business.buyBoughtBusiness(dealsId, "biz-corner-shop");
  assert.match(bought.message, /yours/, "a business can be bought from the market");
  dealState = await getState(dealsId);
  assert.equal(dealState.boughtBusinesses.owned.length, 1, "the bought business is in the business app");
  assert.equal(dealState.boughtBusinesses.owned[0].mode, "owner", "a bought business starts owner-run");
  const boughtId = dealState.boughtBusinesses.owned[0].id;
  const walletAfterBuy = Number(
    (db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE player_id = ? AND account_id = ? AND status = 'posted'").get(dealsId, dealsPersonal.id) as { total: number }).total,
  );
  assert.equal(walletAfterBuy, walletBefore - 1_800_000, "the purchase price leaves the wallet");
  // Day 5 without a shift pays 60% of the profit.
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-04-04T10:00:00.000Z", dealsId);
  domain.advanceTime(dealsId, 1);
  dealState = await getState(dealsId);
  assert.equal(dealState.boughtBusinesses.owned[0].total_income, 78_000, "owner mode without a shift pays 60% of the profit");
  assert.equal(
    dealState.boughtBusinesses.totalIncome,
    78_000,
    "the business app totals money from bought businesses",
  );
  const incomeTx = db
    .prepare("SELECT amount, type, description FROM transactions WHERE player_id = ? AND type = 'bought_business_income' ORDER BY timestamp DESC LIMIT 1")
    .get(dealsId) as { amount: number; type: string; description: string } | undefined;
  assert.ok(incomeTx, "bought business income is its own transaction type");
  assert.match(incomeTx!.description, /Bought business profit - Corner shop/, "the income names the bought business");
  // A 2-hour shift unlocks the full profit for the month.
  assert.match(business.workBoughtBusiness(dealsId, boughtId).message, /worked 2 hours/, "the owner can work a shift");
  dealState = await getState(dealsId);
  assert.equal(dealState.boughtBusinesses.owned[0].workedThisPeriod, true, "the shift marks the month as worked");
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-05-04T10:00:00.000Z", dealsId);
  domain.advanceTime(dealsId, 1);
  dealState = await getState(dealsId);
  assert.equal(dealState.boughtBusinesses.owned[0].total_income, 78_000 + 130_000, "a worked month pays the full profit");
  // A manager runs it, so the next month pays without work.
  const managerMode = business.setBoughtBusinessMode(dealsId, boughtId, "manager");
  assert.match(managerMode.message, /manages/, "a manager can be hired for a bought business");
  dealState = await getState(dealsId);
  assert.equal(dealState.boughtBusinesses.owned[0].mode, "manager", "manager mode is saved");
  assert.ok(dealState.boughtBusinesses.owned[0].manager_name, "the manager has a name");
  assert.equal(dealState.boughtBusinesses.owned[0].monthlyProfit, 40_000, "manager mode shows the profit after the manager salary");
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-06-04T10:00:00.000Z", dealsId);
  domain.advanceTime(dealsId, 1);
  dealState = await getState(dealsId);
  assert.equal(dealState.boughtBusinesses.owned[0].total_income, 78_000 + 130_000 + 40_000, "manager mode pays every month with no work");
  // Hired company staff cover the monthly shift, so the owner gets full profit with no shift.
  const freeBefore = business.freeCompanyStaff(dealsId);
  const staffDept = freeBefore
    .filter((s: any) => s.department !== "Secretary")
    .sort((a: any, b: any) => b.free - a.free)[0];
  assert.ok(staffDept && staffDept.free >= 1, "hired company staff are free to cover a bought business");
  const staffMode = business.setBoughtBusinessMode(dealsId, boughtId, "staff");
  assert.match(staffMode.message, /cover the shift/, "hired staff can cover the monthly shift");
  dealState = await getState(dealsId);
  assert.equal(dealState.boughtBusinesses.owned[0].mode, "staff", "staff cover mode is saved");
  assert.equal(dealState.boughtBusinesses.owned[0].staff_department, staffDept.department, "the business names the department that covers it");
  assert.equal(dealState.boughtBusinesses.owned[0].monthlyProfit, 130_000, "staff cover unlocks the full profit");
  assert.equal(dealState.boughtBusinesses.owned[0].workedThisPeriod, true, "the player does not need to work a shift");
  assert.equal(dealState.boughtBusinesses.companyName, "Obi Ventures", "the business app names the company that lends staff");
  const freeAfter = business.freeCompanyStaff(dealsId);
  assert.equal(
    freeAfter.find((s: any) => s.department === staffDept.department)?.free ?? 0,
    staffDept.free - 1,
    "the staff member covering the business is no longer free for contracts",
  );
  assert.match(business.workBoughtBusiness(dealsId, boughtId).message, /cover the shift/, "the owner is not asked to work a shift");
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run("2026-07-04T10:00:00.000Z", dealsId);
  domain.advanceTime(dealsId, 1);
  dealState = await getState(dealsId);
  assert.equal(
    dealState.boughtBusinesses.owned[0].total_income,
    78_000 + 130_000 + 40_000 + 130_000,
    "staff cover pays the full profit with no owner shift",
  );
  // A manager takes over again: the staff member returns to the company.
  business.setBoughtBusinessMode(dealsId, boughtId, "manager");
  const freeManager = business.freeCompanyStaff(dealsId);
  assert.equal(
    freeManager.find((s: any) => s.department === staffDept.department)?.free ?? 0,
    staffDept.free,
    "the staff member returns to the company when a manager takes over",
  );

  // 42. Romance rewire: single start, hidden dating, the 3-month gate, Kemi's
  // push, the ring cost, the wedding day, missing-you, the money rule, other
  // women marrying with longer advances, and the one intimacy gate.
  let bachelorCount = 0;
  const makeBachelor = (key: string, firstName: string) =>
    createCharacter(key, {
      playerName: `B${++bachelorCount} ${firstName}`.slice(0, 30),
      password: "secret123",
      firstName,
      surname: "Ojo",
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
  const morning = "2026-01-05T12:00:00.000Z";
  const romanceId = makeBachelor("romance-check-key-1234", "Dayo");
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(morning, new Date().toISOString(), romanceId);
  db.prepare("UPDATE relationships SET last_npc_message_at = ? WHERE player_id = ?").run(morning, romanceId);
  let rs = await getState(romanceId);
  assert.equal(rs.character.marital_status, "Single", "the romance save starts single");
  assert.equal(rs.romance?.candidates.find((c: any) => c.npc_id === "npc-kemi")?.wish, 85, "Kemi has the highest wish for marriage");
  assert.equal(rs.romance?.candidates.find((c: any) => c.npc_id === "npc-bisi")?.wish, 40, "Bisi is in less of a hurry");
  assert.ok(
    (rs.romance?.candidates.find((c: any) => c.npc_id === "npc-friend-yetunde")?.wish ?? 0) > 40,
    "Yetunde is open to marriage but behind Kemi",
  );

  // Ask out: hidden dating lets the player see Kemi and Bisi at the same time.
  romance.askOut(romanceId, "npc-kemi", morning);
  romance.askOut(romanceId, "npc-bisi", morning);
  rs = await getState(romanceId);
  assert.equal(rs.romance?.candidates.find((c: any) => c.npc_id === "npc-kemi")?.stage, "dating", "Kemi says yes to a date");
  assert.equal(rs.romance?.candidates.find((c: any) => c.npc_id === "npc-bisi")?.stage, "dating", "a second hidden date is allowed");
  assert.throws(
    () => romance.propose(romanceId, "npc-kemi", "2026-01-20T12:00:00.000Z"),
    /three game months/,
    "no proposal before the three-month gate",
  );

  // After three game months Kemi proposes herself. Saying yes costs the ring.
  const gateDay = "2026-04-06T10:00:00.000Z";
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(gateDay, new Date().toISOString(), romanceId);
  romance.tickRomance(romanceId, gateDay);
  rs = await getState(romanceId);
  assert.equal(rs.romance?.gateOpen, true, "the gate is open after three game months");
  assert.equal(
    rs.romance?.candidates.find((c: any) => c.npc_id === "npc-kemi")?.proposedByHer,
    true,
    "Kemi proposes to the player herself after the gate",
  );
  const rPersonal = db.prepare("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'").get(romanceId) as { id: string };
  const rWallet = () =>
    Number(
      (db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE player_id = ? AND account_id = ? AND status = 'posted'").get(romanceId, rPersonal.id) as { total: number }).total,
    );
  const beforeRing = rWallet();
  const accepted = romance.answerProposal(romanceId, "npc-kemi", true, gateDay);
  assert.match(accepted.message, /engaged/i, "saying yes to Kemi makes an engagement");
  assert.equal(rWallet(), beforeRing - romance.RING_COST, "the small ring cost leaves the wallet once");
  rs = await getState(romanceId);
  assert.equal(rs.romance?.fiance?.name, "Kemi Okonkwo", "Kemi is now the fiancee");
  const bisiAfterEngage = db.prepare("SELECT stage FROM courtships WHERE player_id = ? AND npc_id = 'npc-bisi'").get(romanceId) as { stage: string };
  assert.equal(bisiAfterEngage.stage, "friend", "an accepted proposal ends the other dating track");
  assert.equal(rs.romance?.candidates.find((c: any) => c.npc_id === "npc-bisi"), undefined, "a childhood friend below 65 affection drops off the romance chart");

  // Plan the wedding: it lands in the Calendar, and the wedding day marries them.
  romance.planWedding(romanceId, "gracefield-community-church", 3, gateDay);
  rs = await getState(romanceId);
  const weddingEvent = rs.calendar.find((e: any) => e.source_id === `romance-wedding-${romanceId}`);
  assert.ok(weddingEvent && weddingEvent.type === "booking" && /Wedding with Kemi/.test(String(weddingEvent.title)), "the wedding is booked in the Calendar");
  assert.match(String(weddingEvent?.detail), /Gracefield Community Church/, "the Calendar names the wedding venue");
  domain.advanceTime(romanceId, 4);
  rs = await getState(romanceId);
  assert.equal(rs.character.marital_status, "Married", "the wedding day marries the player");
  assert.equal(rs.romance?.married, true, "the romance view shows the marriage");
  assert.equal(rs.romance?.spouse?.name, "Kemi Okonkwo", "the wife role moved to Kemi by the wedding");
  assert.equal(rs.family?.spouse?.name, "Kemi Okonkwo", "the family page reads Kemi as the spouse");
  assert.equal(rs.relationships.find((r: any) => r.npc_id === "npc-kemi")?.kind, "spouse", "the relationship tie becomes spouse");
  assert.equal(
    Number((db.prepare("SELECT COUNT(*) AS n FROM kemi_accounts WHERE player_id = ?").get(romanceId) as { n: number }).n),
    1,
    "the spouse account opens on marriage",
  );
  assert.ok(
    Number((db.prepare("SELECT COUNT(*) AS n FROM family_pregnancies WHERE player_id = ?").get(romanceId) as { n: number }).n) >= 1,
    "the family plan starts after the wedding",
  );

  // Missing you: an ignored spouse loses affection after too long.
  const afterWedding = String(rs.save.now);
  romance.touchRomance(romanceId, "npc-kemi", afterWedding);
  const affBeforeMiss = Number((db.prepare("SELECT affection FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(romanceId) as { affection: number }).affection);
  const missNow = new Date(Date.parse(afterWedding) + 5 * 86400000).toISOString();
  romance.tickRomance(romanceId, missNow);
  const affAfterMiss = Number((db.prepare("SELECT affection FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(romanceId) as { affection: number }).affection);
  assert.ok(affAfterMiss < affBeforeMiss, "affection drops when the spouse is ignored for days");

  // Cash flaunting does not raise an old friend's feelings. Sweet talk does.
  const eve = `${missNow.slice(0, 10)}T19:00:00.000Z`;
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(eve, new Date().toISOString(), romanceId);
  db.prepare("UPDATE relationships SET last_npc_message_at = ? WHERE player_id = ?").run(eve, romanceId);
  const affBase = Number((db.prepare("SELECT affection FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(romanceId) as { affection: number }).affection);
  nextAi = {
    dialogue: "You know money does not move me.",
    intent: "inform",
    suggested_action: null,
    relationship_delta: { trust: 5, respect: 2, loyalty: 1, affection: 6, fear: 0, rivalry: 0 },
  };
  await sendMessage(romanceId, "npc-kemi", "I want to flash cash and buy you designer gifts.");
  const affAfterFlaunt = Number((db.prepare("SELECT affection FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(romanceId) as { affection: number }).affection);
  assert.ok(affAfterFlaunt <= affBase, "cash flaunting does not raise an old friend's affection");
  nextAi = {
    dialogue: "I loved that quiet evening too.",
    intent: "inform",
    suggested_action: null,
    relationship_delta: { trust: 1, respect: 0, loyalty: 0, affection: 3, fear: 0, rivalry: 0 },
  };
  await sendMessage(romanceId, "npc-kemi", "I loved our quiet evening together. Tell me how you felt.");
  const affAfterSweet = Number((db.prepare("SELECT affection FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(romanceId) as { affection: number }).affection);
  assert.ok(affAfterSweet > affAfterFlaunt, "sweet talk and shared moments still raise affection");
  db.prepare("UPDATE relationships SET trust = 70 WHERE player_id = ? AND npc_id = 'npc-kemi'").run(romanceId);
  transferToPerson(romanceId, accountNumberFor("npc-kemi"), 5000);
  assert.equal(
    Number((db.prepare("SELECT trust FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(romanceId) as { trust: number }).trust),
    70,
    "a cash transfer does not raise an old friend's trust",
  );

  // Bisi can say yes at the gate. Another woman needs longer, steadier advances.
  const bisiId = makeBachelor("romance-check-key-5678", "Kunle");
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(morning, new Date().toISOString(), bisiId);
  romance.askOut(bisiId, "npc-bisi", morning);
  db.prepare("UPDATE relationships SET trust = 80, respect = 80, affection = 80 WHERE player_id = ? AND npc_id = 'npc-adaeze'").run(bisiId);
  romance.askOut(bisiId, "npc-adaeze", morning);
  const gateNoon = "2026-04-06T12:00:00.000Z";
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(gateNoon, new Date().toISOString(), bisiId);
  assert.throws(
    () => romance.propose(bisiId, "npc-adaeze", gateNoon),
    /at least 120 days/,
    "another woman needs longer advances than the three friends",
  );
  const bisiYes = romance.propose(bisiId, "npc-bisi", gateNoon);
  assert.match(bisiYes.message, /engaged/i, "Bisi can say yes at the three-month gate");

  // A fourth player marries another woman (Adaeze) after her longer path.
  const adaezeId = makeBachelor("romance-check-key-9012", "Segun");
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(morning, new Date().toISOString(), adaezeId);
  db.prepare("UPDATE relationships SET trust = 80, respect = 80, affection = 80 WHERE player_id = ? AND npc_id = 'npc-adaeze'").run(adaezeId);
  romance.askOut(adaezeId, "npc-adaeze", morning);
  const longDay = "2026-05-20T12:00:00.000Z";
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(longDay, new Date().toISOString(), adaezeId);
  const adaezeYes = romance.propose(adaezeId, "npc-adaeze", longDay);
  assert.match(adaezeYes.message, /engaged/i, "another woman can say yes after 120 days of dating");
  romance.planWedding(adaezeId, "civic-square", 2, longDay);
  domain.advanceTime(adaezeId, 3);
  const adaezeState = await getState(adaezeId);
  assert.equal(adaezeState.romance?.spouse?.name, "Adaeze Nwosu", "whoever marries takes the wife role");
  assert.equal(adaezeState.family?.spouse?.name, "Adaeze Nwosu", "the family page follows the new wife");
  assert.equal(adaezeState.relationships.find((r: any) => r.npc_id === "npc-kemi")?.kind, "friend", "Kemi stays a friend when another woman marries");

  // One intimacy gate: friends flirt only, dating can kiss at 60, intimacy at 70
  // and at home, and the third trimester pauses it.
  const intId = makeBachelor("romance-check-key-3456", "Tobi");
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(morning, new Date().toISOString(), intId);
  const flirt = romance.intimacyCheck(intId, "npc-bisi", "flirt", "Flirt with Bisi", morning, "ogene-villa");
  assert.equal(flirt.allowed, true, "friends may flirt");
  assert.equal(romance.intimacyCheck(intId, "npc-bisi", "kiss", "Kiss Bisi", morning, "ogene-villa").allowed, false, "friends may not kiss");
  assert.equal(romance.intimacyCheck(intId, "npc-bisi", "tango", "Tango with Bisi", morning, "ogene-villa").allowed, false, "friends may not tango");
  db.prepare("DELETE FROM courtships WHERE player_id = ? AND npc_id = 'npc-bisi'").run(intId);
  db.prepare("UPDATE relationships SET kind = 'partner', affection = 60 WHERE player_id = ? AND npc_id = 'npc-bisi'").run(intId);
  romance.ensureCourtships(intId);
  assert.equal(romance.intimacyCheck(intId, "npc-bisi", "kiss", "Kiss Bisi", morning, "ogene-villa").allowed, true, "dating at affection 60 may kiss");
  db.prepare("UPDATE relationships SET affection = 55 WHERE player_id = ? AND npc_id = 'npc-bisi'").run(intId);
  assert.equal(romance.intimacyCheck(intId, "npc-bisi", "kiss", "Kiss Bisi", morning, "ogene-villa").allowed, false, "dating below affection 60 may not kiss");
  db.prepare("UPDATE relationships SET affection = 70 WHERE player_id = ? AND npc_id = 'npc-bisi'").run(intId);
  db.prepare("DELETE FROM tango_memory WHERE player_id = ?").run(intId);
  assert.equal(romance.intimacyCheck(intId, "npc-bisi", "tango", "Tango with Bisi", morning, "ogene-villa").allowed, true, "dating at affection 70 may tango at home");
  assert.equal(romance.intimacyCheck(intId, "npc-bisi", "tango", "Tango with Bisi", morning, "old-town-market").allowed, false, "tango is blocked in public");
  db.prepare(
    "INSERT INTO family_pregnancies (id, player_id, mother_id, father_id, household_id, stage, number, created_at) VALUES ('intim-third-check', ?, 'npc-bisi', 'player', NULL, 'third', 1, ?)",
  ).run(intId, morning);
  assert.equal(romance.intimacyCheck(intId, "npc-bisi", "kiss", "Kiss Bisi", morning, "ogene-villa").allowed, false, "the third trimester pauses intimacy");

  // 43. Extended romance: attached women and compromise, rings, rejection
  // aftermath, the Kemi rival, wedding details and ceremony, honeymoon, date
  // nights, anniversaries, pregnancy reveal and in-law visits.
  const attachedId = makeBachelor("romance-check-key-7890", "Femi");
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(morning, new Date().toISOString(), attachedId);
  let attachedState = await getState(attachedId);
  assert.deepEqual(
    (attachedState.romance?.candidates ?? []).map((c: any) => c.npc_id).sort(),
    ["npc-bisi", "npc-friend-yetunde", "npc-kemi"],
    "romance starts with the three close friends only",
  );
  db.prepare("UPDATE relationships SET affection = 65 WHERE player_id = ? AND npc_id IN ('npc-zainab','npc-adaeze')").run(attachedId);
  attachedState = await getState(attachedId);
  const zainab = attachedState.romance?.candidates.find((c: any) => c.npc_id === "npc-zainab");
  assert.ok(zainab, "a woman enters the romance list at affection 65")
  assert.equal(zainab?.availability, "attached-closed", "Zainab is engaged and not available");
  assert.equal(zainab?.partnerName, "Tunde Bakare", "an attached woman shows her partner");
  assert.equal(zainab?.canAskOut, false, "an engaged woman cannot be asked out");
  assert.match(String(zainab?.askReason), /engaged to Tunde Bakare/, "the reason names her partner");
  const adaezeCand = attachedState.romance?.candidates.find((c: any) => c.npc_id === "npc-adaeze");
  assert.equal(adaezeCand?.availability, "attached-open", "Adaeze can compromise");
  assert.match(String(adaezeCand?.askReason), /can compromise/, "compromise needs deep trust");
  for (const singleId of ["npc-kemi", "npc-bisi", "npc-friend-yetunde"]) {
    assert.equal(
      attachedState.romance?.candidates.find((c: any) => c.npc_id === singleId)?.availability,
      "single",
      `${singleId} starts single`,
    );
  }
  assert.throws(() => romance.askOut(attachedId, "npc-zainab", morning), /engaged to Tunde Bakare/, "a closed attached woman refuses a date");
  db.prepare("UPDATE relationships SET trust = 70, respect = 70, affection = 70 WHERE player_id = ? AND npc_id = 'npc-ngozi'").run(attachedId);
  const ngoziYes = romance.askOut(attachedId, "npc-ngozi", morning);
  assert.match(ngoziYes.message, /keep it quiet/, "a compromising woman dates in secret");
  attachedState = await getState(attachedId);
  assert.equal(attachedState.romance?.candidates.find((c: any) => c.npc_id === "npc-ngozi")?.stage, "dating", "Ngozi is dating on the quiet");
  const compromiseDay = "2026-05-20T12:00:00.000Z";
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(compromiseDay, new Date().toISOString(), attachedId);
  assert.throws(
    () => romance.propose(attachedId, "npc-ngozi", compromiseDay),
    /will not marry you while that is true/,
    "she stays with her partner until she trusts you fully",
  );
  db.prepare("UPDATE relationships SET trust = 80, respect = 80, affection = 85 WHERE player_id = ? AND npc_id = 'npc-ngozi'").run(attachedId);
  attachedState = await getState(attachedId);
  assert.equal(
    attachedState.romance?.candidates.find((c: any) => c.npc_id === "npc-ngozi")?.canPropose,
    true,
    "she can be proposed to once the bars are met",
  );
  const ngoziEngaged = romance.propose(attachedId, "npc-ngozi", compromiseDay);
  assert.match(ngoziEngaged.message, /engaged/i, "she says yes after choosing the player");
  assert.ok(
    db.prepare("SELECT partner_left_at FROM courtships WHERE player_id = ? AND npc_id = 'npc-ngozi'").get(attachedId)?.partner_left_at,
    "she left her old partner for the player",
  );
  attachedState = await getState(attachedId);
  assert.equal(
    attachedState.romance?.candidates.find((c: any) => c.npc_id === "npc-ngozi")?.availability,
    "chosen",
    "the view shows she chose the player",
  );

  // Ring shopping: the chosen ring sets the price and shows in the ceremony.
  const ringPlayer = makeBachelor("romance-check-key-2468", "Kola");
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(morning, new Date().toISOString(), ringPlayer);
  db.prepare("UPDATE relationships SET trust = 80, respect = 80, affection = 80 WHERE player_id = ? AND npc_id = 'npc-bisi'").run(ringPlayer);
  romance.askOut(ringPlayer, "npc-bisi", morning);
  const ringDay = "2026-04-06T12:00:00.000Z";
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(ringDay, new Date().toISOString(), ringPlayer);
  const ringWallet = () =>
    Number(
      (db
        .prepare(
          "SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE player_id = ? AND status = 'posted' AND account_id = (SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal')",
        )
        .get(ringPlayer, ringPlayer) as { total: number }).total,
    );
  const beforeClassic = ringWallet();
  const classicNow = romance.propose(ringPlayer, "npc-bisi", ringDay, "classic");
  assert.match(classicNow.message, /engaged/i, "a better ring still closes the engagement");
  assert.equal(beforeClassic - ringWallet(), 250_000, "the classic solitaire costs its own price");
  const ringRow = db.prepare("SELECT ring_id, ring_paid FROM courtships WHERE player_id = ? AND npc_id = 'npc-bisi'").get(ringPlayer) as {
    ring_id: string;
    ring_paid: number;
  };
  assert.equal(ringRow.ring_id, "classic", "the chosen ring is saved");
  assert.equal(ringRow.ring_paid, 250_000, "the classic ring price is recorded");

  // Rejection aftermath: a "not yet" hurts, starts a cooldown and a rival.
  const rejId = makeBachelor("romance-check-key-1357", "Bola");
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(morning, new Date().toISOString(), rejId);
  db.prepare("UPDATE relationships SET trust = 80, respect = 80, affection = 80 WHERE player_id = ? AND npc_id = 'npc-kemi'").run(rejId);
  romance.askOut(rejId, "npc-kemi", morning);
  const rejGate = "2026-04-06T10:00:00.000Z";
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(rejGate, new Date().toISOString(), rejId);
  romance.tickRomance(rejId, rejGate);
  let rejState = await getState(rejId);
  assert.equal(
    rejState.romance?.candidates.find((c: any) => c.npc_id === "npc-kemi")?.proposedByHer,
    true,
    "Kemi proposes at the gate",
  );
  const notYet = romance.answerProposal(rejId, "npc-kemi", false, rejGate);
  assert.match(notYet.message, /not yet/i, "the player can say not yet");
  rejState = await getState(rejId);
  const kemiRej = rejState.romance?.candidates.find((c: any) => c.npc_id === "npc-kemi");
  assert.equal(kemiRej?.recentlyRejected, true, "the rejection is remembered");
  assert.match(String(kemiRej?.proposeReason), /needs time after you said not yet/, "she needs time before another proposal");
  assert.ok(kemiRej?.rivalName, "a rival suitor appears after a not-yet answer");
  assert.equal(kemiRej?.rivalDaysLeft, 21, "the rival gives 21 game days");
  assert.throws(
    () => romance.propose(rejId, "npc-kemi", "2026-04-10T10:00:00.000Z"),
    /needs time after you said not yet/,
    "no proposal during the cooling period",
  );
  const winDay = "2026-04-17T10:00:00.000Z";
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(winDay, new Date().toISOString(), rejId);
  const winBack = romance.propose(rejId, "npc-kemi", winDay);
  assert.match(winBack.message, /engaged/i, "the player can win Kemi back before the rival does");
  const rivalCleared = db.prepare("SELECT rival_at, rival_accepted_at FROM courtships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(rejId) as {
    rival_at: string | null;
    rival_accepted_at: string | null;
  };
  assert.equal(rivalCleared.rival_at, null, "an engagement ends the rival threat");

  // A stalled courtship lets the rival win Kemi.
  const rivalId = makeBachelor("romance-check-key-8642", "Uche");
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(morning, new Date().toISOString(), rivalId);
  db.prepare("UPDATE relationships SET trust = 80, respect = 80, affection = 80 WHERE player_id = ? AND npc_id = 'npc-kemi'").run(rivalId);
  romance.askOut(rivalId, "npc-kemi", morning);
  const stallDay = "2026-04-21T10:00:00.000Z";
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(stallDay, new Date().toISOString(), rivalId);
  romance.tickRomance(rivalId, stallDay);
  let rivalState = await getState(rivalId);
  let kemiRival = rivalState.romance?.candidates.find((c: any) => c.npc_id === "npc-kemi");
  assert.ok(kemiRival?.rivalName, "a rival appears when the player stalls after the gate");
  assert.equal(kemiRival?.rivalDaysLeft, 21, "the rival countdown starts at 21 days");
  const tooLate = new Date(Date.parse(stallDay) + 22 * 86400000).toISOString();
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(tooLate, new Date().toISOString(), rivalId);
  romance.tickRomance(rivalId, tooLate);
  rivalState = await getState(rivalId);
  kemiRival = rivalState.romance?.candidates.find((c: any) => c.npc_id === "npc-kemi");
  assert.equal(kemiRival, undefined, "Kemi drops off the romance chart after the heartbreak");
  const kemiAfterRival = db.prepare("SELECT stage, rival_accepted_at FROM courtships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(rivalId) as { stage: string; rival_accepted_at: string | null };
  assert.equal(kemiAfterRival.stage, "friend", "Kemi is no longer dating the player");
  assert.ok(kemiAfterRival.rival_accepted_at, "Kemi moved on after the countdown");
  assert.match(String((db.prepare("SELECT summary FROM relationships WHERE player_id = ? AND npc_id = 'npc-kemi'").get(rivalId) as { summary: string }).summary), /chose .* over you/i, "her reason names the rival");
  assert.ok(
    String(rivalState.relationships.find((r: any) => r.npc_id === "npc-kemi")?.summary).includes("She chose"),
    "the relationship shows she chose the rival",
  );

  // Wedding planner, ceremony beats, guest RSVPs, Kemi's cold moment, the
  // honeymoon, date nights, anniversaries, the pregnancy reveal and in-laws.
  const wedId = makeBachelor("romance-check-key-1122", "Jide");
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(morning, new Date().toISOString(), wedId);
  db.prepare("UPDATE relationships SET trust = 85, respect = 80, affection = 85 WHERE player_id = ? AND npc_id = 'npc-friend-yetunde'").run(wedId);
  romance.askOut(wedId, "npc-friend-yetunde", morning);
  db.prepare(
    "INSERT INTO memories (id, player_id, npc_id, event_id, memory_type, summary, importance, created_at) VALUES ('wed-shared-memory', ?, 'npc-friend-yetunde', NULL, 'romance', ?, 10, ?)",
  ).run(wedId, "You once waited two hours in the rain to walk her home.", morning);
  const wedGate = "2026-04-06T12:00:00.000Z";
  db.prepare("UPDATE saves SET now = ?, last_seen_at = ? WHERE player_id = ?").run(wedGate, new Date().toISOString(), wedId);
  const wedYes = romance.propose(wedId, "npc-friend-yetunde", wedGate, "royal");
  assert.match(wedYes.message, /engaged/i, "Yetunde accepts at the gate with the royal ring");
  romance.planWedding(wedId, "unity-community-park", 5, wedGate, {
    outfit: "traditional",
    vowStyle: "memories",
    guests: ["npc-kemi", "npc-bisi", "npc-zainab", "npc-ngozi"],
    toastNpcId: "npc-bisi",
  });
  let wedState = await getState(wedId);
  const planned = wedState.romance?.wedding;
  assert.equal(planned?.outfit, "traditional", "the outfit is saved");
  assert.equal(planned?.vowStyle, "memories", "the vow style is saved");
  const rsvpOf = (id: string) => planned?.guests.find((g: any) => g.npc_id === id)?.rsvp;
  assert.equal(rsvpOf("npc-kemi"), "no", "Kemi declines a wedding where she is not the bride");
  assert.equal(rsvpOf("npc-bisi"), "yes", "Bisi accepts");
  assert.equal(rsvpOf("npc-zainab"), "yes", "a trusted guest accepts");
  assert.equal(rsvpOf("npc-ngozi"), "maybe", "a distant contact is not sure");
  assert.equal(planned?.toastNpcId, "npc-bisi", "the toast speaker is saved");
  domain.advanceTime(wedId, 6);
  wedState = await getState(wedId);
  assert.equal(wedState.romance?.spouse?.name, "Yetunde Salami", "Yetunde becomes the wife");
  const ceremony = wedState.romance?.wedding.ceremony;
  assert.ok(ceremony, "the wedding day is recorded");
  assert.equal(ceremony?.ring, "Royal diamond set", "the ceremony names the ring");
  assert.equal(ceremony?.outfit, "Traditional agbada", "the ceremony names the outfit");
  assert.match(String(ceremony?.vows), /two hours in the rain/, "the vows echo a shared memory");
  assert.ok(
    ceremony?.witnesses.includes("Bisi Adekunle") && ceremony?.witnesses.includes("Zainab Yusuf"),
    "guests who said yes stand as witnesses",
  );
  assert.ok(
    ceremony?.absent.some((a: any) => a.name === "Kemi Okonkwo" && a.rsvp === "no"),
    "the absent list names Kemi",
  );
  assert.equal(ceremony?.toast?.by, "Bisi Adekunle", "the chosen guest gives the toast");
  const ceremonyText = (ceremony?.lines ?? []).join(" ");
  assert.match(ceremonyText, /exchanged rings/, "the ceremony has the ring exchange");
  assert.match(ceremonyText, /kissed/, "the ceremony has the kiss");
  assert.match(ceremonyText, /signed the marriage register/, "the couple signs the register");
  assert.match(ceremonyText, /moved her things into your flat/, "the spouse moves in that night");
  assert.ok(
    ceremony?.reactions.some((line: string) => /Kemi did not come/.test(line) && /cold/.test(line)),
    "Kemi has a cold moment when she is not the bride",
  );
  assert.ok(
    db.prepare("SELECT id FROM memories WHERE player_id = ? AND npc_id = 'npc-kemi' AND summary LIKE '%heart was cold%' LIMIT 1").get(wedId),
    "Kemi remembers the cold day",
  );
  assert.ok(
    db.prepare("SELECT id FROM notifications WHERE player_id = ? AND title = 'Kemi kept her distance' LIMIT 1").get(wedId),
    "the player hears that Kemi stayed away",
  );
  assert.ok(
    wedState.housing.members.some((m: any) => m.name === "Yetunde Salami"),
    "the spouse is listed in the player's household",
  );

  // Honeymoon booking and the trip itself.
  const wedNow = String(wedState.save.now);
  const wedWallet = () =>
    Number(
      (db
        .prepare(
          "SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE player_id = ? AND status = 'posted' AND account_id = (SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal')",
        )
        .get(wedId, wedId) as { total: number }).total,
    );
  const beforeHoney = wedWallet();
  const honeyBooked = romance.bookHoneymoon(wedId, "cape-town", wedNow);
  assert.match(honeyBooked.message, /Cape Town/, "the honeymoon is booked");
  assert.equal(beforeHoney - wedWallet(), 300_000, "the honeymoon charges its price once");
  wedState = await getState(wedId);
  assert.equal(wedState.romance?.wedding.honeymoon?.name, "Cape Town escape", "the honeymoon shows on the romance card");
  assert.ok(
    wedState.calendar.some((e: any) => e.source_id === `romance-honeymoon-${wedId}` && e.status === "scheduled"),
    "the honeymoon is in the Calendar",
  );
  const affBeforeHoney = Number(
    (db.prepare("SELECT affection FROM relationships WHERE player_id = ? AND npc_id = 'npc-friend-yetunde'").get(wedId) as { affection: number }).affection,
  );
  domain.advanceTime(wedId, 3);
  wedState = await getState(wedId);
  assert.ok(wedState.romance?.wedding.honeymoon?.doneAt, "the honeymoon completes on its day");
  const honeyStory = wedState.romance?.wedding.honeymoon?.story;
  assert.ok(honeyStory, "the honeymoon has a story write-up like the wedding");
  assert.ok((honeyStory?.lines ?? []).length >= 4, "the honeymoon story has several beats");
  assert.match((honeyStory?.lines ?? []).join(" "), /Cape Town/, "the honeymoon story names the destination");
  assert.ok((honeyStory?.reactions ?? []).length >= 2, "friends react to the honeymoon");
  const affAfterHoney = Number(
    (db.prepare("SELECT affection FROM relationships WHERE player_id = ? AND npc_id = 'npc-friend-yetunde'").get(wedId) as { affection: number }).affection,
  );
  assert.ok(affAfterHoney > affBeforeHoney, "the honeymoon brings the couple closer");

  // Date night comes due and leaves a memory.
  const afterHoney = String(wedState.save.now);
  const dateBooked = romance.planDateNight(wedId, "npc-friend-yetunde", "cinema", 2, afterHoney);
  assert.match(dateBooked.message, /Cinema night/, "a date night is booked");
  assert.ok(
    (await getState(wedId)).calendar.some((e: any) => e.source_id === `romance-date-${wedId}-npc-friend-yetunde`),
    "the date night is in the Calendar",
  );
  domain.advanceTime(wedId, 3);
  const dateRow = db.prepare("SELECT status FROM romance_schedule WHERE player_id = ? AND kind = 'date_night' ORDER BY at DESC LIMIT 1").get(wedId) as { status: string };
  assert.equal(dateRow.status, "done", "the date night comes due and happens");
  assert.ok(
    db.prepare("SELECT id FROM memories WHERE player_id = ? AND npc_id = 'npc-friend-yetunde' AND summary LIKE '%cinema night%' LIMIT 1").get(wedId),
    "the date night leaves a memory",
  );

  // Anniversaries: a forgotten one stings, a shared one is celebrated.
  const marriedAt = String(
    (db.prepare("SELECT married_at FROM characters WHERE player_id = ?").get(wedId) as { married_at: string }).married_at,
  );
  const ann1 = new Date(Date.parse(marriedAt) + 30 * 86400000).toISOString();
  const ann1Pre = new Date(Date.parse(ann1) - 2 * 86400000).toISOString();
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(ann1Pre, wedId);
  romance.tickRomance(wedId, ann1Pre);
  assert.ok(
    (await getState(wedId)).calendar.some((e: any) => e.source_id === `romance-anniversary-${wedId}` && e.status === "scheduled"),
    "the anniversary lands in the Calendar ahead of time",
  );
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(ann1, wedId);
  romance.tickRomance(wedId, ann1);
  const ann1Row = db.prepare("SELECT id, status FROM romance_schedule WHERE player_id = ? AND kind = 'anniversary' ORDER BY at ASC LIMIT 1").get(wedId) as {
    id: string;
    status: string;
  };
  assert.equal(ann1Row.status, "due", "the anniversary day is marked due");
  const ann1Next = new Date(Date.parse(ann1) + 86400000).toISOString();
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(ann1Next, wedId);
  romance.tickRomance(wedId, ann1Next);
  assert.equal(
    (db.prepare("SELECT status FROM romance_schedule WHERE id = ?").get(ann1Row.id) as { status: string }).status,
    "missed",
    "a forgotten anniversary is marked missed",
  );
  assert.ok(
    db.prepare("SELECT id FROM notifications WHERE player_id = ? AND title = 'You missed your anniversary' LIMIT 1").get(wedId),
    "the player is told about the missed anniversary",
  );
  const ann2 = new Date(Date.parse(marriedAt) + 60 * 86400000).toISOString();
  const ann2Pre = new Date(Date.parse(ann2) - 2 * 86400000).toISOString();
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(ann2Pre, wedId);
  romance.tickRomance(wedId, ann2Pre);
  const ann2Row = db.prepare("SELECT id FROM romance_schedule WHERE player_id = ? AND kind = 'anniversary' AND status = 'scheduled' ORDER BY at DESC LIMIT 1").get(wedId) as {
    id: string;
  } | undefined;
  assert.ok(ann2Row, "the next anniversary is scheduled");
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(ann2, wedId);
  romance.tickRomance(wedId, ann2);
  romance.touchRomance(wedId, "npc-friend-yetunde", ann2);
  assert.equal(
    (db.prepare("SELECT status FROM romance_schedule WHERE id = ?").get(ann2Row!.id) as { status: string }).status,
    "celebrated",
    "time together on the day celebrates the anniversary",
  );
  assert.ok(
    db.prepare("SELECT id FROM notifications WHERE player_id = ? AND title = 'Anniversary celebrated' LIMIT 1").get(wedId),
    "the player hears the anniversary went well",
  );

  // Pregnancy reveal and in-law visits.
  const revealNow = ann2;
  db.prepare(
    "UPDATE family_pregnancies SET stage = 'confirmed', conceived_at = ?, due_at = ?, reveal_at = NULL WHERE player_id = ? AND number = 1",
  ).run(
    new Date(Date.parse(revealNow) - 30 * 86400000).toISOString(),
    new Date(Date.parse(revealNow) + 250 * 86400000).toISOString(),
    wedId,
  );
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(revealNow, wedId);
  romance.tickRomance(wedId, revealNow);
  assert.ok(
    db.prepare("SELECT reveal_at FROM family_pregnancies WHERE player_id = ? AND number = 1").get(wedId)?.reveal_at,
    "the pregnancy is revealed once",
  );
  assert.ok(
    db.prepare("SELECT id FROM notifications WHERE player_id = ? AND title = 'We are having a baby' LIMIT 1").get(wedId),
    "the player hears the reveal",
  );
  assert.ok(
    db.prepare("SELECT id FROM memories WHERE player_id = ? AND npc_id = 'npc-bisi' AND summary LIKE '%pregnant%' LIMIT 1").get(wedId),
    "friends remember the news",
  );
  const inlawRow = db.prepare("SELECT id, at, status FROM romance_schedule WHERE player_id = ? AND kind = 'inlaw_visit' ORDER BY at DESC LIMIT 1").get(wedId) as {
    id: string;
    at: string;
    status: string;
  };
  assert.equal(inlawRow.status, "scheduled", "an in-law visit is scheduled");
  assert.ok(
    (await getState(wedId)).calendar.some((e: any) => e.source_id === `romance-inlaw-${wedId}` && e.status === "scheduled"),
    "the in-law visit is in the Calendar",
  );
  const visitAt = String(inlawRow.at);
  db.prepare("UPDATE saves SET now = ? WHERE player_id = ?").run(visitAt, wedId);
  romance.touchRomance(wedId, "npc-friend-yetunde", visitAt);
  romance.tickRomance(wedId, visitAt);
  assert.equal(
    (db.prepare("SELECT status FROM romance_schedule WHERE id = ?").get(inlawRow.id) as { status: string }).status,
    "done",
    "the in-law visit happens on its day",
  );
  assert.ok(
    db.prepare("SELECT id FROM notifications WHERE player_id = ? AND title = 'A warm in-law visit' LIMIT 1").get(wedId),
    "a warm visit is reported",
  );

  // 44. Thresholds under the 79 cap, property in the divorce split, and the
  // adoption stop route with its heavy fine.
  assert.ok(romance.LEAVE_MIN_AFFECTION <= romance.AFFECTION_CAP_OTHER, "the leave rule is reachable under the 79 cap");
  assert.ok(romance.ATTACHED_MIN_AFFECTION <= romance.AFFECTION_CAP_OTHER, "the compromise gate is reachable under the 79 cap");
  assert.ok(romance.ROMANCE_CHART_MIN <= romance.AFFECTION_CAP_OTHER, "the romance chart line is reachable under the 79 cap");
  assert.ok(romance.profileFor("npc-tosin-park").yesAffection <= romance.AFFECTION_CAP_OTHER, "other women can say yes under the cap");
  const divorceNow = visitAt;
  db.prepare("UPDATE relationships SET trust = 20, affection = 20 WHERE player_id = ? AND npc_id = 'npc-friend-yetunde'").run(wedId);
  db.prepare(
    "INSERT INTO player_assets (id, player_id, property_id, kind, name, price, value, status, acquired_at) VALUES ('divorce-prop-check', ?, 'prop-test-house', 'house', 'Test house', 1000000, 1000000, 'owned', ?)",
  ).run(wedId, morning);
  const wifeBefore = Number((db.prepare("SELECT balance FROM kemi_accounts WHERE player_id = ?").get(wedId) as { balance: number }).balance ?? 0);
  const divorceDone = romance.requestDivorce(wedId, divorceNow);
  assert.match(divorceDone.message, /divorced/i, "the wife agrees at rock bottom");
  const propAfter = db.prepare("SELECT value, note FROM player_assets WHERE id = 'divorce-prop-check'").get() as { value: number; note: string };
  assert.equal(Number(propAfter.value), 500000, "the player keeps half the property value");
  assert.match(String(propAfter.note), /Divorce settlement/, "the property note records the split");
  const wifeAfter = Number((db.prepare("SELECT balance FROM kemi_accounts WHERE player_id = ?").get(wedId) as { balance: number }).balance ?? 0);
  assert.ok(wifeAfter - wifeBefore >= 500000, "the wife receives half of the property value");
  assert.equal(db.prepare("SELECT marital_status FROM characters WHERE player_id = ?").get(wedId)?.marital_status, "Single", "the player is single after the split");

  // 45. The divorce talk, the property buyout, the remarriage cool-off and the
  // honeymoon story are part of the same romance arc.
  const afterDivorce = romance.romanceOverview(wedId);
  assert.ok(afterDivorce.divorceTalk?.lines.length, "the divorce talk is recorded as a scene");
  assert.equal(afterDivorce.divorceTalk?.outcome, "divorced", "the talk shows the divorce outcome");
  assert.ok(
    afterDivorce.buyouts.some((b: { assetId: string; cost: number }) => b.assetId === "divorce-prop-check" && b.cost === 500000),
    "the split property offers a buyout",
  );
  const propPersonal = db.prepare("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'").get(wedId) as { id: string };
  postTransaction({
    playerId: wedId,
    accountId: propPersonal.id,
    amount: 600000,
    type: "test_topup",
    description: "Test top-up",
    reference: "buyout-topup",
    timestamp: divorceNow,
  });
  const wifeBeforeBuyout = Number((db.prepare("SELECT balance FROM kemi_accounts WHERE player_id = ?").get(wedId) as { balance: number }).balance ?? 0);
  const buyout = romance.buyOutDivorcedShare(wedId, "divorce-prop-check", divorceNow);
  assert.equal(buyout.cost, 500000, "the buyout costs her half");
  const propBought = db.prepare("SELECT value, divorce_half_paid, note FROM player_assets WHERE id = 'divorce-prop-check'").get() as {
    value: number;
    divorce_half_paid: number;
    note: string;
  };
  assert.equal(Number(propBought.value), 1000000, "the asset returns to full value");
  assert.equal(Number(propBought.divorce_half_paid), 0, "the buyout clears the ex-wife share");
  assert.match(String(propBought.note), /Bought back her half/, "the note records the buyout");
  assert.equal(
    Number((db.prepare("SELECT balance FROM kemi_accounts WHERE player_id = ?").get(wedId) as { balance: number }).balance ?? 0) - wifeBeforeBuyout,
    500000,
    "the ex-wife is paid her half",
  );

  // Remarriage waits for the cool-off, then works again.
  const pastDate = (days: number) => new Date(Date.parse(divorceNow) - days * 86400000).toISOString();
  const futureDate = (days: number) => new Date(Date.parse(divorceNow) + days * 86400000).toISOString();
  db.prepare(
    "UPDATE courtships SET stage = 'dating', started_at = ?, engaged_at = NULL, last_interaction_at = ?, rejected_at = NULL, proposed_at = NULL, proposed_by = NULL, divorce_suggested_at = NULL, divorce_attempt_at = NULL WHERE player_id = ? AND npc_id = 'npc-friend-yetunde'",
  ).run(pastDate(60), divorceNow, wedId);
  db.prepare("UPDATE relationships SET trust = 85, respect = 80, affection = 85, kind = 'partner' WHERE player_id = ? AND npc_id = 'npc-friend-yetunde'").run(wedId);
  postTransaction({
    playerId: wedId,
    accountId: propPersonal.id,
    amount: 500000,
    type: "test_topup",
    description: "Test top-up",
    reference: "remarry-topup",
    timestamp: divorceNow,
  });
  assert.throws(() => romance.propose(wedId, "npc-friend-yetunde", futureDate(5)), /remarriage cool-off/, "a proposal inside the cool-off is blocked");
  const remarried = romance.propose(wedId, "npc-friend-yetunde", futureDate(15));
  assert.match(remarried.message, /engaged/i, "marriage is open again after the cool-off");

  const adoptId = makeBachelor("adoption-check-key-4321", "Chidi");
  adoption.ensureOrphans();
  const adoptPersonal = db.prepare("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'").get(adoptId) as { id: string };
  postTransaction({
    playerId: adoptId,
    accountId: adoptPersonal.id,
    amount: 1000000,
    type: "test_topup",
    description: "Test top-up",
    reference: "adopt-topup",
    timestamp: morning,
  });
  const adoptHousehold = db.prepare("SELECT household_id FROM characters WHERE player_id = ?").get(adoptId) as { household_id: string };
  db.prepare("DELETE FROM adoptions WHERE player_id = ?").run(adoptId);
  db.prepare(
    "INSERT INTO adoptions (id, player_id, stage, started_at, stage_at, child_id, child_name, child_age, approved, note) VALUES ('withdraw-check', ?, 'placement', ?, ?, 'npc-orphan-temi', 'Temi Hope', 4, 1, 'Child placed in the household.')",
  ).run(adoptId, morning, morning);
  db.prepare(
    "INSERT OR REPLACE INTO relationships (id, player_id, npc_id, trust, respect, loyalty, affection, fear, rivalry, influence, summary, updated_at, kind, stage, phone_shared) VALUES ('adopt-rel-check', ?, 'npc-orphan-temi', 60, 10, 80, 90, 0, 0, 5, 'Your adopted child.', ?, 'family', 'close', 1)",
  ).run(adoptId, morning);
  db.prepare("UPDATE npcs SET household_id = ?, location_id = 'ogene-villa', role = 'Adopted child', father_id = 'player' WHERE id = 'npc-orphan-temi'").run(adoptHousehold.household_id);
  const adoptWalletBefore = Number(
    (db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE player_id = ? AND account_id = ? AND status = 'posted'").get(adoptId, adoptPersonal.id) as { total: number }).total,
  );
  const stopResult = domain.adoptionWithdraw(adoptId);
  assert.equal(stopResult.fine, adoption.ADOPTION_WITHDRAW_FINE, "the stop route reports the heavy fine");
  assert.equal(
    Number((db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE player_id = ? AND account_id = ? AND status = 'posted'").get(adoptId, adoptPersonal.id) as { total: number }).total),
    adoptWalletBefore - adoption.ADOPTION_WITHDRAW_FINE,
    "the heavy fine leaves the wallet",
  );
  assert.equal(db.prepare("SELECT stage FROM adoptions WHERE id = 'withdraw-check'").get()?.stage, "withdrawn", "the case is marked withdrawn");
  assert.equal(db.prepare("SELECT location_id FROM npcs WHERE id = 'npc-orphan-temi'").get()?.location_id, "hope-harbour-orphanage", "the placed child returns to Hope Harbour");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM relationships WHERE player_id = ? AND npc_id = 'npc-orphan-temi'").get(adoptId)?.n, 0, "the child tie is removed");
  assert.throws(() => domain.adoptionWithdraw(adoptId), /no open adoption case/, "a second stop has no open case");

  console.log("NPC check passed: transfer awareness, calibrated bars, executable actions, receipts, refusals, witnesses, hostile lows, thread limit, archive, clear, repair route, Kemi leave, the agreement ledger, the claimed_at guard, the intimacy rules, the fare rules, the side-chick regulars, the one-time affair clue, the friend set, the single running attempt, the one follow-up reply, busy talk behaviour, the fake crowd, NPC visibility without contacts, queued suggestions after AI returns, calendar bookings, slot picker, reminders, cancel, NPC record knowledge, dynamic contracts with staff quotas, bought business income, the romance rewire (single start, old-save marriage, hidden dating, 3-month gate, Kemi's push, ring cost, wedding day, missing-you, money rule, other women marrying, one intimacy gate) and the extended romance (attached women, compromise, rings, rejection aftermath, Kemi's rival, wedding planner, guests and RSVPs, ceremony beats, Kemi's cold moment, honeymoon, date nights, anniversaries, pregnancy reveal and in-law visits), threshold reachability, property in the divorce split, the adoption stop fine, the honeymoon story, the divorce talk, the property buyout and the flexible weekly intimacy rhythm all work.");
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
