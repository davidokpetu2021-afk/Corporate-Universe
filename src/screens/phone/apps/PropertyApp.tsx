import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty } from "../../../components/Bits";
import { naira } from "../../../lib/format";

export function PropertyApp() {
  const state = useGameState();
  const { config, buyProperty, sellProperty, upgradeProperty, buyOutProperty, busy } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"car" | "restaurant" | "school" | "shop" | "transport">("car");
  const [confirmSell, setConfirmSell] = useState<string | null>(null);
  const properties = config?.properties ?? [];
  const owned = state.assets.filter((a) => a.status === "owned");
  const monthlyNet = owned.reduce((sum, a) => sum + a.monthly_income - a.monthly_upkeep, 0);
  const personal = state.accounts.find((a) => a.kind === "personal");

  const tabs: { id: typeof tab; label: string }[] = [
    { id: "car", label: "Cars" },
    { id: "restaurant", label: "Food" },
    { id: "school", label: "Schools" },
    { id: "shop", label: "Shops" },
    { id: "transport", label: "Logistics" },
  ];

  const buy = async (propertyId: string) => {
    if (busy) return;
    setNotice(null);
    const message = await buyProperty(propertyId);
    if (message) setNotice(message);
  };

  const sell = async (assetId: string) => {
    if (busy) return;
    setConfirmSell(null);
    setNotice(null);
    const message = await sellProperty(assetId);
    if (message) setNotice(message);
  };

  const upgrade = async (assetId: string) => {
    if (busy) return;
    setNotice(null);
    const message = await upgradeProperty(assetId);
    if (message) setNotice(message);
  };

  const buyOut = async (assetId: string) => {
    if (busy) return;
    setNotice(null);
    const message = await buyOutProperty(assetId);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Your assets</span>
        <span style={{ fontSize: 22, fontWeight: 700 }}>{naira(state.netWorth?.total ?? 0)}</span>
        <span className="small muted">Net worth · {owned.length} propert{owned.length === 1 ? "y" : "ies"} owned</span>
        <div className="row between small" style={{ marginTop: 6 }}>
          <span className="muted">Cash {naira(state.netWorth?.cash ?? 0)} · Assets {naira(state.netWorth?.assets ?? 0)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Loans</span>
          <span className="mono amount-neg">{naira(state.netWorth?.debts ?? 0)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Personal balance</span>
          <span className="mono">{naira(personal?.balance ?? 0)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Monthly net after upkeep</span>
          <span className="mono">{naira(monthlyNet)}</span>
        </div>
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {owned.length > 0 ? (
        <>
          <span className="section-label">Owned</span>
          {owned.map((a) => {
            const level = a.level ?? 1;
            const upgradeCost = Math.round(a.price * 0.3 * level);
            return (
              <Card key={a.id}>
                <div className="row between">
                  <span style={{ fontWeight: 650, fontSize: 13.5 }}>{a.name}</span>
                  <span className="pill good">{a.kind} · level {level}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Value</span>
                  <span className="mono">{naira(a.value)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Monthly</span>
                  <span className="mono">{naira(a.monthly_income - a.monthly_upkeep)}</span>
                </div>
                {a.kind === "house" ? (
                  <span className="small muted">You own your home. Rent has stopped. Renting and buying homes is in the Housing app.</span>
                ) : null}
                {a.kind === "car" ? <span className="small muted">Transport fares are half price.</span> : null}
                {state.romance?.buyouts?.find((b) => b.assetId === a.id) ? (
                  <div className="col" style={{ gap: 6 }}>
                    <span className="small muted">
                      Your ex-wife holds half the value of this asset from the divorce. Pay her share to own it fully again.
                    </span>
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void buyOut(a.id)}
                    >
                      Buy out her half · {naira(state.romance!.buyouts.find((b) => b.assetId === a.id)!.cost)}
                    </button>
                  </div>
                ) : null}
                {confirmSell === a.id ? (
                  <div className="row" style={{ gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                    <span className="small muted" style={{ flex: "1 1 100%" }}>
                      Sell {a.name} for {naira(Math.round(a.value * 0.85))}? This cannot be undone.
                    </span>
                    <button className="btn btn-sm btn-ghost grow" onClick={() => setConfirmSell(null)}>
                      Cancel
                    </button>
                    <button className="btn btn-sm btn-danger grow" disabled={busy !== null} onClick={() => void sell(a.id)}>
                      Confirm sell
                    </button>
                  </div>
                ) : (
                  <div className="row" style={{ gap: 8, marginTop: 6 }}>
                    <button
                      className="btn btn-sm btn-ghost grow"
                      disabled={busy !== null || level >= 3}
                      onClick={() => void upgrade(a.id)}
                    >
                      {level >= 3 ? "Top level" : `Upgrade · ${naira(upgradeCost)}`}
                    </button>
                    <button
                      className="btn btn-sm grow"
                      disabled={busy !== null}
                      onClick={() => setConfirmSell(a.id)}
                    >
                      Sell · {naira(Math.round(a.value * 0.85))}
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
        </>
      ) : (
        <Empty>You own no property yet. Buy a car, a business or a business premises below.</Empty>
      )}

      {state.assets.some((a) => a.status === "repossessed") ? (
        <>
          <span className="section-label">Repossessed</span>
          {state.assets.filter((a) => a.status === "repossessed").map((a) => (
            <Card key={a.id} className="flat">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{a.name}</span>
              <span className="small muted">{a.note ?? "Taken by the bank."}</span>
            </Card>
          ))}
        </>
      ) : null}

      <Card className="accent">
        <span className="section-label">Homes</span>
        <span className="small muted">
          Renting and buying a home live in the Housing app. It shows every free flat, the deposit, the rent and the
          move-in step.
        </span>
        <Link className="btn btn-sm btn-block" to="/phone/housing">
          Open Housing app
        </Link>
      </Card>

      <span className="section-label">For sale</span>
      <div className="chips">
        {tabs.map((t) => (
          <button key={t.id} className={`chip ${tab === t.id ? "selected" : ""}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {properties.filter((p) => p.kind === tab).map((p) => {
        const already = owned.some((a) => a.property_id === p.id);
        const canAfford = (personal?.balance ?? 0) >= p.price;
        return (
          <Card key={p.id}>
            <div className="row between">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{p.name}</span>
              <span className="pill">{p.kind}</span>
            </div>
            <p className="card-text">{p.blurb}</p>
            <div className="row between small">
              <span className="muted">Price</span>
              <span className="mono">{naira(p.price)}</span>
            </div>
            <div className="row between small">
              <span className="muted">Monthly upkeep</span>
              <span className="mono">{naira(p.monthlyUpkeep)}</span>
            </div>
            {p.monthlyIncome > 0 ? (
              <div className="row between small">
                <span className="muted">Monthly income</span>
                <span className="mono amount-pos">{naira(p.monthlyIncome)}</span>
              </div>
            ) : null}
            <button
              className="btn btn-accent btn-block"
              disabled={busy !== null || already || !canAfford}
              onClick={() => void buy(p.id)}
            >
              {already ? "Owned" : !canAfford ? "Not enough cash" : busy === "property" ? "Buying…" : "Buy"}
            </button>
          </Card>
        );
      })}
    </div>
  );
}
