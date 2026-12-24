// Money checks against a throwaway database: stock trades, bill payments and monthly salary.
// Run with: npx tsx scripts/money-check.ts
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const mode = process.argv[2];

async function checkMoney(): Promise<void> {
  const { createCharacter, getState, requirePlayer, ledgerFor, tradeShares, payBill, settleSalary, run, GameError } =
    await import("../server/domain.ts");
  const key = `money-check-${Date.now()}-abcdef`;
  const playerId = createCharacter(key, {
    firstName: "Tola",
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
  });

  const balanceOf = (state: Awaited<ReturnType<typeof getState>>): number => {
    const account = state.accounts.find((a) => a.kind === "personal");
    assert.ok(account, "player has a personal account");
    return Number(account.balance);
  };

  // --- Stock buy and sell move exactly price × quantity.
  const ticker = "MER";
  const before = getState(playerId);
  assert.ok(before.employment, "employed player has a job");
  const price = Number(before.market.find((m) => m.ticker === ticker)!.price);
  const startBalance = balanceOf(before);

  const bought = tradeShares(playerId, ticker, "buy", 2);
  assert.equal(startBalance - balanceOf(bought.state), price * 2, "buying 2 shares deducts price × 2");
  assert.equal(
    bought.state.holdings.find((h) => h.ticker === ticker)?.quantity,
    2,
    "holdings show 2 shares after the buy",
  );

  const buyBalance = balanceOf(bought.state);
  const sellPrice = Number(bought.state.market.find((m) => m.ticker === ticker)!.price);
  const sold = tradeShares(playerId, ticker, "sell", 1);
  assert.equal(balanceOf(sold.state) - buyBalance, sellPrice, "selling 1 share adds price × 1");
  assert.equal(
    sold.state.holdings.find((h) => h.ticker === ticker)?.quantity,
    1,
    "holdings show 1 share after the sell",
  );

  // --- Bad trades are rejected and leave the balance unchanged.
  const guardedBalance = balanceOf(getState(playerId));
  assert.throws(() => tradeShares(playerId, ticker, "buy", 0), GameError, "0 shares is rejected");
  assert.throws(() => tradeShares(playerId, ticker, "sell", 5), GameError, "selling more than held is rejected");
  assert.throws(() => tradeShares(playerId, "NOPE", "buy", 1), GameError, "unknown ticker is rejected");
  assert.equal(balanceOf(getState(playerId)), guardedBalance, "rejected trades do not move money");

  // --- Paying a bill deducts the exact amount and cannot run twice.
  const billState = getState(playerId);
  const bill = billState.bills.find((b) => b.status !== "paid");
  assert.ok(bill, "a new save has an unpaid bill");
  const beforeBill = balanceOf(billState);
  const paid = payBill(playerId, bill.id);
  assert.equal(beforeBill - balanceOf(paid.state), Number(bill.amount), "bill payment deducts the exact amount");
  assert.equal(
    paid.state.bills.find((b) => b.id === bill.id)?.status,
    "paid",
    "bill is marked paid",
  );
  assert.throws(() => payBill(playerId, bill.id), GameError, "paying the same bill twice is rejected");

  // --- One payday credits one net salary, once.
  const employed = getState(playerId);
  const salary = Number(employed.employment!.salary);
  const startMs = Date.parse(String(employed.employment!.start_date));
  const startDate = new Date(startMs);
  const year = startDate.getUTCFullYear();
  const month = startDate.getUTCMonth();
  let payday = Date.UTC(year, month, 25, 12, 0, 0);
  if (payday <= startMs) payday = Date.UTC(year, month + 1, 25, 12, 0, 0);
  const paydayIso = new Date(payday).toISOString();
  assert.equal(settleSalary(playerId, paydayIso), salary, "one payday credits the net salary");
  assert.equal(settleSalary(playerId, paydayIso), 0, "the same payday is not paid twice");
  const afterSalary = getState(playerId);
  assert.ok(
    afterSalary.transactions.some((t) => t.type === "salary" && Number(t.amount) === salary),
    "salary transaction is recorded",
  );

  // --- Weekly totals come from the server and count past the 40-row state limit.
  assert.ok(afterSalary.weekly, "state carries server weekly totals");
  assert.equal(afterSalary.weekly.windowDays, 7, "weekly window is 7 days");
  const weeklyBefore = afterSalary.weekly.moneyIn;
  const personal = afterSalary.accounts.find((a) => a.kind === "personal");
  assert.ok(personal, "player has a personal account");
  const baseNow = Date.parse(String(afterSalary.save.now));
  for (let i = 0; i < 45; i++) {
    run(
      "INSERT INTO transactions (id, player_id, account_id, amount, currency, type, description, reference, timestamp, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      `weekly-check-${playerId.slice(0, 8)}-${i}`,
      playerId,
      personal.id,
      10,
      "NGN",
      "salary",
      "Weekly check",
      `weekly-check-${i}`,
      new Date(baseNow - 60_000 - i * 1000).toISOString(),
      "posted",
    );
  }
  const weeklyAfter = getState(playerId);
  assert.ok(weeklyAfter.weekly, "state still carries server weekly totals");
  assert.equal(
    weeklyAfter.weekly.moneyIn - weeklyBefore,
    450,
    "weekly totals count all 45 extra entries above the 40-row state limit",
  );
  assert.ok(weeklyAfter.transactions.length <= 40, "state still sends the latest 40 transactions");
  const listedWeekly = weeklyAfter.transactions.filter((t) => String(t.reference).startsWith("weekly-check-")).length;
  assert.ok(listedWeekly > 0 && listedWeekly <= 40, "the 40-row state list holds only the newest entries");

  // --- The ledger endpoint returns the full history with a running balance.
  const ledger = ledgerFor(playerId, 500);
  assert.ok(ledger.transactions.length > 40, "ledger returns more than the 40 state rows");
  const current = getState(playerId);
  const currentPersonal = current.accounts.find((a) => a.kind === "personal");
  assert.ok(currentPersonal, "personal account exists");
  const newestPersonal = ledger.transactions.find((t) => t.account_id === currentPersonal.id);
  assert.ok(newestPersonal, "personal ledger has entries");
  assert.equal(newestPersonal.balance_after, currentPersonal.balance, "running balance matches the account balance");

  // --- Rotating the recovery code stops the old code and keeps the save.
  const { rotatePlayerKey } = await import("../server/account.ts");
  const rotated = rotatePlayerKey(key);
  assert.notEqual(rotated.playerKey, key, "rotation gives a new recovery code");
  assert.throws(() => requirePlayer(key), GameError, "the old recovery code stops working");
  assert.equal(requirePlayer(rotated.playerKey).id, playerId, "the new recovery code opens the same save");
}

if (mode === "child") {
  await checkMoney();
  console.log("Money check passed.");
} else {
  const dir = mkdtempSync(join(tmpdir(), "cu-money-check-"));
  try {
    const result = spawnSync(process.execPath, ["--import", "tsx", SELF, "child"], {
      env: { ...process.env, DB_PATH: join(dir, "money.db") },
      encoding: "utf8",
    });
    if (result.status !== 0) {
      throw new Error(`Money check failed:\n${result.stdout}\n${result.stderr}`);
    }
    process.stdout.write(result.stdout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
