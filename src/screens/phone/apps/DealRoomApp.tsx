import { useState } from "react";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card } from "../../../components/Bits";

export function DealRoomApp() {
  const state = useGameState();
  const { pursueDeal, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const owned = state.companies.find((c) => c.player_owned);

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
      <Card>
        <span style={{ fontWeight: 650 }}>Local delivery contract</span>
        <p className="card-text">Small, fast, low margin. Good for early cash flow.</p>
        <div className="row between small">
          <span className="muted">Cost</span>
          <span className="mono">₦120,000</span>
        </div>
                  <div className="row between small">
            <span className="muted">Payout</span>
            <span className="mono">₦210,000</span>
          </div>
          <button className="btn btn-sm btn-accent btn-block" disabled={busy !== null || !owned} onClick={() => void pursue("delivery-contract")}>
            {busy === "deal" ? "Starting…" : "Pursue deal"}
          </button>
      </Card>
      <Card>
        <span style={{ fontWeight: 650 }}>Retail supply pilot</span>
        <p className="card-text">Larger volume, longer cycle, higher payout.</p>
        <div className="row between small">
          <span className="muted">Cost</span>
          <span className="mono">₦250,000</span>
        </div>
                  <div className="row between small">
            <span className="muted">Payout</span>
            <span className="mono">₦470,000</span>
          </div>
          <button className="btn btn-sm btn-accent btn-block" disabled={busy !== null || !owned} onClick={() => void pursue("retail-pilot")}>
            {busy === "deal" ? "Starting…" : "Pursue deal"}
          </button>
      </Card>
      <Card>
        <span style={{ fontWeight: 650 }}>Corporate services retainer</span>
        <p className="card-text">Stable monthly revenue, requires delivery capacity.</p>
        <div className="row between small">
          <span className="muted">Cost</span>
          <span className="mono">₦400,000</span>
        </div>
                  <div className="row between small">
            <span className="muted">Payout</span>
            <span className="mono">₦780,000</span>
          </div>
          <button className="btn btn-sm btn-accent btn-block" disabled={busy !== null || !owned} onClick={() => void pursue("services-retainer")}>
            {busy === "deal" ? "Starting…" : "Pursue deal"}
          </button>
      </Card>
      {owned ? (
        <Card className="accent">
          <span className="section-label">Your company</span>
          <span style={{ fontWeight: 650 }}>{owned.name}</span>
        </Card>
      ) : null}
    </div>
  );
}
