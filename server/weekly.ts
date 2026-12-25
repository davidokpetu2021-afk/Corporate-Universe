// Weekly Home totals read the full ledger and task history on the server.
// The client state only carries the last 40 transactions, so it cannot count a
// busy week correctly on its own.
import { db } from "./db.ts";

export interface WeeklySummary {
  moneyIn: number;
  moneyOut: number;
  net: number;
  tasksDone: number;
  windowDays: number;
}

const WEEK_MS = 7 * 86400_000;

export interface MonthlySpending {
  month: string;
  label: string;
  spent: number;
}

type TxRow = {
  amount: unknown;
  type?: unknown;
  status?: unknown;
  timestamp?: unknown;
};

/** Pure weekly totals for a set of ledger rows and task completion times. */
export function weeklyFromRows(
  transactions: TxRow[],
  taskCompletedAt: (string | null | undefined)[],
  now: string,
): WeeklySummary {
  const end = Date.parse(now);
  const start = end - WEEK_MS;
  let moneyIn = 0;
  let moneyOut = 0;
  for (const t of transactions) {
    if (String(t.status) !== "posted") continue;
    const ts = Date.parse(String(t.timestamp));
    if (!Number.isFinite(ts) || ts < start || ts > end) continue;
    if (/transfer/i.test(String(t.type))) continue;
    const amount = Number(t.amount);
    if (!Number.isFinite(amount)) continue;
    if (amount >= 0) moneyIn += amount;
    else moneyOut += -amount;
  }
  let tasksDone = 0;
  for (const completed of taskCompletedAt) {
    if (!completed) continue;
    const ts = Date.parse(completed);
    if (Number.isFinite(ts) && ts >= start && ts <= end) tasksDone += 1;
  }
  return { moneyIn, moneyOut, net: moneyIn - moneyOut, tasksDone, windowDays: 7 };
}

/** Spending for each of the last months. Transfers between own accounts do not count. */
export function monthlySpendingFromRows(transactions: TxRow[], now: string, months = 6): MonthlySpending[] {
  const parsed = new Date(now);
  const anchor = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const count = Math.max(1, Math.min(24, Math.floor(months) || 6));
  const list: MonthlySpending[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - i, 1));
    list.push({
      month: date.toISOString().slice(0, 7),
      label: date.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }),
      spent: 0,
    });
  }
  const index = new Map(list.map((entry, i) => [entry.month, i]));
  for (const t of transactions) {
    if (String(t.status ?? "posted") !== "posted") continue;
    const type = String(t.type ?? "");
    if (/transfer/i.test(type) || type === "capital_contribution") continue;
    const amount = Number(t.amount);
    if (!Number.isFinite(amount) || amount >= 0) continue;
    const spot = index.get(String(t.timestamp ?? "").slice(0, 7));
    if (spot === undefined) continue;
    list[spot].spent += -amount;
  }
  return list;
}

/** Totals for the last 7 game days, queried from every saved row for the player. */
export function weeklySummaryFor(playerId: string, now: string): WeeklySummary {
  const end = Date.parse(now);
  const start = new Date(end - WEEK_MS).toISOString();
  const transactions = db
    .prepare(
      "SELECT amount, type, status, timestamp FROM transactions WHERE player_id = ? AND timestamp >= ? AND timestamp <= ?",
    )
    .all(playerId, start, now) as TxRow[];
  const tasks = db
    .prepare(
      "SELECT completed_at FROM work_tasks WHERE player_id = ? AND status = 'done' AND completed_at IS NOT NULL AND completed_at >= ? AND completed_at <= ?",
    )
    .all(playerId, start, now) as { completed_at?: string | null }[];
  return weeklyFromRows(
    transactions,
    tasks.map((t) => t.completed_at),
    now,
  );
}
