import type { GameState } from "../types";

export interface WeeklySummary {
  moneyIn: number;
  moneyOut: number;
  net: number;
  tasksDone: number;
  windowDays: number;
}

const WEEK_MS = 7 * 86400_000;

/**
 * Totals for the last 7 game days from the player's ledger and work tasks.
 * Transfers between your own accounts are not counted as income or spending.
 */
export function weeklySummary(
  state: Pick<GameState, "transactions" | "workTasks" | "save">,
  now: string = state.save.now,
): WeeklySummary {
  const end = Date.parse(now);
  const start = end - WEEK_MS;
  let moneyIn = 0;
  let moneyOut = 0;
  for (const t of state.transactions) {
    if (String(t.status) !== "posted") continue;
    const ts = Date.parse(String(t.timestamp));
    if (!Number.isFinite(ts) || ts < start || ts > end) continue;
    if (/transfer/i.test(String(t.type))) continue;
    if (t.amount >= 0) moneyIn += t.amount;
    else moneyOut += -t.amount;
  }
  const tasksDone = state.workTasks.filter((t) => {
    if (t.status !== "done" || !t.completed_at) return false;
    const ts = Date.parse(String(t.completed_at));
    return Number.isFinite(ts) && ts >= start && ts <= end;
  }).length;
  return { moneyIn, moneyOut, net: moneyIn - moneyOut, tasksDone, windowDays: 7 };
}
