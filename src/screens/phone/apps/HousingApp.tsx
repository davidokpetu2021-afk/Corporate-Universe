import { useState } from "react";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Collapse, Empty } from "../../../components/Bits";
import { naira, shortDate } from "../../../lib/format";

export function HousingApp() {
  const state = useGameState();
  const { rentHome, buyHome, moveInHome, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [housingMode, setHousingMode] = useState<"rent" | "lease" | "buy" | "mortgage">("rent");
  const housing = state.housing;

  const say = (line: string | null) => {
    if (line) setNotice(line);
  };

  if (!housing) {
    return (
      <div className="col" style={{ gap: 10 }}>
        <Empty>No housing record yet.</Empty>
      </div>
    );
  }

  return (
    <div className="col" style={{ gap: 10 }}>
      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {housing.pendingMoveIn ? (
        <Card className="accent">
          <div className="row between">
            <span style={{ fontWeight: 650 }}>{housing.pendingMoveIn.label}</span>
            <span className="pill accent">Ready to move in</span>
          </div>
          <span className="small muted">
            {housing.pendingMoveIn.building} · {housing.pendingMoveIn.mode}
          </span>
          <button
            className="btn btn-sm btn-accent"
            disabled={busy !== null}
            onClick={() => void moveInHome(housing.pendingMoveIn!.householdId).then(say)}
          >
            {busy === "housing" ? "Moving…" : "Move in now"}
          </button>
          <span className="small muted">
            This moves you out of {housing.home?.building ?? "your current home"} to {housing.pendingMoveIn.building}.
            Kemi and the whole family move with you.
          </span>
        </Card>
      ) : null}

      <Card>
        <span className="section-label">Your home</span>
        {housing.home ? (
          <>
            <div className="row between">
              <span style={{ fontWeight: 650 }}>{housing.home.label}</span>
              <span className="pill">{housing.home.tenancy ?? housing.home.kind}</span>
            </div>
            <span className="small muted">
              {housing.home.building}
              {housing.tenancy ? ` · ${housing.tenancy.mode} · rent ${naira(housing.tenancy.monthly_rent)}/month` : ""}
            </span>
            {housing.tenancy?.ends_at ? (
              <span className="small muted">
                Agreement ends {shortDate(housing.tenancy.ends_at)}
                {housing.tenancy.months_left !== null ? ` (${housing.tenancy.months_left} months)` : ""}
              </span>
            ) : null}
            <span className="small muted">Landlord: {housing.tenancy?.landlord ?? "Private owner"}</span>
            <div className="row between small">
              <span className="muted">Service charge</span>
              <span className="mono">{naira(housing.tenancy?.service_charge ?? 0)}</span>
            </div>
            <div className="row between small">
              <span className="muted">Security, waste, maintenance</span>
              <span className="mono">
                {naira(housing.monthlyCharges.security + housing.monthlyCharges.waste + housing.monthlyCharges.maintenance)}
              </span>
            </div>
            <span className="section-label">Household</span>
            {housing.members.map((member) => (
              <div key={member.id} className="row between small">
                <span>{member.name}</span>
                <span className="muted">
                  {member.relation} · age {member.age}
                </span>
              </div>
            ))}
          </>
        ) : (
          <span className="small muted">No home on record.</span>
        )}
      </Card>

      <span className="section-label">Available homes</span>
      <div className="row" style={{ gap: 6 }}>
        {(["rent", "lease", "buy", "mortgage"] as const).map((mode) => (
          <button
            key={mode}
            className={`chip ${housingMode === mode ? "selected" : ""}`}
            onClick={() => setHousingMode(mode)}
          >
            {mode === "lease" ? "Lease" : mode === "buy" ? "Buy cash" : mode === "mortgage" ? "Mortgage" : "Rent"}
          </button>
        ))}
      </div>
      <span className="small muted">{housing.chargesNote}</span>
      {housing.listings.length === 0 ? (
        <Empty>No flat is free at the moment.</Empty>
      ) : (
        housing.listings.map((listing) => {
          const upfront =
            housingMode === "rent"
              ? (listing.monthly_payment ? listing.monthly_rent : listing.annual_rent) +
                listing.deposit +
                listing.agency_fee +
                listing.legal_fee +
                listing.agreement_fee +
                listing.service_charge
              : housingMode === "lease"
                ? listing.lease.advance + listing.legal_fee + listing.agreement_fee + listing.service_charge
                : housingMode === "buy"
                  ? listing.purchase_price +
                    Math.round(listing.purchase_price * 0.03) +
                    Math.round(listing.purchase_price * 0.015) +
                    listing.agreement_fee
                  : listing.mortgage.down +
                    Math.round(listing.purchase_price * 0.03) +
                    Math.round(listing.purchase_price * 0.015) +
                    listing.agreement_fee;
          return (
            <Collapse key={listing.id} title={listing.label} summary={`${naira(upfront)} up front`}>
              <div className="col" style={{ gap: 2 }}>
                <span className="small muted">
                  {listing.building} · {listing.neighbourhood} · {listing.bedrooms} bedroom
                  {listing.bedrooms === 1 ? "" : "s"}
                </span>
                <div className="row between small">
                  <span className="muted">Monthly rent</span>
                  <span className="mono">{naira(listing.monthly_rent)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Yearly rent</span>
                  <span className="mono">{naira(listing.annual_rent)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Deposit</span>
                  <span className="mono">{naira(listing.deposit)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Agency and legal</span>
                  <span className="mono">{naira(listing.agency_fee + listing.legal_fee + listing.agreement_fee)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Purchase price</span>
                  <span className="mono">{naira(listing.purchase_price)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Mortgage (monthly)</span>
                  <span className="mono">{naira(listing.mortgage.monthly)}</span>
                </div>
                <span className="small muted">
                  {listing.landlord} · {listing.monthly_payment ? "monthly rent accepted" : "yearly rent in advance only"}
                </span>
                <button
                  className="btn btn-sm btn-accent"
                  disabled={busy !== null}
                  onClick={() => {
                    if (housingMode === "rent" || housingMode === "lease") {
                      void rentHome(listing.id, housingMode).then(say);
                    } else {
                      void buyHome(listing.id, housingMode).then(say);
                    }
                  }}
                >
                  {housingMode === "rent"
                    ? `Rent · ${naira(upfront)} up front`
                    : housingMode === "lease"
                      ? `Lease · ${naira(upfront)}`
                      : housingMode === "buy"
                        ? `Buy · ${naira(upfront)}`
                        : `Mortgage · ${naira(upfront)} down`}
                </button>
                <span className="small muted">
                  After you pay, choose Move in to leave {housing.home?.building ?? "your current home"}. Kemi and the whole
                  family move with you.
                </span>
              </div>
            </Collapse>
          );
        })
      )}
    </div>
  );
}
