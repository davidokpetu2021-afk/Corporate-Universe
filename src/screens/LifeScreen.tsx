import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { BackLink, Banner, Card, Empty, Meter, PageHead, Tabs } from "../components/Bits";
import { naira, shortDate } from "../lib/format";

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

type LifeTab = "family" | "gym" | "adoption";
const LIFE_FOCUS: Record<string, LifeTab> = {
  family: "family",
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
    nameChild,
    startAdoption,
    clearAdoption,
  } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [gymId, setGymId] = useState(state.gym?.gyms[0]?.id ?? "gym-meridian");
  const [plan, setPlan] = useState("twice");
  const [programme, setProgramme] = useState("general");
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState(state.character.surname ?? "");

  const gym = state.gym;
  const family = state.family;
  const adoption = state.adoption;

  const say = (line: string | null) => {
    if (line) setNotice(line);
  };

  return (
    <div className="page">
      <BackLink to="/">Home</BackLink>
      <PageHead title="Life" sub="Family, gym and adoption" />

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <Tabs
        label="Life sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "family", label: "Family" },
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
