import { useMemo, useState } from "react";
import { useGame, useGameState } from "../state/GameContext";
import { Card, Collapse, Empty, PageHead, Stat } from "../components/Bits";
import { naira } from "../lib/format";
import { CompanyOps } from "../components/Work";

const ADDRESS_IDS = ["market-row", "civic-square", "crown-district", "foundry-belt", "summit-centre", "vault-quarter"];

export default function BusinessScreen() {
  const state = useGameState();
  const { config, registerBusiness, transfer, busy, error } = useGame();
  const owned = state.companies.find((c) => c.player_owned);
  const categories = config?.businessCategories ?? [];
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [name, setName] = useState("");
  const [structure, setStructure] = useState("limited_company");
  const [capital, setCapital] = useState("");
  const [locationId, setLocationId] = useState("market-row");
  const [notice, setNotice] = useState<string | null>(null);

  const category = categories.find((c) => c.id === categoryId) ?? categories[0];
  const addresses = useMemo(
    () => (config?.locations ?? []).filter((l) => ADDRESS_IDS.includes(l.id)),
    [config],
  );

  const personal = state.accounts.find((a) => a.kind === "personal");
  const business = state.accounts.find((a) => a.kind === "company");
  const [fundAmount, setFundAmount] = useState("");
  const [fundNotice, setFundNotice] = useState<string | null>(null);

  const register = async () => {
    if (!category || busy) return;
    setNotice(null);
    const value = Number(capital || category.minCapital);
    const message = await registerBusiness({
      categoryId: category.id,
      name,
      structure,
      capital: value,
      locationId,
    });
    if (message) setNotice(message);
  };

  const fund = async () => {
    if (!personal || !business || busy) return;
    const value = Number(fundAmount);
    if (!value) return;
    setFundNotice(null);
    const message = await transfer(personal.id, business.id, value);
    if (message) {
      setFundNotice(message);
      setFundAmount("");
    }
  };

  return (
    <div className="page">
      <PageHead title="Business" />

      {!owned ? (
        <>
          <Card>
            <Empty>You do not own a company. Register one below.</Empty>
          </Card>

          <Collapse title="Register a business" summary="Name, category, capital" defaultOpen className="accent">
            {categories.length === 0 ? (
              <Empty>Business categories are loading.</Empty>
            ) : (
              <div className="col" style={{ gap: 8 }}>
                <select
                  className="input"
                  value={category?.id ?? ""}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setCapital("");
                  }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <input
                  className="input"
                  placeholder="Business name"
                  value={name}
                  maxLength={40}
                  onChange={(e) => setName(e.target.value)}
                />
                <select className="input" value={structure} onChange={(e) => setStructure(e.target.value)}>
                  <option value="limited_company">Limited company</option>
                  <option value="business_name">Business name</option>
                </select>
                <select className="input" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                  {addresses.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
                <input
                  className="input"
                  type="number"
                  placeholder={`Opening capital (min ${naira(category?.minCapital ?? 0)})`}
                  value={capital}
                  onChange={(e) => setCapital(e.target.value)}
                />
                {category ? (
                  <div className="small muted">
                    Simulated fees: registration {naira(category.registrationFee)}, licence{" "}
                    {naira(category.licenceFee)}. These are game values, not official government fees.
                    <br />
                    Documents: {category.documents.join("; ")}.
                  </div>
                ) : null}
                {error ? <div className="banner bad">{error}</div> : null}
                {notice ? <div className="banner good">{notice}</div> : null}
                <button className="btn btn-accent btn-block" disabled={busy !== null || name.trim().length < 3} onClick={() => void register()}>
                  {busy === "business" ? "Registering…" : "Pay fees and register"}
                </button>
              </div>
            )}
          </Collapse>
        </>
      ) : (
        <>
          <Collapse
            title={owned.name}
            summary={`${owned.industry} · ${owned.status}`}
            defaultOpen
            className="accent"
          >
            <div className="row between small">
              <span className="muted">Ownership</span>
              <span>100% founder</span>
            </div>
            <div className="stat-grid">
              <Stat label="Valuation" value={naira(owned.valuation, true)} />
              <Stat label="Company cash" value={naira(owned.cash, true)} />
              <Stat label="Debt" value={naira(owned.debt, true)} />
              <Stat label="Reputation" value={owned.reputation} />
            </div>
          </Collapse>

          {personal && business ? (
            <Collapse title="Fund the business" summary={naira(business.balance)} defaultOpen>
              <div className="row between small">
                <span className="muted">Wallet</span>
                <span className="mono">{naira(personal.balance)}</span>
              </div>
              <div className="row between small">
                <span className="muted">Business account</span>
                <span className="mono">{naira(business.balance)}</span>
              </div>
              <div className="col" style={{ gap: 8, marginTop: 8 }}>
                <input
                  className="input"
                  type="number"
                  placeholder="Amount"
                  value={fundAmount}
                  onChange={(e) => setFundAmount(e.target.value)}
                />
                {error ? <div className="banner bad">{error}</div> : null}
                {fundNotice ? <div className="banner good">{fundNotice}</div> : null}
                <button className="btn btn-accent btn-block" disabled={busy !== null || !fundAmount} onClick={() => void fund()}>
                  {busy === "transfer" ? "Moving…" : "Move to business account"}
                </button>
              </div>
            </Collapse>
          ) : null}

          <CompanyOps />
        </>
      )}
    </div>
  );
}
