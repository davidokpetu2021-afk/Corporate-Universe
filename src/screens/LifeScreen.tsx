import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { BackLink, Card, Collapse, Empty, Meter, PageHead, Tabs } from "../components/Bits";
import { naira, shortDate, clock } from "../lib/format";

const STAGE_LABEL: Record<string, string> = {
  "not-pregnant": "Not pregnant",
  suspected: "Pregnancy suspected",
  confirmed: "Pregnancy confirmed",
  first: "First trimester",
  second: "Second trimester",
  third: "Third trimester",
  labour: "Labour",
  delivery: "Delivery",
  postpartum: "Postpartum recovery",
  complete: "Complete",
};

type LifeTab = "family" | "home" | "hospital" | "gym" | "adoption";
const LIFE_FOCUS: Record<string, LifeTab> = {
  family: "family",
  home: "home",
  hospital: "hospital",
  gym: "gym",
  adoption: "adoption",
};

export default function LifeScreen() {
  const state = useGameState();
  const [params] = useSearchParams();
  const focus = params.get("focus") ?? "";
  const [tab, setTab] = useState<LifeTab>(LIFE_FOCUS[focus] ?? "family");
  useEffect(() => {
    const next = LIFE_FOCUS[focus];
    if (next) setTab(next);
  }, [focus]);
  const {
    busy,
    error,
    gymJoin,
    gymPay,
    gymCancel,
    gymTrain,
    rentHome,
    buyHome,
    moveInHome,
    payHospitalBill,
    nameChild,
    registerBirth,
    startAdoption,
    clearAdoption,
  } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [gymId, setGymId] = useState(state.gym?.gyms[0]?.id ?? "gym-meridian");
  const [plan, setPlan] = useState("twice");
  const [programme, setProgramme] = useState("general");
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState(state.character.surname ?? "");
  const [housingMode, setHousingMode] = useState<"rent" | "lease" | "buy" | "mortgage">("rent");

  const gym = state.gym;
  const housing = state.housing;
  const family = state.family;
  const hospital = state.hospital;
  const adoption = state.adoption;
  const unpaidHospital = family?.medicalBills.filter((bill) => bill.status === "unpaid").length ?? 0;

  const say = (line: string | null) => {
    if (line) setNotice(line);
  };

  return (
    <div className="page">
      <BackLink to="/">Home</BackLink>
      <PageHead title="Life" sub="Family, home, gym and hospital" />

      {notice ? <div className="banner good">{notice}</div> : null}
      {error ? <div className="banner bad">{error}</div> : null}

      <Tabs
        label="Life sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "family", label: "Family" },
          { id: "home", label: "Home" },
          { id: "hospital", label: "Hospital", badge: unpaidHospital > 0 ? unpaidHospital : undefined },
          { id: "gym", label: "Gym" },
          { id: "adoption", label: "Adoption" },
        ]}
      />

      {tab === "family" && family ? (
        <Card className="accent">
          <span className="section-label">Marriage</span>
          <div className="row between">
            <span style={{ fontWeight: 650 }}>{family.kemi.name}</span>
            <span className="pill good">Married</span>
          </div>
          <span className="small muted">
            {family.kemi.role} {family.kemi.onLeave ? "· on maternity leave" : ""}
          </span>
          <div className="row between small">
            <span className="muted">Her own account</span>
            <span className="mono">{naira(family.kemi.balance)}</span>
          </div>
          <div className="row between small">
            <span className="muted">Her monthly income</span>
            <span className="mono">{naira(family.kemi.monthlyIncome)}</span>
          </div>

          <span className="section-label">Pregnancy</span>
          {family.pregnancy ? (
            <div className="col" style={{ gap: 4 }}>
              <div className="row between">
                <span style={{ fontWeight: 600 }}>{STAGE_LABEL[family.pregnancy.stage] ?? family.pregnancy.stage}</span>
                <span className="pill">
                  {family.pregnancy.number === 1 ? "First pregnancy" : "Second pregnancy"}
                </span>
              </div>
              {family.pregnancy.weeks !== null ? (
                <span className="small muted">
                  Week {family.pregnancy.weeks} of 40 · {family.pregnancy.babies === 2 ? "twins expected" : "one baby expected"}
                  {family.pregnancy.dueAt ? ` · due ${shortDate(family.pregnancy.dueAt)}` : ""}
                </span>
              ) : (
                <span className="small muted">
                  {family.pregnancy.stage === "not-pregnant"
                    ? "The next pregnancy is planned after the marriage settles."
                    : "The baby has arrived. Hospital reports and bills are below."}
                </span>
              )}
              {family.pregnancy.stage === "labour" || family.pregnancy.stage === "delivery" ? (
                <Link className="btn btn-sm btn-accent" to={`/world/${family.pregnancy.hospitalId ?? "meridian-general-hospital"}`}>
                  Go to the hospital
                </Link>
              ) : null}
            </div>
          ) : (
            <span className="small muted">No pregnancy is active. The main story allows exactly two.</span>
          )}

          {family.pregnancy?.namingPending ? (
            <>
              <span className="section-label">Name the baby</span>
              <div className="row" style={{ gap: 8 }}>
                <input
                  className="input grow"
                  placeholder="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
                <input
                  className="input"
                  style={{ width: 110 }}
                  placeholder="Surname"
                  value={surname}
                  onChange={(e) => setSurname(e.target.value)}
                />
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button
                  className="btn btn-sm btn-accent grow"
                  disabled={busy !== null}
                  onClick={() => void nameChild(family.pregnancy!.id, firstName, surname, false).then(say)}
                >
                  Give this name
                </button>
                <button
                  className="btn btn-sm grow"
                  disabled={busy !== null}
                  onClick={() => void nameChild(family.pregnancy!.id, "", "", true).then(say)}
                >
                  Let Kemi name the baby
                </button>
              </div>
            </>
          ) : null}

          <span className="section-label">Children</span>
          {family.children.length === 0 ? (
            <Empty>No children yet.</Empty>
          ) : (
            family.children.map((child) => (
              <div key={child.id} className="row between small">
                <span>
                  {child.name} · {child.gender}
                </span>
                <span className="muted">{shortDate(child.birth_date)}</span>
              </div>
            ))
          )}

          {family.medicalBills.length > 0 ? (
            <>
              <span className="section-label">Medical bills</span>
              {family.medicalBills.map((bill) => (
                <div key={bill.id} className="col" style={{ gap: 2, marginBottom: 4 }}>
                  <div className="row between small">
                    <span>
                      {bill.title} · {naira(bill.amount)}
                    </span>
                    <span className={`pill ${bill.status === "paid" ? "good" : ""}`}>{bill.status.replace(/_/g, " ")}</span>
                  </div>
                  {bill.status === "unpaid" ? (
                    <button
                      className="btn btn-sm btn-accent"
                      disabled={busy !== null}
                      onClick={() => void payHospitalBill(bill.id).then(say)}
                    >
                      Pay {naira(bill.amount)} · {bill.hoursLeft}h left
                    </button>
                  ) : (
                    <span className="small muted">{bill.note ?? ""}</span>
                  )}
                </div>
              ))}
            </>
          ) : null}

          {family.upcoming.length > 0 ? (
            <>
              <span className="section-label">Next hospital visits for Kemi</span>
              {family.upcoming.map((visit) => (
                <div key={visit.id} className="row between small">
                  <span>{visit.type}</span>
                  <span className="muted">
                    {shortDate(visit.scheduled_at)} {clock(visit.scheduled_at)}
                  </span>
                </div>
              ))}
            </>
          ) : null}
        </Card>
      ) : null}

      {tab === "hospital" && hospital ? (
        <Card>
          <span className="section-label">Hospital</span>
          {!hospital.atHospital ? (
            <>
              <span className="small muted">{hospital.note}</span>
              <div className="row" style={{ gap: 8, marginTop: 6 }}>
                <Link className="btn btn-sm grow" to="/world/meridian-general-hospital">
                  Meridian General
                </Link>
                <Link className="btn btn-sm grow" to="/world/palm-grove-private-clinic">
                  Palm Grove Clinic
                </Link>
                <Link className="btn btn-sm grow" to="/world/railway-maternity-clinic">
                  Railway Maternity
                </Link>
              </div>
            </>
          ) : (
            <>
              <span className="small muted">{hospital.hospitalName}</span>
              {hospital.patients.length === 0 ? <Empty>No relative is under care here now.</Empty> : null}
              {hospital.patients.map((patient) => (
                <div key={patient.id} className="col" style={{ gap: 4, marginTop: 8 }}>
                  <div className="row between">
                    <span style={{ fontWeight: 650 }}>
                      {patient.patient_name} · {patient.relationship}
                    </span>
                    <span className="pill">{patient.department}</span>
                  </div>
                  <span className="small muted">
                    {patient.type.replace(/_/g, " ")} · {patient.status}
                    {patient.attended_at ? ` · seen ${shortDate(patient.attended_at)}` : ""}
                  </span>
                  <span className="small muted">Clinician: {patient.clinician}</span>
                  {patient.findings ? (
                    <div className="col" style={{ gap: 2 }}>
                      <span className="section-label">Report</span>
                      <span className="small">{patient.findings}</span>
                    </div>
                  ) : null}
                  {patient.instructions ? <span className="small muted">{patient.instructions}</span> : null}
                  {patient.follow_up_at ? (
                    <span className="small muted">Follow-up {shortDate(patient.follow_up_at)}</span>
                  ) : null}
                  {patient.type === "delivery" && patient.status === "completed" ? (
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void registerBirth(patient.id).then(say)}
                    >
                      Complete birth registration
                    </button>
                  ) : null}
                </div>
              ))}
            </>
          )}
          {hospital.patients.length > 0 || hospital.atHospital ? (
            <span className="small muted">Reports are above. Medical bills sit once in the family card.</span>
          ) : null}
        </Card>
      ) : null}

      {tab === "gym" && gym ? (
        <Card>
          <span className="section-label">Gym</span>
          <div className="row between small">
            <span className="muted">Fitness (cuts energy drain)</span>
            <span className="mono">{gym.fitness}% / 30%</span>
          </div>
          <Meter label="Fitness" value={(gym.fitness / 30) * 100} />
          <span className="small muted">
            Four gyms, sessions of {gym.sessionMinutes} minutes, open 06:00–20:00. Enrolment {naira(gym.enrolmentFee)}.
          </span>

          {gym.membership ? (
            <div className="col" style={{ gap: 4, marginTop: 8 }}>
              <div className="row between">
                <span style={{ fontWeight: 650 }}>
                  {gym.gyms.find((g) => g.id === gym.membership!.gym_id)?.name ?? gym.membership.gym_id}
                </span>
                <span className={`pill ${gym.membership.status === "active" ? "good" : "bad"}`}>
                  {gym.membership.status}
                </span>
              </div>
              <span className="small muted">
                {gym.membership.plan_label} · {gym.membership.programme_label} · max gain {gym.membership.maxGain}%
              </span>
              <span className="small muted">
                {gym.membership.sessionsThisWeek}/{gym.membership.weeklySessions} sessions this week · next charge{" "}
                {shortDate(gym.membership.next_due_at)}
              </span>
              <div className="row" style={{ gap: 8 }}>
                {gym.membership.status === "active" ? (
                  <button className="btn btn-sm btn-accent grow" disabled={busy !== null} onClick={() => void gymTrain().then(say)}>
                    Train now ({gym.sessionMinutes} min)
                  </button>
                ) : (
                  <button className="btn btn-sm btn-accent grow" disabled={busy !== null} onClick={() => void gymPay().then(say)}>
                    Pay {naira(gym.membership.monthly_fee)}
                  </button>
                )}
                <button className="btn btn-sm btn-ghost" disabled={busy !== null} onClick={() => void gymCancel().then(say)}>
                  Cancel
                </button>
              </div>
              {gym.attendance.length > 0 ? (
                <span className="small muted">
                  Last session {shortDate(gym.attendance[0].at)} · +{gym.attendance[0].gain}% fitness
                </span>
              ) : null}
            </div>
          ) : (
            <>
              <span className="section-label">Join a gym</span>
              <select className="input" value={gymId} onChange={(e) => setGymId(e.target.value)} aria-label="Choose a gym">
                {gym.gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} · {g.district}
                  </option>
                ))}
              </select>
              <div className="row" style={{ gap: 8, marginTop: 6 }}>
                <select className="input grow" value={plan} onChange={(e) => setPlan(e.target.value)} aria-label="Weekly plan">
                  {gym.plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} · {naira(p.monthlyFee)}/month
                    </option>
                  ))}
                </select>
                <select className="input grow" value={programme} onChange={(e) => setProgramme(e.target.value)} aria-label="Programme">
                  {gym.programmes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} · up to {p.maxGain}%
                    </option>
                  ))}
                </select>
              </div>
              <button
                className="btn btn-sm btn-accent"
                style={{ marginTop: 8 }}
                disabled={busy !== null}
                onClick={() => void gymJoin(gymId, plan, programme).then(say)}
              >
                Join · {naira(gym.enrolmentFee + (gym.plans.find((p) => p.id === plan)?.monthlyFee ?? 0))}
              </button>
            </>
          )}

          {gym.gyms.map((g) => {
            const selected = gym.membership?.gym_id === g.id;
            return (
              <div key={g.id} className="col" style={{ gap: 2, marginTop: 8 }}>
                <div className="row between small">
                  <span style={{ fontWeight: 600 }}>{g.name}</span>
                  <span className={`pill ${selected ? "good" : ""}`}>{g.openingHours}–{g.closingHours}</span>
                </div>
                <span className="small muted">{g.address}</span>
                <span className="small muted">Trainers: {g.trainers.join(", ")}</span>
                <span className="small muted">Equipment: {g.equipment.join(", ")}</span>
                <Link className="small" to={`/world/${g.locationId}`}>
                  Go to this gym ›
                </Link>
              </div>
            );
          })}
        </Card>
      ) : null}

      {tab === "home" && housing ? (
        <Card>
          {housing.pendingMoveIn ? (
            <div className="col" style={{ gap: 6, marginBottom: 10 }}>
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
            </div>
          ) : null}
          <span className="section-label">Home</span>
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
                      After you pay, choose Move in to leave {housing.home?.building ?? "your current home"}. Kemi and the whole family move with you.
                    </span>
                  </div>
                </Collapse>
              );
            })
          )}
        </Card>
      ) : null}

      {tab === "adoption" && adoption ? (
        <Card>
          <span className="section-label">Adoption</span>
          <div className="row between">
            <span style={{ fontWeight: 650 }}>{adoption.orphanageName}</span>
            <span className="pill">{adoption.capacity} children in care</span>
          </div>
          {adoption.adoption ? (
            <div className="col" style={{ gap: 4 }}>
              <div className="row between">
                <span style={{ fontWeight: 600 }}>{adoption.adoption.stageLabel}</span>
                <span className="pill">{adoption.adoption.approved === false ? "Refused" : "Open case"}</span>
              </div>
              {adoption.adoption.childName ? (
                <span className="small muted">
                  Child: {adoption.adoption.childName}
                  {adoption.adoption.childAge !== null ? ` · age ${adoption.adoption.childAge}` : ""}
                </span>
              ) : null}
              {adoption.adoption.waitUntil ? (
                <span className="small muted">Earliest court date: {shortDate(adoption.adoption.waitUntil)}</span>
              ) : null}
              {adoption.adoption.courtAt ? (
                <span className="small muted">Court: {shortDate(adoption.adoption.courtAt)}</span>
              ) : null}
              {adoption.adoption.note ? <span className="small muted">{adoption.adoption.note}</span> : null}
              <div className="col" style={{ gap: 2 }}>
                {adoption.steps.map((step) => (
                  <div key={step.id} className="row between small">
                    <span className={step.current ? "" : "muted"} style={step.current ? { fontWeight: 600 } : undefined}>
                      {step.done ? "✓ " : step.current ? "→ " : "· "}
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <span className="small muted">
                The home takes a slow, legal route: checks, a social worker, a home visit, a wait of 6 to 18 months and a
                court decision. Approval is not guaranteed.
              </span>
              <div className="row between small">
                <span className="muted">Checks and legal costs</span>
                <span className="mono">{naira(adoption.totalFees)}</span>
              </div>
              {adoption.past.map((past) => (
                <span key={past.started_at} className="small muted">
                  Last case: {past.child_name ?? "no match"} · {past.stage === "completed" ? "approved" : "refused"} ·{" "}
                  {shortDate(past.started_at)}
                </span>
              ))}
              <button
                className="btn btn-sm btn-accent"
                disabled={busy !== null || !adoption.atOrphanage}
                onClick={() => void startAdoption().then(say)}
              >
                {adoption.atOrphanage ? `Start an adoption · ${naira(adoption.totalFees)}` : "Go to Hope Harbour to start"}
              </button>
              {adoption.past.length > 0 ? (
                <button className="btn btn-sm" disabled={busy !== null} onClick={() => void clearAdoption().then(say)}>
                  Clear finished case
                </button>
              ) : null}
            </>
          )}
        </Card>
      ) : null}
    </div>
  );
}
