import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Avatar, BackLink, Banner, Card, Collapse, Empty, PageHead, Tabs } from "../components/Bits";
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

/** Plain gender label used across the game. */
function genderLabel(gender: unknown): string {
  return String(gender ?? "").trim().toLowerCase() === "female" ? "Woman" : "Man";
}

/** Whole years between a birth date and the game clock. */
function ageFromBirth(birth: string, nowIso: string): number | null {
  const b = new Date(birth);
  const n = new Date(nowIso);
  if (Number.isNaN(b.getTime()) || Number.isNaN(n.getTime())) return null;
  let years = n.getUTCFullYear() - b.getUTCFullYear();
  const month = n.getUTCMonth() - b.getUTCMonth();
  if (month < 0 || (month === 0 && n.getUTCDate() < b.getUTCDate())) years -= 1;
  return Math.max(0, years);
}

type LifeTab = "family" | "romance" | "stories";
const LIFE_FOCUS: Record<string, LifeTab> = {
  family: "family",
  romance: "romance",
  stories: "stories",
  adoption: "family",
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
  const {
    busy,
    error,
    nameChild,
    startAdoption,
    adoptionConsent,
    adoptionPickChild,
    clearAdoption,
    withdrawAdoption,
    askOut,
    proposeMarriage,
    answerProposal,
    planWedding,
    bookHoneymoon,
    planDateNight,
    divorceMarriage,
    buyOutProperty,
    closureTalk,
  } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState(state.character.surname ?? "");
  const [venueId, setVenueId] = useState("");
  const [ringId, setRingId] = useState("");
  const [outfitId, setOutfitId] = useState("");
  const [vowStyleId, setVowStyleId] = useState("");
  const [guestDraft, setGuestDraft] = useState<string[] | null>(null);
  const [toastDraft, setToastDraft] = useState<string | null>(null);
  const [weddingDays, setWeddingDays] = useState(7);
  const [honeymoonId, setHoneymoonId] = useState("");
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [hangoutFor, setHangoutFor] = useState<{ npcId: string; name: string } | null>(null);
  const [ageGroup, setAgeGroup] = useState("child");

  const family = state.family;
  const romance = state.romance;
  const adoption = state.adoption;
  const spouseFirst = (family?.spouse?.name ?? family?.kemi.name ?? "").split(" ")[0] || "her";

  const rings = romance?.rings ?? [];
  const selectedRing = rings.find((r) => r.id === ringId) ?? rings[0];
  const outfits = romance?.outfits ?? [];
  const vowStyles = romance?.vowStyles ?? [];
  const honeymoons = romance?.honeymoons ?? [];
  const datePlaces = romance?.datePlaces ?? [];
  const plan = romance?.wedding;
  const savedGuestIds = plan?.guests.map((g) => g.npc_id) ?? [];
  const guestIds = guestDraft ?? savedGuestIds;
  const toastId = toastDraft ?? plan?.toastNpcId ?? "";
  const guestOptions = (romance?.candidates ?? []).filter(
    (c) => c.stage !== "engaged" && c.stage !== "married" && c.npc_id !== romance?.fiance?.id,
  );
  const selectedOutfit = outfitId || plan?.outfit || outfits[0]?.id || "classic";
  const selectedVow = vowStyleId || plan?.vowStyle || vowStyles[0]?.id || "memories";
  const toggleGuest = (id: string) => {
    setGuestDraft((prev) => {
      const base = prev ?? savedGuestIds;
      if (base.includes(id)) return base.filter((g) => g !== id);
      if (base.length >= 6) return base;
      return [...base, id];
    });
  };

  const say = (line: string | null) => {
    if (line) setNotice(line);
  };

  const selectedStory = (romance?.stories ?? []).find((s) => s.id === selectedStoryId) ?? null;

  if (selectedStory) {
    return (
      <div className="page" style={{ minHeight: "100vh" }}>
        <button className="back-link" onClick={() => setSelectedStoryId(null)}>
          Back to stories
        </button>
        <PageHead title={selectedStory.title} sub={shortDate(selectedStory.at)} />
        <Card>
          <div className="col" style={{ gap: 8 }}>
            {selectedStory.images && selectedStory.images.length > 0 ? (
              <div
                className="row"
                style={{ gap: 8, flexWrap: "wrap", justifyContent: "center" }}
              >
                {selectedStory.images.map((src, i) => (
                  <img
                    key={`img-${i}`}
                    src={src}
                    width={960}
                    height={540}
                    alt={`${selectedStory.title} scene`}
                    style={{
                      width: "100%",
                      maxWidth: 320,
                      height: "auto",
                      borderRadius: 8,
                      objectFit: "cover",
                      aspectRatio: "16 / 9",
                    }}
                  />
                ))}
              </div>
            ) : null}
            {selectedStory.lines.map((line, i) => (
              <span key={`line-${i}`} className="small">
                {line}
              </span>
            ))}
            {selectedStory.reactions && selectedStory.reactions.length > 0 ? (
              <>
                <span className="section-label">Reactions</span>
                {selectedStory.reactions.map((line, i) => (
                  <span key={`reaction-${i}`} className="small muted">
                    {line}
                  </span>
                ))}
              </>
            ) : null}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="page">
      <BackLink to="/">Home</BackLink>
      <PageHead title="Life" sub="Family, romance and stories" />

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <Tabs
        label="Life sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "family", label: "Family" },
          { id: "romance", label: "Romance" },
          { id: "stories", label: "Stories & divorce" },
        ]}
      />

      {tab === "family" && family ? (
        <>
        <Card className="accent">
          <span className="section-label">Marriage</span>
          {family.spouse ? (
            <>
              <div className="row between">
                <div className="row" style={{ gap: 10 }}>
                  <Avatar name={family.spouse.name} npcId={family.spouse.id} role={family.spouse.role} />
                  <span style={{ fontWeight: 650 }}>{family.spouse.name}</span>
                </div>
                <span className="pill good">Married</span>
              </div>
              <span className="small muted">
                {family.spouse.role} {family.spouse.onLeave ? "· on maternity leave" : ""}
              </span>
              <div className="list">
                <div className="list-item">
                  <span className="muted">Spouse account</span>
                  <span className="mono">{naira(family.spouse.balance)}</span>
                </div>
                <div className="list-item">
                  <span className="muted">Her monthly income</span>
                  <span className="mono">{naira(family.spouse.monthlyIncome)}</span>
                </div>
              </div>
              <span className="small muted">50:50 prenup signed during courtship.</span>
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
            <span className="small muted">No pregnancy is active.</span>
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
            <div className="list">
              {family.children.map((child) => (
                <div key={child.id} className="list-item">
                  <Avatar
                    name={child.name}
                    npcId={child.id}
                    size="sm"
                    role="Child"
                    age={ageFromBirth(child.birth_date, state.save.now)}
                  />
                  <span className="grow">
                    {child.name} · {genderLabel(child.gender)}
                  </span>
                  <span className="muted">{shortDate(child.birth_date)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {adoption ? (
          <Card className="accent">
            <span className="section-label">Adoption</span>
            <div className="row between">
              <span style={{ fontWeight: 650 }}>{adoption.orphanageName}</span>
              <span className="pill">{adoption.capacity} children in care</span>
            </div>
            {adoption.adoption ? (
              <div className="col" style={{ gap: 6 }}>
                <div className="row between">
                  <span style={{ fontWeight: 600 }}>{adoption.adoption.stageLabel}</span>
                  <span className="pill">{adoption.adoption.approved === false ? "Refused" : "Open case"}</span>
                </div>
                <span className="small muted">Form: wants a {adoption.adoption.preferredAgeLabel.toLowerCase()}</span>
                {adoption.adoption.spouseRequired ? (
                  adoption.adoption.spouseConsent === "given" ? (
                    <span className="small muted">{adoption.adoption.spouseName} signed the adoption consent.</span>
                  ) : (
                    <div className="col" style={{ gap: 4 }}>
                      <span className="small" style={{ color: "var(--accent)" }}>
                        {adoption.adoption.spouseConsent === "refused"
                          ? `${adoption.adoption.spouseName} did not sign the consent yet.`
                          : `A copy of the form went to ${adoption.adoption.spouseName}. She must consent before the case moves.`}
                      </span>
                      <button
                        className="btn btn-sm btn-accent"
                        disabled={busy !== null}
                        onClick={() => void adoptionConsent().then(say)}
                      >
                        Ask {spouseFirst} to sign the consent
                      </button>
                    </div>
                  )
                ) : (
                  <span className="small muted">You are a bachelor. No wife's consent is needed.</span>
                )}
                {adoption.adoption.childName ? (
                  <span className="small muted">
                    Child: {adoption.adoption.childName}
                    {adoption.adoption.childAge !== null ? ` · age ${adoption.adoption.childAge}` : ""}
                  </span>
                ) : null}
                {adoption.adoption.courtAt ? (
                  <span className="small">Next court date: {shortDate(adoption.adoption.courtAt)}</span>
                ) : adoption.adoption.waitUntil ? (
                  <span className="small">
                    Earliest court date: {shortDate(adoption.adoption.waitUntil)}. The court date is set after the waiting period.
                  </span>
                ) : null}
                {adoption.adoption.note ? <span className="small muted">{adoption.adoption.note}</span> : null}
                {!adoption.adoption.childName && adoption.adoption.availableChildren.length > 0 ? (
                  <>
                    <span className="section-label">Choose a child ({adoption.adoption.preferredAgeLabel})</span>
                    <div className="list">
                      {adoption.adoption.availableChildren.map((child) => (
                        <div key={child.id} className="list-item">
                          <Avatar name={child.name} npcId={child.id} size="sm" role="Child" age={child.age} />
                          <span className="small grow">
                            {child.name} · {genderLabel(child.gender)} · age {child.age}
                          </span>
                          <button
                            className="btn btn-sm btn-accent"
                            disabled={busy !== null}
                            onClick={() => void adoptionPickChild(child.id).then(say)}
                          >
                            Pick
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}
                {!adoption.adoption.childName &&
                adoption.adoption.availableChildren.length === 0 &&
                ["matching", "waiting"].includes(adoption.adoption.stage) ? (
                  <span className="small muted">No child matches your form right now. The home adds children over time.</span>
                ) : null}
                <Link className="btn btn-sm" to="/world/hope-harbour-orphanage">
                  Open Hope Harbour on the map
                </Link>
                {confirmWithdraw ? (
                  <div className="col" style={{ gap: 6 }}>
                    <span className="small" style={{ color: "var(--bad)" }}>
                      Stop this adoption? You pay a heavy fine of {naira(adoption.withdrawFine)}. The fees you paid are not
                      refunded. If a child was placed with you, the child returns to Hope Harbour.
                    </span>
                    <div className="row" style={{ gap: 8 }}>
                      <button
                        className="btn btn-sm btn-ghost"
                        disabled={busy !== null}
                        onClick={() => setConfirmWithdraw(false)}
                      >
                        Keep the case
                      </button>
                      <button
                        className="btn btn-sm btn-danger"
                        disabled={busy !== null}
                        onClick={() => {
                          setConfirmWithdraw(false);
                          void withdrawAdoption().then(say);
                        }}
                      >
                        Stop adoption · pay {naira(adoption.withdrawFine)}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    className="btn btn-sm btn-ghost"
                    disabled={busy !== null}
                    onClick={() => setConfirmWithdraw(true)}
                  >
                    Discontinue adoption
                  </button>
                )}
                <div className="col" style={{ gap: 2 }}>
                  {adoption.steps.map((step) => (
                    <div key={step.id} className="row between small" style={{ alignItems: "flex-start" }}>
                      <span
                        className={step.current ? "" : "muted"}
                        style={{ fontWeight: step.current ? 600 : undefined, minWidth: 0, overflowWrap: "anywhere" }}
                      >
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
                <span className="section-label">Adoption form</span>
                <label className="small muted" htmlFor="adoption-age-group">
                  Which age group do you want?
                </label>
                <select
                  id="adoption-age-group"
                  className="input"
                  value={ageGroup}
                  onChange={(e) => setAgeGroup(e.target.value)}
                >
                  {(adoption.ageGroups ?? []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
                {family.spouse ? (
                  <span className="small muted">
                    A copy of the form goes to {family.spouse.name}. She must consent before the case moves.
                  </span>
                ) : (
                  <span className="small muted">As a bachelor you do not need a wife's consent.</span>
                )}
                <div className="row between small">
                  <span className="muted">Checks and legal costs</span>
                  <span className="mono">{naira(adoption.totalFees)}</span>
                </div>
                {adoption.past.map((past) => (
                  <span key={past.started_at} className="small muted">
                    Last case: {past.child_name ?? "no match"} ·
                    {past.stage === "completed" ? "approved" : past.stage === "withdrawn" ? "stopped" : "refused"} ·{" "}
                    {shortDate(past.started_at)}
                  </span>
                ))}
                {adoption.atOrphanage ? (
                  <button
                    className="btn btn-sm btn-accent"
                    disabled={busy !== null}
                    onClick={() => void startAdoption(ageGroup).then(say)}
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
        </>
      ) : null}

      {tab === "romance" && romance ? (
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
          <div className="row" style={{ gap: 6 }}>
            <select
              className="input grow"
              aria-label="Ring"
              value={selectedRing?.id ?? ""}
              onChange={(e) => setRingId(e.target.value)}
            >
              {rings.map((r) => (
                <option key={r.id} value={r.id}>{r.name} · {naira(r.cost)}</option>
              ))}
            </select>
          </div>
          {romance.fiance ? (
            <div className="col" style={{ gap: 6, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
              <span style={{ fontWeight: 650 }}>Wedding with {romance.fiance.name}</span>
              <div className="row" style={{ gap: 6 }}>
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
                <select
                  className="input"
                  aria-label="Wedding day"
                  value={weddingDays}
                  onChange={(e) => setWeddingDays(Number(e.target.value))}
                >
                  {[3, 7, 14, 30].map((d) => (
                    <option key={d} value={d}>In {d} days</option>
                  ))}
                </select>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <select
                  className="input grow"
                  aria-label="Wedding outfit"
                  value={selectedOutfit}
                  onChange={(e) => setOutfitId(e.target.value)}
                >
                  {outfits.map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
                <select
                  className="input grow"
                  aria-label="Vows"
                  value={selectedVow}
                  onChange={(e) => setVowStyleId(e.target.value)}
                >
                  {vowStyles.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </div>
              <span className="small muted">Guests (up to 6)</span>
              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                {guestOptions.map((g) => (
                  <label key={g.npc_id} className="small" style={{ display: "flex", gap: 4, alignItems: "center" }}>
                    <input type="checkbox" checked={guestIds.includes(g.npc_id)} onChange={() => toggleGuest(g.npc_id)} />
                    {g.name.split(" ")[0]}
                  </label>
                ))}
              </div>
              {guestIds.length > 0 ? (
                <select
                  className="input"
                  aria-label="Toast speaker"
                  value={guestIds.includes(toastId) ? toastId : ""}
                  onChange={(e) => setToastDraft(e.target.value)}
                >
                  <option value="">Let the planner pick the toast</option>
                  {guestOptions
                    .filter((g) => guestIds.includes(g.npc_id))
                    .map((g) => (
                      <option key={g.npc_id} value={g.npc_id}>{g.name} gives the toast</option>
                    ))}
                </select>
              ) : null}
              {plan && plan.guests.length > 0 ? (
                <span className="small muted">
                  RSVP:{" "}
                  {plan.guests
                    .map(
                      (g) =>
                        `${g.name.split(" ")[0]} ${g.rsvp === "yes" ? "is coming" : g.rsvp === "no" ? "declined" : "maybe"}`,
                    )
                    .join(" · ")}
                </span>
              ) : null}
              <button
                className="btn btn-sm btn-accent"
                disabled={busy !== null}
                onClick={() =>
                  void planWedding(venueId || romance.venues[0]?.id, weddingDays, {
                    outfit: selectedOutfit,
                    vowStyle: selectedVow,
                    guests: guestIds,
                    toastNpcId: guestIds.includes(toastId) ? toastId : null,
                  }).then(say)
                }
              >
                {romance.fiance.weddingAt ? "Update wedding" : "Plan wedding"}
              </button>
              {romance.fiance.weddingAt ? (
                <span className="small muted">
                  Wedding set for {shortDate(romance.fiance.weddingAt)}. Come in your chosen outfit with your vows ready.
                </span>
              ) : null}
            </div>
          ) : null}
          {romance.spouse ? (
            <div className="col" style={{ gap: 6, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
              <span className="section-label">Marriage</span>
              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                <button
                  className="btn btn-sm"
                  disabled={busy !== null || romance.spouse.divorceSuggested}
                  onClick={() => void divorceMarriage("suggest").then(say)}
                >
                  {romance.spouse.divorceAttemptPending ? "Insist on divorce" : "Suggest divorce"}
                </button>
              </div>
            </div>
          ) : null}
          {romance.spouse && !plan?.honeymoon?.doneAt ? (
            <div className="col" style={{ gap: 6, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
              <span className="section-label">Honeymoon</span>
              {plan?.honeymoon ? (
                <span className="small muted">
                  {plan.honeymoon.name}
                  {plan.honeymoon.doneAt
                    ? ` · taken on ${shortDate(plan.honeymoon.doneAt)}`
                    : plan.honeymoon.at
                      ? ` · starts ${shortDate(plan.honeymoon.at)}`
                      : ""}
                </span>
              ) : (
                <span className="small muted">Not booked.</span>
              )}
              <div className="row" style={{ gap: 6 }}>
                <select
                  className="input grow"
                  aria-label="Honeymoon destination"
                  value={honeymoonId || honeymoons[0]?.id}
                  onChange={(e) => setHoneymoonId(e.target.value)}
                >
                  {honeymoons.map((h) => (
                    <option key={h.id} value={h.id}>{h.name} · {naira(h.cost)}</option>
                  ))}
                </select>
                <button
                  className="btn btn-sm btn-accent"
                  disabled={busy !== null}
                  onClick={() => void bookHoneymoon(honeymoonId || honeymoons[0]?.id).then(say)}
                >
                  Book honeymoon
                </button>
              </div>
            </div>
          ) : null}
          {romance.spouse?.divorceSuggested ? (
            <div className="col" style={{ gap: 6, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
              <span className="section-label">Divorce</span>
              <span className="small" style={{ color: "var(--accent)" }}>
                {romance.spouse.name} wants a divorce. She says the marriage has gone cold. The 50:50 prenup applies: she will take half of your shared cash and half of your company shares.
              </span>
              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                <button
                  className="btn btn-sm"
                  disabled={busy !== null}
                  onClick={() => void divorceMarriage("accept").then(say)}
                >
                  Agree to divorce
                </button>
                <button
                  className="btn btn-sm btn-accent"
                  disabled={busy !== null}
                  onClick={() => void divorceMarriage("decline").then(say)}
                >
                  Ask her to stay
                </button>
              </div>
            </div>
          ) : null}
          {romance.candidates.map((c) => (
            <div key={c.npc_id} className="col" style={{ gap: 4, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
              <div className="row between">
                <span style={{ fontWeight: 650 }}>{c.name}</span>
                <span className={`pill ${c.stage === "married" || c.stage === "engaged" ? "good" : ""}`}>
                  {c.exWife && c.exDaysLeft > 0 ? "Ex-wife" : (ROMANCE_STAGE_LABEL[c.stage] ?? c.stage)}
                </span>
              </div>
              <span className="small muted">
                {c.role} · age {c.age} · trust {c.trust} · affection {c.affection}
                {c.isKemi ? " · wants marriage most" : ""}
                {c.stage === "dating" ? ` · dating ${c.datingDays} days` : ""}
                {c.missedDays > 0 ? ` · misses you (${c.missedDays} days)` : ""}
              </span>
              {c.exWife && c.exDaysLeft > 0 ? (
                <span className="small muted">
                  You divorced {c.name.split(" ")[0]}. You cannot date her for {c.exDaysLeft} more game day
                  {c.exDaysLeft === 1 ? "" : "s"}. Her affection stays capped at 60 during the cool-off.
                </span>
              ) : null}
              {c.rivalName && c.exWife && c.rivalDaysLeft > 0 ? (
                <span className="small muted">
                  {c.name.split(" ")[0]} is careful about age and status. {c.rivalName} is asking about her. She will move on in {c.rivalDaysLeft} game day
                  {c.rivalDaysLeft === 1 ? "" : "s"} if you do not win her back.
                </span>
              ) : null}
              {c.availability === "attached-closed" ? (
                <span className="small muted">
                  {c.name.split(" ")[0]} is {c.partnerStatus === "engaged" ? "engaged" : "married"} to {c.partnerName}. She will not date anyone else.
                </span>
              ) : null}
              {c.availability === "attached-open" && !c.leftPartner ? (
                <span className="small muted">
                  {c.name.split(" ")[0]} is {c.partnerStatus === "separated" ? "married but separated" : "in a relationship"}. She can compromise, but only for deep trust.
                </span>
              ) : null}
              {c.availability === "chosen" ? (
                <span className="small muted">{c.name.split(" ")[0]} left her old partner for you.</span>
              ) : null}
              {c.availability === "taken" ? (
                <span className="small muted">
                  {c.name.split(" ")[0]} is engaged to {c.partnerName}. She moved on.
                </span>
              ) : null}
              {c.rivalName && c.rivalDaysLeft > 0 ? (
                <span className="small" style={{ color: "var(--accent)" }}>
                  {c.rivalName} is asking about her. She will move on in {c.rivalDaysLeft} game day
                  {c.rivalDaysLeft === 1 ? "" : "s"} if you do not propose.
                </span>
              ) : null}
              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                {c.canAskOut ? (
                  <button className="btn btn-sm btn-accent" disabled={busy !== null} onClick={() => void askOut(c.npc_id).then(say)}>
                    Ask out
                  </button>
                ) : null}
                {c.proposedByHer ? (
                  <>
                    <button
                      className="btn btn-sm btn-accent"
                      disabled={busy !== null}
                      onClick={() => void answerProposal(c.npc_id, true, selectedRing?.id).then(say)}
                    >
                      Say yes · {naira(selectedRing?.cost ?? romance.ringCost)}
                    </button>
                    <button className="btn btn-sm" disabled={busy !== null} onClick={() => void answerProposal(c.npc_id, false).then(say)}>
                      Not yet
                    </button>
                  </>
                ) : null}
                {c.stage === "dating" && !c.proposedByHer && c.canPropose ? (
                  <button
                    className="btn btn-sm btn-accent"
                    disabled={busy !== null}
                    onClick={() => void proposeMarriage(c.npc_id, selectedRing?.id).then(say)}
                  >
                    Propose · {naira(selectedRing?.cost ?? romance.ringCost)}
                  </button>
                ) : null}
                {["dating", "engaged", "married"].includes(c.stage) && datePlaces.length > 0 ? (
                  <button
                    className="btn btn-sm"
                    disabled={busy !== null}
                    onClick={() => setHangoutFor({ npcId: c.npc_id, name: c.name })}
                  >
                    Hangout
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

      {tab === "stories" && romance ? (
        <>
        <Card>
          <span className="section-label">Stories</span>
          {(romance.stories ?? []).length === 0 ? (
            <Empty>No stories yet.</Empty>
          ) : (
            <div className="list">
              {(romance.stories ?? []).map((s) => (
                <div key={s.id} className="list-item" style={{ cursor: "pointer" }} onClick={() => setSelectedStoryId(s.id)}>
                  <span className="small grow">{s.title}</span>
                  <span className="muted small">{shortDate(s.at)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {romance.buyouts.length > 0 ? (
          <Card>
            <span className="section-label">Property buyout</span>
            <div className="list">
              {romance.buyouts.map((b) => (
                <div key={b.assetId} className="list-item">
                  <span className="small grow">{b.name} · full value {naira(b.currentValue + b.cost)}</span>
                  <button
                    className="btn btn-sm"
                    disabled={busy !== null}
                    onClick={() => void buyOutProperty(b.assetId).then(say)}
                  >
                    Buy out · {naira(b.cost)}
                  </button>
                </div>
              ))}
            </div>
          </Card>
        ) : null}

        {romance.divorceTalk ? (
          <Card>
            <span className="section-label">Divorce talk</span>
            <Collapse title={`Divorce talk · ${shortDate(romance.divorceTalk.at)}${romance.divorceTalk.npcName ? ` · ${romance.divorceTalk.npcName}` : ""}`} defaultOpen={false}>
              {romance.divorceTalk.lines.map((line, i) => (
                <span key={`divorce-talk-${i}`} className="small">{line}</span>
              ))}
              {!romance.closureTalk ? (
                <button
                  className="btn btn-sm"
                  disabled={busy !== null}
                  onClick={() => void closureTalk().then(say)}
                >
                  Closure talk
                </button>
              ) : null}
            </Collapse>
          </Card>
        ) : null}

        {romance.closureTalk ? (
          <Card>
            <span className="section-label">Closure talk</span>
            <Collapse title={`Closure talk · ${shortDate(romance.closureTalk.at)}${romance.closureTalk.npcName ? ` · ${romance.closureTalk.npcName}` : ""}`} defaultOpen={false}>
              {romance.closureTalk.lines.map((line, i) => (
                <span key={`closure-talk-${i}`} className="small">{line}</span>
              ))}
            </Collapse>
          </Card>
        ) : null}
        </>
      ) : null}

      {hangoutFor ? (
        <div
          className="modal-backdrop"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 50,
            padding: 16,
          }}
          onClick={() => setHangoutFor(null)}
        >
          <div
            className="card"
            style={{ maxWidth: 420, width: "100%", maxHeight: "80vh", overflowY: "auto" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row between">
              <span className="section-label">Hangout with {hangoutFor.name.split(" ")[0]}</span>
              <button className="btn btn-sm btn-ghost" onClick={() => setHangoutFor(null)}>
                Close
              </button>
            </div>
            <span className="small muted">A date night is a type of hangout. Pick an idea.</span>
            <div className="list">
              {datePlaces.map((p) => (
                <div key={p.id} className="list-item" style={{ gap: 8 }}>
                  <div className="col grow" style={{ gap: 2 }}>
                    <span className="small" style={{ fontWeight: 600 }}>
                      {p.name}{" "}
                      <span className="pill" style={{ marginLeft: 4 }}>
                        {p.kind === "hangout" ? "Hangout" : "Date night"}
                      </span>
                    </span>
                    <span className="small muted">{p.detail}</span>
                  </div>
                  <button
                    className="btn btn-sm btn-accent"
                    disabled={busy !== null}
                    onClick={() => {
                      const target = hangoutFor;
                      setHangoutFor(null);
                      void planDateNight(target.npcId, p.id).then(say);
                    }}
                  >
                    Pick · {naira(p.cost)}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}