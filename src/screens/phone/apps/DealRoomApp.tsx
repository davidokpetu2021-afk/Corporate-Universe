import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card } from "../../../components/Bits";
import { naira, shortDate } from "../../../lib/format";
import { api } from "../../../lib/api";
import type { DealsInfo } from "../../../types";

const PAGE_SIZE = 8;

export function DealRoomApp() {
  const state = useGameState();
  const { pursueDeal, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [viewType, setViewType] = useState<string | null>(null);
  const [board, setBoard] = useState<DealsInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const owned = state.companies.find((c) => c.player_owned);
  const deals = state.deals;
  const ownType = deals?.workType ?? "";
  const activeType = viewType ?? ownType;
  const shown = activeType === ownType ? deals ?? null : board?.workType === activeType ? board : null;
  const offers = shown?.offers ?? [];
  const active = state.projects.filter((p) => p.status === "active");
  const workTypes = [...(deals?.workTypes ?? [])].sort((a, b) => {
    if (a.id === ownType) return -1;
    if (b.id === ownType) return 1;
    return a.label.localeCompare(b.label);
  });

  useEffect(() => {
    setVisible(PAGE_SIZE);
    if (!viewType || viewType === ownType) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .dealBoard(viewType)
      .then((result) => {
        if (!cancelled) setBoard(result);
      })
      .catch(() => {
        if (!cancelled) setBoard(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewType, ownType]);

  const pursue = async (dealId: string) => {
    setNotice(null);
    const message = await pursueDeal(dealId);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Deal pipeline</span>
      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {!owned ? (
        <Card>
          <span className="small muted">
            DealRoom opens with company ownership. Register a business to see live contract offers.
          </span>
          <Link className="btn btn-sm btn-accent" to="/business" style={{ marginTop: 8 }}>
            Open Business
          </Link>
        </Card>
      ) : (
        <>
          <Card className="accent">
            <span className="section-label">Your company</span>
            <span style={{ fontWeight: 650 }}>{owned.name}</span>
            <span className="small muted">
              {deals?.workTypeLabel ?? "Other"} company · cash {naira(owned.cash)} · {active.length} active contract
              {active.length === 1 ? "" : "s"}
            </span>
            <span className="small muted">
              New jobs in {deals?.refreshInDays ?? 0} game day{(deals?.refreshInDays ?? 0) === 1 ? "" : "s"}. Each
              contract holds the staff it needs until it finishes.
            </span>
          </Card>

          <div className="col" style={{ gap: 6 }}>
            <span className="section-label">Work type</span>
            <div className="row" style={{ gap: 6, flexWrap: "nowrap", overflowX: "auto", paddingBottom: 4 }}>
              {workTypes.map((t) => (
                <button
                  key={t.id}
                  className={`btn btn-sm${t.id === activeType ? " btn-accent" : ""}`}
                  style={{ flex: "0 0 auto" }}
                  onClick={() => setViewType(t.id)}
                >
                  {t.label}
                  {t.id === ownType ? " · yours" : ""}
                </button>
              ))}
            </div>
          </div>

          {shown && !shown.ownType ? (
            <Card>
              <span className="small muted">
                Read-only jobs for {shown.workTypeLabel} companies. Your company is {deals?.workTypeLabel}. Only{" "}
                {shown.workTypeLabel} companies can sign these jobs.
              </span>
            </Card>
          ) : null}

          <span className="section-label">
            {shown ? `${shown.workTypeLabel} jobs` : "Open contracts"}
          </span>

          {shown ? (
            <span className="small muted">
              {shown.openJobs} of {shown.totalJobs} jobs still open this window. Better jobs get taken first, so act
              early.
            </span>
          ) : null}

          {loading ? (
            <Card>
              <span className="small muted">Loading jobs…</span>
            </Card>
          ) : null}
          {!loading && shown && offers.length === 0 ? (
            <Card>
              <span className="small muted">
                No open job in this work type right now. New jobs arrive when the window refreshes.
              </span>
            </Card>
          ) : null}
          {!loading &&
            offers.slice(0, visible).map((offer) => {
              const eligible = !!shown?.ownType && !!owned;
              const cashShort = eligible && owned ? owned.cash < offer.cost : false;
              const missing = offer.missing.length > 0;
              const blocked = !eligible || cashShort || missing;
              return (
                <Card key={offer.id}>
                  <div className="row between" style={{ alignItems: "flex-start", gap: 8 }}>
                    <span style={{ fontWeight: 650, fontSize: 13.5 }}>{offer.name}</span>
                    <span className="pill">{offer.days} days</span>
                  </div>
                  <span className="small muted">{offer.detail}</span>
                  <div className="col" style={{ gap: 2, marginTop: 4 }}>
                    {offer.requirements.map((req) => {
                      const short = offer.missing.find((m) => m.department === req.department);
                      return eligible ? (
                        <span
                          key={req.department}
                          className="small"
                          style={{ color: short ? "var(--bad)" : "var(--good)" }}
                        >
                          Needs {req.heads} {req.department}
                          {short ? ` · short ${short.heads}` : " · staff ready"}
                        </span>
                      ) : (
                        <span key={req.department} className="small muted">
                          Needs {req.heads} {req.department}
                        </span>
                      );
                    })}
                  </div>
                  <div className="row between small">
                    <span className="muted">Cost</span>
                    <span className="mono">{naira(offer.cost)}</span>
                  </div>
                  <div className="row between small">
                    <span className="muted">Payout</span>
                    <span className="mono">{naira(offer.payout)}</span>
                  </div>
                  <div className="row between small">
                    <span className="muted">Profit</span>
                    <span className="mono amount-pos">{naira(offer.profit)}</span>
                  </div>
                  <button
                    className="btn btn-sm btn-accent btn-block"
                    disabled={busy !== null || blocked}
                    onClick={() => void pursue(offer.id)}
                  >
                    {busy === "deal"
                      ? "Starting…"
                      : !eligible
                        ? `Needs a ${offer.workTypeLabel} company`
                        : missing
                          ? "Need more staff"
                          : cashShort
                            ? "Company cash too low"
                            : "Pursue deal"}
                  </button>
                </Card>
              );
            })}
          {!loading && offers.length > visible ? (
            <button className="btn btn-sm btn-block" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
              Show {Math.min(PAGE_SIZE, offers.length - visible)} more jobs ({offers.length - visible} left)
            </button>
          ) : null}

          {active.length > 0 ? (
            <>
              <span className="section-label">Active contracts</span>
              {active.map((p) => (
                <Card key={p.id}>
                  <div className="row between">
                    <span style={{ fontWeight: 650, fontSize: 13.5 }}>{p.name}</span>
                    <span className="pill accent">running</span>
                  </div>
                  <span className="small muted">
                    Staff quota:{" "}
                    {(p.requirements ?? []).map((r) => `${r.heads} ${r.department}`).join(", ") || p.department}
                  </span>
                  <span className="small muted">Delivers {shortDate(p.ends_at)}.</span>
                </Card>
              ))}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
