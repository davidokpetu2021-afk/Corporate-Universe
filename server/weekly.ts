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
