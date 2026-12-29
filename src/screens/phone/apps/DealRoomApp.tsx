import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card } from "../../../components/Bits";
import { naira, shortDate } from "../../../lib/format";

export function DealRoomApp() {
  const state = useGameState();
  const { pursueDeal, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const owned = state.companies.find((c) => c.player_owned);
  const deals = state.deals;
  const offers = deals?.offers ?? [];
  const active = state.projects.filter((p) => p.status === "active");
  const refreshIn = deals?.refreshInDays ?? 0;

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
        <Card className="accent">
          <span className="section-label">Your company</span>
          <span style={{ fontWeight: 650 }}>{owned.name}</span>
          <span className="small muted">
            Company cash {naira(owned.cash)} · {active.length} active contract{active.length === 1 ? "" : "s"}
          </span>
          <span className="small muted">
            New offers in {refreshIn} game day{refreshIn === 1 ? "" : "s"}. Each contract holds the staff it needs
            until it finishes.
          </span>
        </Card>
      )}

      {owned ? <span className="section-label">Open contracts</span> : null}
      {owned && offers.length === 0 ? (
        <Card>
          <span className="small muted">No open contract in this window. New offers arrive shortly.</span>
        </Card>
      ) : null}
      {offers.map((offer) => {
        const cashShort = owned ? owned.cash < offer.cost : false;
        const blocked = !owned || cashShort || offer.missing.length > 0;
        return (
          <Card key={offer.id}>
            <div className="row between">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{offer.name}</span>
              <span className="pill">{offer.days} days</span>
            </div>
            <span className="small muted">{offer.detail}</span>
            <div className="col" style={{ gap: 2, marginTop: 4 }}>
              {offer.requirements.map((req) => {
                const missing = offer.missing.find((m) => m.department === req.department);
                return (
                  <span
                    key={req.department}
                    className="small"
                    style={{ color: missing ? "var(--bad)" : "var(--good)" }}
                  >
                    Needs {req.heads} {req.department}
                    {missing ? ` · short ${missing.heads}` : " · staff ready"}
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
            <button
              className="btn btn-sm btn-accent btn-block"
              disabled={busy !== null || blocked}
              onClick={() => void pursue(offer.id)}
            >
              {busy === "deal"
                ? "Starting…"
                : offer.missing.length > 0
                  ? "Need more staff"
                  : cashShort
                    ? "Company cash too low"
                    : "Pursue deal"}
            </button>
          </Card>
        );
      })}

      {owned && active.length > 0 ? (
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
    </div>
  );
}
