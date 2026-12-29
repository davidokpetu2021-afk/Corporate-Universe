import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { BackLink, Banner, Card, Empty, PageHead, Tabs } from "../components/Bits";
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

type LifeTab = "family" | "adoption";
const LIFE_FOCUS: Record<string, LifeTab> = {
  family: "family",
  adoption: "adoption",
};

const ROMANCE_STAGE_LABEL: Record<string, string> = {
  friend: "Friend",
  dating: "Dating",
  engaged: "Engaged",
  married: "Married",
};

export default function LifeScreen() {
  const state = useGameState();
  const [params] = useSearchParams();
  const focus = params.get("focus") ?? "";
  const navigate = useNavigate();
  const [tab, setTab] = useState<LifeTab>(LIFE_FOCUS[focus] ?? "family");
  useEffect(() => {
    // Old links and notices still point at the hospital and gym cards that
    // moved into the phone apps.
    if (focus === "hospital") {
      navigate("/phone/hospital", { replace: true });
      return;
    }
    if (focus === "gym") {
      navigate("/phone/gym", { replace: true });
      return;
    }
    const next = LIFE_FOCUS[focus];
    if (next) setTab(next);
  }, [focus, navigate]);
  const { busy, error, nameChild, startAdoption, clearAdoption, askOut, proposeMarriage, answerProposal, planWedding } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState(state.character.surname ?? "");
  const [venueId, setVenueId] = useState("");

  const family = state.family;
  const romance = state.romance;
  const adoption = state.adoption;
  const spouseFirst = (family?.spouse?.name ?? family?.kemi.name ?? "").split(" ")[0] || "her";

  const say = (line: string | null) => {
    if (line) setNotice(line);
  };

  return (
    <div className="page">
      <BackLink to="/">Home</BackLink>
      <PageHead title="Life" sub="Family and adoption" />

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <Tabs
        label="Life sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "family", label: "Family" },
          { id: "adoption", label: "Adoption" },
        ]}
      />

      {tab === "family" && family ? (
        <>
        <Card className="accent">
          <span className="section-label">Marriage</span>
          {family.spouse ? (
            <>
              <div className="row between">
                <span style={{ fontWeight: 650 }}>{family.spouse.name}</span>
                <span className="pill good">Married</span>
              </div>
              <span className="small muted">
                {family.spouse.role} {family.spouse.onLeave ? "· on maternity leave" : ""}
              </span>
              <div className="row between small">
                <span className="muted">Spouse account</span>
                <span className="mono">{naira(family.spouse.balance)}</span>
              </div>
              <div className="row between small">
                <span className="muted">Her monthly income</span>
                <span className="mono">{naira(family.spouse.monthlyIncome)}</span>
              </div>
            </>
          ) : (
            <>
              <div className="row between">
                <span style={{ fontWeight: 650 }}>Single</span>
                <span className="pill">Not married</span>
              </div>
              <span className="small muted">
                You are a bachelor. Kemi, Yetunde and Bisi are close friends who are open to a relationship.
              </span>
            </>
          )}
        </Card>

        {romance ? (
          <Card>
            <span className="section-label">Romance</span>
            {romance.spouse?.missedDays ? (
              <span className="small" style={{ color: "var(--accent)" }}>
                {romance.spouse.name} has not heard from you in {romance.spouse.missedDays} game days. Her affection is dropping. Send a message or spend time together.
              </span>
            ) : null}
            <span className="small muted">
              {romance.gateOpen
                ? `Proposals are open. A ring costs ${naira(romance.ringCost)}. The wedding is free.`
                : `You can propose after three game months, from ${shortDate(romance.gateAt)} (${romance.gateDaysLeft} game days). You can still ask a friend out now.`}
            </span>
            {romance.fiance ? (
              <div className="row" style={{ gap: 6, alignItems: "center" }}>
                <select
                  className="input grow"
                  aria-label="Wedding venue"
                  value={venueId || romance.venues[0]?.id}
                  onChange={(e) => setVenueId(e.target.value)}
                >
                  {romance.venues.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
                <button
                  className="btn btn-sm btn-accent"
                  disabled={busy !== null}
                  onClick={() => void planWedding(venueId || romance.venues[0]?.id, 7).then(say)}
                >
                  {romance.fiance.weddingAt ? "Move wedding" : "Plan wedding"} · 7 days
                </button>
              </div>
            ) : null}
            {romance.candidates.map((c) => (
              <div key={c.npc_id} className="col" style={{ gap: 4, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
                <div className="row between">
                  <span style={{ fontWeight: 650 }}>{c.name}</span>
                  <span className={`pill ${c.stage === "married" || c.stage === "engaged" ? "good" : ""}`}>
                    {ROMANCE_STAGE_LABEL[c.stage] ?? c.stage}
                  </span>
                </div>
                <span className="small muted">
                  {c.role} · trust {c.trust} · affection {c.affection}
                  {c.isKemi ? " · wants marriage most" : ""}
                  {c.stage === "dating" ? ` · dating ${c.datingDays} days` : ""}
                  {c.missedDays > 0 ? ` · misses you (${c.missedDays} days)` : ""}
                </span>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  {c.canAskOut ? (
                    <button className="btn btn-sm btn-accent" disabled={busy !== null} onClick={() => void askOut(c.npc_id).then(say)}>
                      Ask out
                    </button>
                  ) : null}
                  {c.proposedByHer ? (
                    <>
                      <button className="btn btn-sm btn-accent" disabled={busy !== null} onClick={() => void answerProposal(c.npc_id, true).then(say)}>
                        Say yes · {naira(romance.ringCost)}
                      </button>
                      <button className="btn btn-sm" disabled={busy !== null} onClick={() => void answerProposal(c.npc_id, false).then(say)}>
                        Not yet
                      </button>
                    </>
                  ) : null}
                  {c.stage === "dating" && !c.proposedByHer && c.canPropose ? (
                    <button className="btn btn-sm btn-accent" disabled={busy !== null} onClick={() => void proposeMarriage(c.npc_id).then(say)}>
                      Propose · {naira(romance.ringCost)}
                    </button>
                  ) : null}
                </div>
                {c.stage === "friend" && c.askReason ? <span className="small muted">{c.askReason}</span> : null}
                {c.stage === "dating" && !c.proposedByHer && !c.canPropose && c.proposeReason ? (
                  <span className="small muted">{c.proposeReason}</span>
                ) : null}
                {c.stage === "engaged" ? (
                  <span className="small muted">
                    {c.weddingAt ? `Wedding set for ${shortDate(c.weddingAt)}.` : "The engagement is set. Choose a venue and plan the wedding."}
                  </span>
                ) : null}
              </div>
            ))}
          </Card>
        ) : null}

        <Card className="accent">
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
                <Link className="btn btn-sm btn-accent" to="/phone/hospital">
                  Open Hospital app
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
                  aria-label="Child's first name"
                  placeholder="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
                <input
                  className="input"
                  aria-label="Child's surname"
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
                  Let {spouseFirst} name the baby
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
            )          ))}
        </Card>
        </>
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
              <Link className="btn btn-sm" to="/world/hope-harbour-orphanage">
                Open Hope Harbour on the map
              </Link>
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
              {adoption.atOrphanage ? (
                <button
                  className="btn btn-sm btn-accent"
                  disabled={busy !== null}
                  onClick={() => void startAdoption().then(say)}
                >
                  Start an adoption · {naira(adoption.totalFees)}
                </button>
              ) : (
                <>
                  <Link className="btn btn-sm btn-accent" to="/world/hope-harbour-orphanage">
                    Go to Hope Harbour
                  </Link>
                  <span className="small muted">
                    Hope Harbour is in Railway Quarters, Cullenia district. On the World map, search "Adoption home".
                  </span>
                </>
              )}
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
