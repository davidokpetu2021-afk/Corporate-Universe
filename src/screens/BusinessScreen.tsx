import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Banner, Card, Collapse, Empty, PageHead, Stat, Tabs } from "../components/Bits";
import { clock, naira, shortDate } from "../lib/format";
import { CompanyOps } from "../components/Work";

const ADDRESS_IDS = ["market-row", "civic-square", "crown-district", "foundry-belt", "summit-centre", "vault-quarter"];

const STATUS_LABEL: Record<string, string> = {
  documents: "Paying registration documents",
  premises: "Securing premises",
  licensing: "Paying licences",
  operating: "Open for business",
  closed: "Closed",
  sold: "Sold",
};

export default function BusinessScreen() {
  const state = useGameState();
  const {
    config,
    registerBusiness,
    payBusinessDocument,
    acquirePremises,
    payBusinessLicence,
    businessAction,
    transfer,
    busy,
    error,
  } = useGame();
  const business = state.business;
  const registration = business?.registration ?? null;
  const setup = business?.setup;
  const owned = state.companies.find((c) => c.player_owned);
  const metrics = business?.metrics;
  const facilityLocation = registration?.operating_location ?? registration?.registered_address ?? null;
  const atFacility = Boolean(facilityLocation && state.character?.location_id === facilityLocation);
  const categories = setup?.categories ?? [];
  const personal = state.accounts.find((a) => a.kind === "personal");
  const companyAccount = state.accounts.find((a) => a.kind === "company");

  // Formation form
  const [categoryId, setCategoryId] = useState("");
  const [name, setName] = useState("");
  const [structure, setStructure] = useState("limited_company");
  const [ownership, setOwnership] = useState("sole");
  const [capital, setCapital] = useState("");
  const [locationId, setLocationId] = useState("market-row");
  const [operatingLocationId, setOperatingLocationId] = useState("market-row");
  const [notice, setNotice] = useState<string | null>(null);

  // Money and growth forms
  const [fundAmount, setFundAmount] = useState("");
  const [equipmentName, setEquipmentName] = useState("");
  const [loanAmount, setLoanAmount] = useState("500000");
  const [department, setDepartment] = useState("");
  const [tab, setTab] = useState<"overview" | "growth">("overview");
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const [confirmSell, setConfirmSell] = useState(false);

  const category = categories.find((c) => c.id === (categoryId || categories[0]?.id)) ?? categories[0];
  const addresses = useMemo(
    () => (setup?.addressOptions ?? []).filter((a) => config?.locations?.some((l) => l.id === a.id) || true),
    [setup, config],
  );
  const docTotal = (category?.documents ?? []).reduce((sum, d) => sum + d.fee, 0);
  const licenceTotal = (category?.licences ?? []).reduce((sum, l) => sum + l.fee, 0);

  const run = async (_label: string, fn: () => Promise<string | null>) => {
    setNotice(null);
    const message = await fn();
    if (message) setNotice(message);
  };

  return (
    <div className="page">
      <PageHead title="Business" />

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}
      {registration && registration.status === "operating" && !atFacility ? (
        <div className="banner">
          Visit your business premises to manage it. The phone app shows only a summary and analytics.
        </div>
      ) : null}

      {!registration ? (
        <>
          <Card>
            <Empty>
              You do not own a business. A business needs a category, a name, documents, premises and licences
              before it can trade. All fees here are simulated game values, not official government fees.
            </Empty>
          </Card>

          <Collapse title="Start a business" summary="Category, name, address, capital" defaultOpen className="accent">
            {categories.length === 0 ? (
              <Empty>Business categories are loading.</Empty>
            ) : (
              <div className="col" style={{ gap: 8 }}>
                <select
                  className="input"
                  aria-label="Business category"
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
                  aria-label="Business name"
                  placeholder="Business name"
                  value={name}
                  maxLength={40}
                  onChange={(e) => setName(e.target.value)}
                />
                <select className="input" aria-label="Business structure" value={structure} onChange={(e) => setStructure(e.target.value)}>
                  {(setup?.structures ?? []).map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
                <select className="input" aria-label="Ownership" value={ownership} onChange={(e) => setOwnership(e.target.value)}>
                  <option value="sole">Sole owner</option>
                  <option value="partnership">Partnership</option>
                  <option value="limited">Limited company with shares</option>
                </select>
                <span className="small muted">Registered address</span>
                <select className="input" aria-label="Registered address" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
                {config?.locations ? (
                  <select
                    className="input"
                    aria-label="Operating location"
                    value={operatingLocationId}
                    onChange={(e) => setOperatingLocationId(e.target.value)}
                  >
                    {config.locations
                      .filter((l) => ADDRESS_IDS.includes(l.id))
                      .map((l) => (
                        <option key={l.id} value={l.id}>Operate in {l.name}</option>
                      ))}
                  </select>
                ) : null}
                <input
                  className="input"
                  aria-label="Opening capital"
                  type="number"
                  placeholder={`Opening capital (min ${naira(category?.minCapital ?? 0)})`}
                  value={capital}
                  onChange={(e) => setCapital(e.target.value)}
                />
                {category ? (
                  <div className="col small muted" style={{ gap: 4 }}>
                    <span>
                      Documents for {category.label}: {naira(docTotal)} (simulated). Licences:{" "}
                      {naira(licenceTotal)} (simulated).
                    </span>
                    <span>{category.documents.map((d) => d.label).join("; ")}.</span>
                    <span>Capital is moved into the business account at incorporation, after the documents.</span>
                  </div>
                ) : null}
                <button
                  className="btn btn-accent btn-block"
                  style={{ whiteSpace: "normal" }}
                  disabled={busy !== null || name.trim().length < 3}
                  onClick={() =>
                    void run("register", () =>
                      registerBusiness({
                        categoryId: category?.id ?? "",
                        name,
                        structure,
                        capital: Number(capital || category?.minCapital || 0),
                        locationId,
                        operatingLocationId,
                        ownership,
                      }),
                    )
                  }
                >
                  {busy === "business" ? "Reserving…" : "Reserve the name (₦5,000 simulated)"}
                </button>
              </div>
            )}
          </Collapse>
        </>
      ) : (
        <>
          {registration.status === "operating" ? (
            <Tabs
              label="Business sections"
              value={tab}
              onChange={setTab}
              tabs={
                atFacility
                  ? [
                      { id: "overview", label: "Overview" },
                      { id: "growth", label: "Growth & operations" },
                    ]
                  : [{ id: "overview", label: "Overview" }]
              }
            />
          ) : null}

          {tab === "overview" ? (
            <>
          <Collapse
            title={registration.name}
            summary={`${STATUS_LABEL[registration.status] ?? registration.status} · ${registration.category_id.replace(/-/g, " ")}`}
            defaultOpen
            className="accent"
          >
            <div className="row between small">
              <span className="muted">Structure</span>
              <span>{registration.structure === "limited_company" ? "Limited company" : "Business name"}</span>
            </div>
            <div className="row between small">
              <span className="muted">Ownership</span>
              <span>{registration.ownership}</span>
            </div>
            {owned?.stakeholders && owned.stakeholders.length > 0 ? (
              <div className="col" style={{ gap: 4, marginTop: 6 }}>
                <span className="section-label">Stakeholders</span>
                {owned.stakeholders.map((s) => (
                  <div key={s.id} className="row between small">
                    <span>
                      {s.name}{s.position ? ` · ${s.position}` : ""}
                    </span>
                    <span className="mono">{s.pct}%</span>
                  </div>
                ))}
                <div className="row between small">
                  <span className="muted">Total</span>
                  <span className="mono">
                    {owned.stakeholders.reduce((sum, s) => sum + s.pct, 0)}%
                  </span>
                </div>
              </div>
            ) : null}
            <div className="row between small">
              <span className="muted">Opening capital</span>
              <span className="mono">{naira(registration.capital)}</span>
            </div>
            <div className="row between small">
              <span className="muted">Started</span>
              <span>{shortDate(registration.created_at)}</span>
            </div>
            {registration.opened_at ? (
              <div className="row between small">
                <span className="muted">Open since</span>
                <span>{shortDate(registration.opened_at)}</span>
              </div>
            ) : null}
            {(metrics?.blockers.length ?? 0) > 0 ? (
              <div className="col small" style={{ gap: 2, marginTop: 8 }}>
                <span className="section-label">Not open yet</span>
                {metrics!.blockers.map((line) => (
                  <span key={line} className="muted">• {line}</span>
                ))}
              </div>
            ) : null}
            {registration.status === "operating" ? (
              <div className="stat-grid" style={{ marginTop: 10 }}>
                <Stat label="Business cash" value={naira(metrics?.cash ?? 0, true)} />
                <Stat label="Revenue / month" value={naira(metrics?.monthlyRevenue ?? 0, true)} />
                <Stat label="Costs / month" value={naira((metrics?.monthlyExpenses ?? 0) + (metrics?.payroll ?? 0), true)} />
                <Stat label="Net / month" value={naira(metrics?.net ?? 0, true)} />
                <Stat label="Customers" value={registration.customers} />
                <Stat label="Valuation" value={naira(metrics?.valuation ?? 0, true)} />
              </div>
            ) : null}
          </Collapse>

          {atFacility && registration.documentList.some((d) => d.status !== "paid") ? (
            <Collapse title="Registration documents" summary={`${registration.documentList.filter((d) => d.status === "paid").length}/${registration.documentList.length} paid`} defaultOpen>
              {registration.documentList.map((doc) => (
                <div key={doc.id} className="row between" style={{ padding: "5px 0" }}>
                  <div className="col">
                    <span className="small" style={{ fontWeight: 600 }}>{doc.label}</span>
                    <span className="small muted">{doc.agency} · simulated fee {naira(doc.fee)}</span>
                  </div>
                  {doc.status === "paid" ? (
                    <span className="pill good">paid</span>
                  ) : (
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void run("doc", () => payBusinessDocument(doc.id))}
                    >
                      Pay {naira(doc.fee)}
                    </button>
                  )}
                </div>
              ))}
            </Collapse>
          ) : null}

          {atFacility && (registration.status === "premises" || (registration.status === "licensing" && !registration.premisesInfo)) ? (
            <Collapse title="Premises" summary="Rent, lease, buy, build or renovate" defaultOpen>
              {(setup?.premises ?? []).length === 0 ? <Empty>Premises options are loading.</Empty> : null}
              {(setup?.premises ?? []).map((option) => (
                <div key={option.id} className="col" style={{ gap: 2, padding: "6px 0" }}>
                  <div className="row between">
                    <span className="small" style={{ fontWeight: 650 }}>{option.label}</span>
                    <span className="pill">{naira(option.upfront, true)}</span>
                  </div>
                  <span className="small muted">{option.detail}</span>
                  <span className="small muted">
                    {option.monthlyRent > 0 ? `${naira(option.monthlyRent)} a month · ` : "No monthly rent · "}
                    capacity {Math.round(option.capacity * 100)}%
                  </span>
                  <button
                    className="btn btn-sm btn-accent"
                    disabled={busy !== null}
                    onClick={() => void run("premises", () => acquirePremises(option.id))}
                  >
                    Secure this premises
                  </button>
                </div>
              ))}
            </Collapse>
          ) : null}

          {registration.premisesInfo ? (
            <Card>
              <span className="section-label">Premises</span>
              <span className="small" style={{ fontWeight: 650 }}>{registration.premisesInfo.label}</span>
              <span className="small muted">
                {registration.premisesInfo.monthlyRent > 0
                  ? `${naira(registration.premisesInfo.monthlyRent)} rent each month`
                  : "Owned or leased outright"}
                {registration.premisesInfo.readyAt && registration.premisesInfo.readyAt !== registration.premisesInfo.acquiredAt
                  ? ` · ready ${shortDate(registration.premisesInfo.readyAt)}`
                  : ""}
              </span>
            </Card>
          ) : null}

          {atFacility && registration.licenceList.some((l) => l.status !== "paid") ? (
            <Collapse
              title="Licences and permits"
              summary={`${registration.licenceList.filter((l) => l.status === "paid").length}/${registration.licenceList.length} paid`}
              defaultOpen={registration.status === "licensing"}
            >
              <span className="small muted">
                Regulated sectors need extra permissions before the business can trade.
              </span>
              {registration.licenceList.map((licence) => (
                <div key={licence.id} className="row between" style={{ padding: "5px 0" }}>
                  <div className="col">
                    <span className="small" style={{ fontWeight: 600 }}>{licence.label}</span>
                    <span className="small muted">{licence.authority} · simulated fee {naira(licence.fee)}</span>
                  </div>
                  {licence.status === "paid" ? (
                    <span className="pill good">paid</span>
                  ) : (
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void run("licence", () => payBusinessLicence(licence.id))}
                    >
                      Pay {naira(licence.fee)}
                    </button>
                  )}
                </div>
              ))}
            </Collapse>
          ) : null}

          {atFacility && personal && companyAccount ? (
            <Collapse title="Fund the business" summary={naira(companyAccount.balance)}>
              <div className="row between small">
                <span className="muted">Wallet</span>
                <span className="mono">{naira(personal.balance)}</span>
              </div>
              <div className="row between small">
                <span className="muted">Business account</span>
                <span className="mono">{naira(companyAccount.balance)}</span>
              </div>
              <div className="col" style={{ gap: 8, marginTop: 8 }}>
                <input
                  className="input"
                  aria-label="Amount to move to the business account"
                  type="number"
                  placeholder="Amount"
                  value={fundAmount}
                  onChange={(e) => setFundAmount(e.target.value)}
                />
                <button
                  className="btn btn-accent btn-block"
                  disabled={busy !== null || !fundAmount}
                  onClick={() =>
                    void run("fund", async () => {
                      const message = await transfer(personal.id, companyAccount.id, Number(fundAmount));
                      if (message) setFundAmount("");
                      return message;
                    })
                  }
                >
                  {busy === "transfer" ? "Moving…" : "Move to business account"}
                </button>
              </div>
            </Collapse>
          ) : null}
            </>
          ) : null}

          {registration.status === "operating" ? (
            <>
              {tab === "overview" ? (
                <Card className="accent">
                  <span className="section-label">Boardroom</span>
                  <span className="small muted">
                    Board approvals change the budget, hiring, projects and payroll of this business.
                  </span>
                  <Link className="btn btn-sm btn-accent" to="/phone/boardportal" style={{ marginTop: 8 }}>
                    Open Boardroom
                  </Link>
                </Card>
              ) : (
                <>
              <Collapse title="Growth and finance" summary="Branches, staff, loans, investors" defaultOpen>
                <div className="col" style={{ gap: 10 }}>
                  <div className="row between">
                    <div className="col">
                      <span className="small" style={{ fontWeight: 600 }}>Open a branch</span>
                      <span className="small muted">Branches {registration.branches} · each raises capacity</span>
                    </div>
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void run("branch", () => businessAction("expand-branch"))}
                    >
                      Expand
                    </button>
                  </div>
                  <div className="row between">
                    <div className="col">
                      <span className="small" style={{ fontWeight: 600 }}>Buy equipment</span>
                      <span className="small muted">{registration.equipmentList.length} items · raises capacity</span>
                    </div>
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void run("equipment", () => businessAction("buy-equipment", { name: equipmentName }))}
                    >
                      Buy ₦250,000
                    </button>
                  </div>
                  <input
                    className="input"
                    aria-label="Equipment name"
                    placeholder="Equipment name (optional)"
                    value={equipmentName}
                    maxLength={40}
                    onChange={(e) => setEquipmentName(e.target.value)}
                  />
                  <span className="small muted">Staff</span>
                  <select className="input" aria-label="Staff department" value={department || state.departments[0]?.name || ""} onChange={(e) => setDepartment(e.target.value)}>
                    {state.departments.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name} · {d.headcount} staff
                      </option>
                    ))}
                  </select>
                  <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void run("hire", () => businessAction("hire", { department: department || state.departments[0]?.name }))}
                    >
                      Hire
                    </button>
                    {confirmDismiss ? (
                      <>
                        <button className="btn btn-sm btn-ghost" onClick={() => setConfirmDismiss(false)}>
                          Cancel
                        </button>
                        <button
                          className="btn btn-sm btn-danger"
                          disabled={busy !== null}
                          onClick={() => {
                            setConfirmDismiss(false);
                            void run("dismiss", () =>
                              businessAction("dismiss", { department: department || state.departments[0]?.name }),
                            );
                          }}
                        >
                          Confirm dismiss
                        </button>
                      </>
                    ) : (
                      <button className="btn btn-sm" disabled={busy !== null} onClick={() => setConfirmDismiss(true)}>
                        Dismiss
                      </button>
                    )}
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() =>
                        void run("manager", () =>
                          businessAction("promote-manager", {
                            department: department || state.departments[0]?.name,
                            name: equipmentName || undefined,
                          }),
                        )
                      }
                    >
                      Promote a manager
                    </button>
                  </div>
                  {owned && (owned.hiring_approved ?? 0) > 0 ? (
                    <span className="small" style={{ color: "var(--good)" }}>
                      The board approved {owned.hiring_approved} hire{owned.hiring_approved === 1 ? "" : "s"}. Hiring uses that approval.
                    </span>
                  ) : null}
                  <span className="small muted">Business loan</span>
                  <div className="row" style={{ gap: 6 }}>
                    <input
                      className="input"
                      aria-label="Business loan amount"
                      type="number"
                      value={loanAmount}
                      onChange={(e) => setLoanAmount(e.target.value)}
                    />
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void run("loan", () => businessAction("business-loan", { amount: Number(loanAmount) }))}
                    >
                      Borrow
                    </button>
                  </div>
                  <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void run("investor", () => businessAction("bring-investor"))}
                    >
                      Bring an investor
                    </button>
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void run("audit", () => businessAction("audit"))}
                    >
                      External audit
                    </button>
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void run("inspection", () => businessAction("inspection"))}
                    >
                      Regulatory inspection
                    </button>
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void run("dividend", () => businessAction("dividend"))}
                    >
                      Pay a dividend
                    </button>
                  </div>
                  {confirmSell ? (
                    <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                      <button className="btn btn-sm btn-ghost" onClick={() => setConfirmSell(false)}>
                        Cancel
                      </button>
                      <button
                        className="btn btn-sm btn-danger"
                        disabled={busy !== null}
                        onClick={() => {
                          setConfirmSell(false);
                          void run("sell", () => businessAction("sell-business"));
                        }}
                      >
                        Confirm sale
                      </button>
                    </div>
                  ) : (
                    <button
                      className="btn btn-sm btn-danger"
                      disabled={busy !== null}
                      onClick={() => setConfirmSell(true)}
                    >
                      Sell the business
                    </button>
                  )}
                  <span className="small muted">
                    Sale pays the valuation after debts and closes the company record. The action cannot be undone.
                  </span>
                </div>
              </Collapse>

              <Collapse title="Statements" summary={`${business?.statements.length ?? 0} months saved`}>
                {(business?.statements ?? []).length === 0 ? (
                  <Empty>The first monthly statement arrives after 30 game days of trading.</Empty>
                ) : null}
                {(business?.statements ?? []).map((row) => (
                  <div key={row.id} className="col" style={{ gap: 2, padding: "5px 0" }}>
                    <div className="row between small">
                      <span style={{ fontWeight: 600 }}>
                        {shortDate(row.period_from)} – {shortDate(row.period_to)}
                      </span>
                      <span className={`pill ${row.net >= 0 ? "good" : "bad"}`}>{naira(row.net, true)} net</span>
                    </div>
                    <span className="small muted">
                      Revenue {naira(row.revenue)} · payroll {naira(row.payroll)} · rent {naira(row.rent)} · tax{" "}
                      {naira(row.taxes)} · other {naira(row.other_expenses)} · {row.customers} customers
                    </span>
                  </div>
                ))}
              </Collapse>

              <CompanyOps />
                </>
              )}
            </>
          ) : null}

          {registration.status === "closed" || registration.status === "sold" ? (
            <Card>
              <span className="section-label">Closed</span>
              <span className="small muted">
                {registration.status === "sold"
                  ? `The business was sold. Sale price ${naira(metrics?.valuation ?? 0)} before debts. The record stays in your file.`
                  : "Trading stopped after losses. The company record and its debts stay on file."}
              </span>
            </Card>
          ) : null}

          <span className="small muted">
            Every fee on this page is a simulated game value. The game does not claim that these are official CAC or
            government charges. One trading month = 30 game days. Last game time seen: {clock(state.save.now)}.
          </span>
        </>
      )}
    </div>
  );
}
