import { useState } from "react";
import { useGame, useGameState } from "../state/GameContext";
import { Banner, Card, Empty } from "./Bits";
import { naira, shortDate } from "../lib/format";

/** Businesses the player bought: income, run mode and the market. */
export function BoughtBusinesses() {
  const state = useGameState();
  const { buyBoughtBusiness, setBoughtBusinessMode, workBoughtBusiness, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const info = state.boughtBusinesses;
  if (!info) return null;
  const wallet = state.accounts.find((a) => a.kind === "personal")?.balance ?? 0;

  const act = async (fn: () => Promise<string | null>) => {
    setNotice(null);
    const message = await fn();
    if (message) setNotice(message);
  };

  return (
    <>
      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      <span className="section-label">Bought businesses</span>
      <Card>
        <div className="row between small">
          <span className="muted">Money from bought businesses (total)</span>
          <span className="mono amount-pos">{naira(info.totalIncome)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Profit expected each month</span>
          <span className="mono">{naira(info.monthlyProfit)}</span>
        </div>
        <span className="small muted">Profit pays into your wallet on day 5 of each game month.</span>
      </Card>

      {info.owned.length === 0 ? <Empty>No bought business yet. Buy one below.</Empty> : null}
      {info.owned.map((b) => (
        <Card key={b.id}>
          <div className="row between">
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{b.name}</span>
            <span className="pill accent">
              {b.mode === "manager" ? "Manager" : b.mode === "staff" ? "Staff cover" : "You run it"}
            </span>
          </div>
          <span className="small muted">
            {b.category} · bought {shortDate(b.acquired_at)}
          </span>
          <div className="row between small">
            <span className="muted">Profit each month</span>
            <span className="mono amount-pos">{naira(b.monthlyProfit)}</span>
          </div>
          <div className="row between small">
            <span className="muted">Total received from this business</span>
            <span className="mono">{naira(b.total_income)}</span>
          </div>
          {b.mode === "staff" ? (
            <>
              <span className="small muted">
                {b.staff_department ?? "One of your"} staff from {info.companyName ?? "your company"} cover the monthly
                shift. You get the full profit and do no work here.
              </span>
              <button
                className="btn btn-sm btn-block"
                disabled={busy !== null}
                onClick={() => void act(() => setBoughtBusinessMode(b.id, "owner"))}
              >
                {busy === "bought" ? "…" : "Run it myself instead"}
              </button>
            </>
          ) : b.mode === "manager" ? (
            <>
              <span className="small muted">
                {b.manager_name ?? "A manager"} runs it. Salary {naira(b.manager_salary)} each month. You do no
                work here.
              </span>
              <button
                className="btn btn-sm btn-block"
                disabled={busy !== null}
                onClick={() => void act(() => setBoughtBusinessMode(b.id, "owner"))}
              >
                {busy === "bought" ? "…" : "Run it myself instead"}
              </button>
            </>
          ) : (
            <>
              <span className="small muted">
                {b.workedThisPeriod
                  ? "You worked here this month. Full profit is unlocked."
                  : `Work one 2-hour shift this month for full profit. Without it you get 60% (${naira(
                      Math.round(b.ownerProfit * 0.6),
                    )}).`}
              </span>
              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                <button
                  className="btn btn-sm btn-accent"
                  disabled={busy !== null || b.workedThisPeriod}
                  onClick={() => void act(() => workBoughtBusiness(b.id))}
                >
                  {busy === "bought-work" ? "Working…" : b.workedThisPeriod ? "Shift done" : "Work 2-hour shift"}
                </button>
                <button
                  className="btn btn-sm"
                  disabled={busy !== null}
                  onClick={() => void act(() => setBoughtBusinessMode(b.id, "manager"))}
                >
                  Hire a manager ({naira(b.manager_salary)}/mo)
                </button>
                <button
                  className="btn btn-sm"
                  disabled={busy !== null || !info.companyName || info.staffFree.length === 0}
                  onClick={() => void act(() => setBoughtBusinessMode(b.id, "staff"))}
                >
                  {busy === "bought" ? "…" : "Use hired staff"}
                </button>
              </div>
              {info.companyName ? (
                <span className="small muted">
                  Or hired staff from {info.companyName} cover the shift for full profit. Free staff:{" "}
                  {info.staffFree.length > 0
                    ? info.staffFree.map((s) => `${s.department} (${s.free})`).join(", ")
                    : "none right now. Hire staff in your company, or finish a contract first."}
                </span>
              ) : (
                <span className="small muted">
                  Register a company and its hired staff can cover this shift, so you get full profit without working
                  here.
                </span>
              )}
              <span className="small muted">
                The first month of a manager costs {naira(b.manager_salary)} from your wallet. With a manager you get{" "}
                {naira(b.managerProfit)} each month and do no work.
              </span>
            </>
          )}
        </Card>
      ))}

      <span className="section-label">Businesses for sale</span>
      {info.listings.map((l) => (
        <Card key={l.id}>
          <div className="row between">
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{l.name}</span>
            <span className="mono small">{naira(l.price)}</span>
          </div>
          <span className="small muted">{l.blurb}</span>
          <div className="row between small">
            <span className="muted">Run it yourself</span>
            <span className="mono amount-pos">{naira(l.monthlyProfit)} each month</span>
          </div>
          <div className="row between small">
            <span className="muted">With a manager</span>
            <span className="mono">{naira(l.managerProfit)} each month</span>
          </div>
          <button
            className="btn btn-sm btn-accent btn-block"
            disabled={busy !== null || l.owned || wallet < l.price}
            onClick={() => void act(() => buyBoughtBusiness(l.id))}
          >
            {l.owned
              ? "Already yours"
              : busy === "bought"
                ? "Buying…"
                : wallet < l.price
                  ? `Need ${naira(l.price - wallet)} more`
                  : "Buy business"}
          </button>
        </Card>
      ))}
    </>
  );
}
