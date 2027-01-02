import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Avatar, BackLink, Banner, Card, Collapse, Meter, PageHead } from "../components/Bits";
import { WorkTasks } from "../components/Work";
import { clock, isWeekend, naira, shortDate } from "../lib/format";
import { hoursText, isOpenNow } from "../lib/hours";
import { api } from "../lib/api";
import type { MealOption } from "../types";

const MATERNITY_HOSPITALS = ["meridian-general-hospital", "palm-grove-private-clinic", "railway-maternity-clinic"];

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
// Eat and Sleep card loading animations run for five real seconds in the UI.
const ACTION_ANIM_MS = 5000;

/** Turn a data value such as "general_hospital" into "General Hospital". */
const prettyType = (value: string) =>
  String(value ?? "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
const countText = (value: number) => Number(value ?? 0).toLocaleString("en-NG");

/** Food and sleep actions that only appear inside the right building. */
function EatAndSleep({ locationId, onNotice }: { locationId: string; onNotice: (line: string) => void }) {
  const { sleep, busy, refresh } = useGame();
  const state = useGameState();
  const [meals, setMeals] = useState<{ place: string; meals: MealOption[] } | null>(null);
  const [mealId, setMealId] = useState("");
  const [hours, setHours] = useState(4);
  const [cooking, setCooking] = useState<{ name: string; home: boolean; place: string } | null>(null);
  const [sleeping, setSleeping] = useState<{ hours: number; hotel: boolean } | null>(null);

  const load = async () => {
    try {
      const data = await api.meals();
      setMeals(data);
      setMealId((current) => current || data.meals.find((m) => m.available)?.id || data.meals[0]?.id || "");
    } catch {
      setMeals(null);
    }
  };

  useEffect(() => {
    void load();
  }, [locationId]);

  const selected = meals?.meals.find((m) => m.id === mealId);
  const place = meals?.place;

  const order = async () => {
    if (!mealId || !selected || cooking || sleeping) return;
    const started = Date.now();
    setCooking({ name: selected.name, home: place === "home", place: place ?? "restaurant" });
    try {
      const result = await api.orderMeal(mealId);
      await wait(Math.max(0, ACTION_ANIM_MS - (Date.now() - started)));
      setCooking(null);
      onNotice(result.message);
      await load();
      await refresh();
    } catch (e) {
      const left = 900 - (Date.now() - started);
      if (left > 0) await wait(left);
      setCooking(null);
      onNotice(e instanceof Error ? e.message : "The meal did not go through.");
    }
  };

  const doSleep = async () => {
    if (sleeping || cooking) return;
    const started = Date.now();
    setSleeping({ hours, hotel: place === "hotel" });
    const message = await sleep(hours);
    const min = message ? ACTION_ANIM_MS : 900;
    await wait(Math.max(0, min - (Date.now() - started)));
    setSleeping(null);
    if (message) onNotice(message);
  };

  if (!meals) return null;

  const placeLabel = place === "home" ? "Home kitchen" : place === "hotel" ? "Hotel menu" : "Restaurant menu";
  const placeNote =
    place === "home"
      ? "Cook from what you have."
      : place === "hotel"
        ? "Room service from the hotel kitchen."
        : "Fresh from the kitchen.";
  const canOrder = busy === null && !cooking && !sleeping && Boolean(selected?.available);

  return (
    <>
      <Card className={cooking ? "action-card busy" : ""}>
        <div className="row between">
          <span className="section-label">Eat</span>
          <span className="pill accent">{placeLabel}</span>
        </div>
        <div className="row" style={{ gap: 12 }}>
          <div className="grow">
            <Meter label="Food" value={state.character.food ?? 100} tone="food" />
          </div>
          <div className="grow">
            <Meter label="Water" value={state.character.hydration ?? 100} />
          </div>
        </div>

        {cooking ? (
          <div className="action-stage" role="status" aria-live="polite">
            <div className="cook-art" aria-hidden="true">
              <span className="steam s1" />
              <span className="steam s2" />
              <span className="steam s3" />
              <span className="pot-lid" />
              <span className="pot-body" />
              <span className="flame f1" />
              <span className="flame f2" />
            </div>
            <div className="action-stage-copy">
              <strong>
                {cooking.home ? "Cooking" : "Preparing"} · {cooking.name}
              </strong>
              <span className="small muted">
                {cooking.home
                  ? "Cooking at home."
                  : cooking.place === "hotel"
                    ? "Room service is preparing your order."
                    : "The kitchen is preparing your order."}
              </span>
            </div>
            <div className="action-progress">
              <span style={{ animationDuration: `${ACTION_ANIM_MS}ms` }} />
            </div>
          </div>
        ) : (
          <>
            {meals.meals.length === 0 ? (
              <p className="card-text">Nothing is on the menu now.</p>
            ) : place === "home" ? (
              <select
                className="input"
                value={mealId ?? ""}
                onChange={(e) => setMealId(e.target.value)}
                aria-label="Choose a meal"
                disabled={sleeping !== null}
              >
                <option value="">Pick a meal</option>
                {meals.meals.map((m) => (
                  <option key={m.id} value={m.id} disabled={!m.available}>
                    {m.name} · Food +{m.nutrition ?? 0} · Water +{m.hydration ?? 0}{m.available ? "" : " (Out of stock)"}
                  </option>
                ))}
              </select>
            ) : (
              <div className="meal-list" role="radiogroup" aria-label="Choose a meal">
                {meals.meals.map((m) => {
                  const active = m.id === mealId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`meal-option ${active ? "selected" : ""} ${m.available ? "" : "unavailable"}`.trim()}
                      onClick={() => setMealId(m.id)}
                      disabled={sleeping !== null}
                    >
                      <span className="meal-radio" aria-hidden />
                      <span className="col grow" style={{ gap: 2 }}>
                        <span className="meal-name">{m.name}</span>
                        <span className="small muted">
                          Food +{m.nutrition ?? 0} · Water +{m.hydration ?? 0}
                          {m.available ? "" : " · Out of stock"}
                        </span>
                      </span>
                      <span className="mono meal-price">{naira(m.price)}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {selected ? (
              <div className="meal-detail">
                <span className="small muted">{placeNote}</span>
                {place === "home" ? (
                  <div className="row between small">
                    <span className="muted">From your kitchen</span>
                    <span className="mono">Free</span>
                  </div>
                ) : (
                  <div className="row between small">
                    <span className="muted">Price</span>
                    <span className="mono">{naira(selected.price)}</span>
                  </div>
                )}
              </div>
            ) : null}

            <button className="btn btn-accent btn-block" disabled={!canOrder} onClick={() => void order()}>
              {!selected
                ? place === "home" ? "Cook" : "Order"
                : !selected.available
                  ? "Not available today"
                  : place === "home"
                    ? "Cook"
                    : `Order · ${naira(selected.price)}`}
            </button>
          </>
        )}
      </Card>

      {place === "home" || place === "hotel" ? (
        <Card className={sleeping ? "action-card busy" : ""}>
          <div className="row between">
            <span className="section-label">Sleep</span>
            {sleeping ? <span className="pill accent">{sleeping.hours} hour{sleeping.hours === 1 ? "" : "s"}</span> : null}
          </div>
          {sleeping ? (
            <div className="action-stage" role="status" aria-live="polite">
              <div className="sleep-art" aria-hidden="true">
                <svg className="sleep-moon" viewBox="0 0 48 48">
                  <path d="M30 6a18 18 0 1 0 12 29 15 15 0 0 1-12-29Z" fill="#e8c684" />
                </svg>
                <span className="sleep-star ss1" />
                <span className="sleep-star ss2" />
                <span className="sleep-star ss3" />
                <span className="sleep-z sz1">z</span>
                <span className="sleep-z sz2">z</span>
                <span className="sleep-z sz3">Z</span>
              </div>
              <div className="action-stage-copy">
                <strong>
                  Sleeping · {sleeping.hours} hour{sleeping.hours === 1 ? "" : "s"}
                </strong>
                <span className="small muted">
                  Resting at {sleeping.hotel ? "the hotel" : "home"}. Energy is recovering.
                </span>
              </div>
              <div className="action-progress">
                <span style={{ animationDuration: `${ACTION_ANIM_MS}ms` }} />
              </div>
            </div>
          ) : (
            <div className="row sleep-row" style={{ gap: 8 }}>
              <select
                className="input grow"
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                aria-label="Hours of sleep"
                disabled={cooking !== null}
              >
                {(place === "hotel" ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4, 5]).map((h) => (
                  <option key={h} value={h}>
                    {h} hour{h === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
              <button className="btn btn-accent" disabled={busy !== null || cooking !== null} onClick={() => void doSleep()}>
                {place === "home" ? "Sleep" : `Book · ${naira(15000)}`}
              </button>
            </div>
          )}
        </Card>
      ) : null}
    </>
  );
}

export default function LocationScreen() {
  const { locationId } = useParams();
  const { config, visit, waitUntil, purchase, busy, error, complainToHr, requestReview, completeOnboarding } = useGame();
  const state = useGameState();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [summary, setSummary] = useState<string | null>(null);
  const [hrTopic, setHrTopic] = useState<string>("salary");

  const location = config?.locations.find((l) => l.id === locationId);
  const community = config?.communities?.find((c) => c.id === location?.communityId);
  const sameCommunity =
    community && community.id === config?.locations.find((l) => l.id === state.character.location_id)?.communityId;
  const moveLabel = sameCommunity ? "Visit" : "Travel here";

  // A care notification opens this hospital. If the player is already inside,
  // go straight to the family ward card. Otherwise the normal travel action stays.
  const careRequested = params.get("care") === "1" && MATERNITY_HOSPITALS.includes(locationId ?? "");
  useEffect(() => {
    if (location && careRequested && state.character.location_id === location.id) {
      navigate("/phone/hospital", { replace: true });
    }
  }, [location, careRequested, state.character.location_id, navigate]);

  if (!location) {
    return (
      <div className="page">
        <BackLink to="/world">World</BackLink>
        <Card>That location does not exist.</Card>
      </div>
    );
  }

  // Everyone in the building, contact or not.
  const nearbyPeople = [
    ...(state.locationPeople ?? state.relationships.filter((r) => r.current_location === location.id)),
  ].sort((a, b) =>
      Number(b.is_contact) - Number(a.is_contact) ||
      Number(b.can_talk) - Number(a.can_talk) ||
      a.rank - b.rank ||
      a.name.localeCompare(b.name),
    );
  // Fake crowd: people passing through who cannot be talked to.
  const crowd =
    state.character.location_id === location.id && state.locationCrowd?.open ? state.locationCrowd.people : [];
  const totalHere = nearbyPeople.length + crowd.length;
  const nearbyCompanies = state.companies.filter((c) => c.headquarters === location.id);
  const openRoles = state.vacancies.filter((v) => v.location_id === location.id);
  const personal = state.accounts.find((a) => a.kind === "personal");
  const shops = (config?.businesses ?? []).filter((b) => b.centreId === location.id);
  const school = (config?.schools ?? []).find((s) => s.locationId === location.id);
  const health = (config?.healthFacilities ?? []).find((h) => h.locationId === location.id);
  const religious = (config?.religiousInstitutions ?? []).find((r) => r.locationId === location.id);
  const sport = (config?.sportFacilities ?? []).find((s) => s.locationId === location.id);
  const civic = (config?.civicInstitutions ?? []).find((c) => c.locationId === location.id);
  const corporate = (config?.corporateLocations ?? []).find((c) => c.locationId === location.id);

  return (
    <div className="page">
      <BackLink to="/world">World</BackLink>
      <PageHead
        title={location.name}
        sub={community ? `${community.name} · ${location.district} district` : `${location.district} district`}
      />
      <p className="small muted">Open {hoursText(config?.locationHours?.[location.id])}</p>

      {summary ? <Banner tone="good">{summary}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <Card>
        <div className="row between">
          <span className="section-label">Available actions</span>
          {state.character.location_id !== location.id ? (
            <button
              className="btn btn-sm btn-accent"
              disabled={busy !== null}
              onClick={async () => {
                const started = Date.now();
                const result = await visit(location.id);
                await wait(Math.max(0, ACTION_ANIM_MS - (Date.now() - started)));
                setSummary(result);
              }}
            >
              {moveLabel}
            </button>
          ) : null}
        </div>
        {state.character.location_id !== location.id ? (
          <span className="small muted">{moveLabel} to use these actions.</span>
        ) : (
          <>
          {!isOpenNow(config?.locationHours?.[location.id], state.save.now, config?.publicHolidays ?? []) ? (
            <div className="row between" style={{ gap: 10 }}>
              <div className="col grow">
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>This place is closed now</span>
                <span className="small muted">Wait here until opening hours to use its services.</span>
              </div>
              <button
                className="btn btn-sm btn-accent"
                disabled={busy !== null}
                onClick={async () => {
                  const msg = await waitUntil("opening");
                  if (msg) setSummary(msg);
                }}
              >
                Wait until it opens
              </button>
            </div>
          ) : null}
          {new Date(state.save.now).getUTCHours() >= 10 && new Date(state.save.now).getUTCHours() < 19 ? (
            <div className="row between" style={{ gap: 10 }}>
              <div className="col grow">
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>Wait for the evening</span>
                <span className="small muted">Skip the day to 19:00. The lounges open then.</span>
              </div>
              <button
                className="btn btn-sm"
                disabled={busy !== null}
                onClick={async () => {
                  const msg = await waitUntil("evening");
                  if (msg) setSummary(msg);
                }}
              >
                Wait until evening
              </button>
            </div>
          ) : null}
          {location.actions.map((action) => (
            <div key={action.id} className="row between" style={{ gap: 10 }}>
              <div className="col grow">
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>{action.name}</span>
                <span className="small muted">{action.detail}</span>
              </div>
              <button
                className="btn btn-sm"
                disabled={busy !== null}
                onClick={async () => {
                  const result = await visit(location.id);
                  setSummary(result);
                }}
              >
                Go
              </button>
            </div>
          ))}
          </>
        )}
      </Card>

      <Collapse
        title="People here"
        summary={
          state.character.location_id !== location.id
            ? "Not here"
            : totalHere === 0
              ? "No one"
              : `${totalHere} ${totalHere === 1 ? "person" : "people"}`
        }
      >
        {state.character.location_id !== location.id ? (
          <span className="small muted">Travel here to meet people.</span>
        ) : totalHere === 0 ? (
          <p className="card-text">No one is in this building now.</p>
        ) : (
          <div className="list">
            {nearbyPeople.map((p) => {
              const locked = !p.can_talk;
              const asleep = p.online === false;
              return (
                <button
                  key={p.id}
                  className={`list-item ${locked || asleep ? "closed-card" : ""}`}
                  disabled={locked || asleep}
                  onClick={() => navigate(`/people/talk/${p.npc_id}`)}
                >
                  <Avatar name={p.name} npcId={p.npc_id} role={p.role} age={p.age} />
                  <div className="grow col">
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>
                      {p.name}
                      {p.extra ? <span className="pill" style={{ marginLeft: 6 }}>Resident</span> : null}
                      {p.is_contact ? <span className="pill accent" style={{ marginLeft: 6 }}>Contact</span> : null}
                    </span>
                    <span className="small muted">
                      {p.gender_label ?? (p.gender === "female" ? "Woman" : "Man")} · {p.role}
                      {p.company_name ? ` · ${p.company_name}` : ""} · level {p.rank}
                    </span>
                  </div>
                  <span className={`pill ${!locked && !asleep ? "good" : ""}`}>
                    {locked ? "Locked" : asleep ? "Asleep" : p.busy ? "Busy" : "Talk"}
                  </span>
                </button>
              );
            })}
            {crowd.length > 0 ? (
              <span className="small muted" style={{ marginTop: 4 }}>
                Passing through — you cannot talk to these people.
              </span>
            ) : null}
            {crowd.map((c) => (
              <div key={c.id} className="list-item">
                <Avatar name={c.name} size="sm" />
                <div className="grow col">
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>{c.name}</span>
                  <span className="small muted">
                    {c.role} · {c.activity}
                  </span>
                </div>
                <span className="pill">Crowd</span>
              </div>
            ))}
          </div>
        )}
      </Collapse>

      {openRoles.length > 0 ? (
        <Card>
          <span className="section-label">Vacancies here</span>
          {openRoles.map((v) => (
            <div key={v.id} className="col" style={{ gap: 2 }}>
              <span style={{ fontWeight: 600, fontSize: 13.5 }}>{v.title}</span>
              <span className="small muted">
                {v.company_name} · {naira(v.salary_min)} – {naira(v.salary_max)} / month
              </span>
            </div>
          ))}
        </Card>
      ) : null}

      {state.employment && state.character.location_id === location.id && state.employment.company_location === location.id && Number(state.employment.access_card ?? 0) === 0 && state.calendar.some((e) => e.title === "Onboarding session" && e.status === "scheduled") ? (
        <Card>
          <span className="section-label">Onboarding session</span>
          <button
            className="btn btn-sm btn-accent"
            disabled={busy !== null}
            onClick={async () => {
              const msg = await completeOnboarding();
              if (msg) setSummary(msg);
            }}
          >
            {busy === "onboard" ? "Completing…" : "Complete onboarding and collect access card"}
          </button>
        </Card>
      ) : null}

      {state.employment && state.character.location_id === location.id && state.employment.company_location === location.id ? (
        <Card>
          <span className="section-label">My desk</span>

          <span className="section-label">Position</span>
          <div className="col" style={{ gap: 2, marginBottom: 8 }}>
            <div className="row between small">
              <span className="muted">Role</span>
              <span style={{ fontWeight: 600 }}>{state.employment.role}</span>
            </div>
            <div className="row between small">
              <span className="muted">Department</span>
              <span>{state.employment.department}</span>
            </div>
            <div className="row between small">
              <span className="muted">Company</span>
              <span>{state.employment.company_name}</span>
            </div>
            <div className="row between small">
              <span className="muted">Industry</span>
              <span>{state.employment.industry}</span>
            </div>
            <div className="row between small">
              <span className="muted">Status</span>
              <span className="pill accent">{state.employment.status}</span>
            </div>
            <div className="row between small">
              <span className="muted">Access card</span>
              <span className={`pill ${Number(state.employment.access_card ?? 0) === 1 ? "good" : ""}`}>
                {Number(state.employment.access_card ?? 0) === 1 ? "Issued" : "Not issued"}
              </span>
            </div>
            <div className="row between small">
              <span className="muted">Salary</span>
              <span className="mono">{naira(state.employment.salary)} / month</span>
            </div>
            <div className="row between small">
              <span className="muted">Started</span>
              <span>{shortDate(state.employment.start_date)}</span>
            </div>
            <div className="row between small">
              <span className="muted">Performance this month</span>
              <span className="mono">{state.employment.performance ?? 0}/100</span>
            </div>
            <div className="row between small">
              <span className="muted">Company reputation</span>
              <span>{state.employment.company_reputation}</span>
            </div>
          </div>

          {(() => {
            const meetings = (state.calendar ?? [])
              .filter((e) => (e.type === "meeting" || e.type === "review") && e.status === "scheduled")
              .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))
              .slice(0, 6);
            if (meetings.length === 0) return null;
            return (
              <>
                <span className="section-label">Scheduled meetings</span>
                <div className="col" style={{ gap: 6, marginBottom: 8 }}>
                  {meetings.map((m) => (
                    <div key={m.id} className="row between small">
                      <div className="col" style={{ gap: 0 }}>
                        <span style={{ fontWeight: 600 }}>{m.title}</span>
                        <span className="small muted">{m.detail}</span>
                      </div>
                      <span className="small muted">
                        {shortDate(m.start_time)} {clock(m.start_time)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            );
          })()}

          <WorkTasks compact />
          <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <select
              className="input"
              aria-label="HR topic"
              style={{ flex: 1, minWidth: 140 }}
              value={hrTopic}
              onChange={(e) => setHrTopic(e.target.value)}
              disabled={busy !== null}
            >
              <option value="salary">Salary</option>
              <option value="work">Work</option>
              <option value="leave">Leave</option>
              <option value="vacation">Vacation</option>
            </select>
            <button
              className="btn btn-sm btn-ghost"
              disabled={busy !== null}
              onClick={async () => {
                const msg = await complainToHr(hrTopic);
                if (msg) setSummary(msg);
              }}
            >
              {busy === "hr" ? "Sending…" : "Complain to HR"}
            </button>
            <button
              className="btn btn-sm btn-ghost"
              disabled={busy !== null || isWeekend(state.save.now)}
              onClick={() => void requestReview()}
            >
              {busy === "review" ? "Reviewing…" : isWeekend(state.save.now) ? "Review opens Monday" : "Request review"}
            </button>
          </div>
        </Card>
      ) : null}

      {nearbyCompanies.length > 0 ? (
        <Card>
          <span className="section-label">Company offices</span>
          {nearbyCompanies.map((c) => (
            <div key={c.id} className="row between">
              <div className="col">
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>{c.name}</span>
                <span className="small muted">
                  {c.industry} · {c.employees.toLocaleString("en-NG")} staff
                </span>
              </div>
              <span className="pill">Rep {c.reputation}</span>
            </div>
          ))}
        </Card>
      ) : null}

      {shops.length > 0 ? (
        <Card>
          <span className="section-label">Shops here</span>
          {shops.map((shop) => (
            <div key={shop.id} className="col" style={{ gap: 6, marginBottom: 10 }}>
              <div className="row between">
                <span style={{ fontWeight: 650, fontSize: 13.5 }}>{shop.name}</span>
                <span className={`pill ${shop.condition === "healthy" ? "good" : ""}`}>{shop.condition}</span>
              </div>
              <span className="small muted">{shop.type} · {shop.openingHours}</span>
              <div className="list">
                {shop.inventory.map((item) => (
                  <div key={item.category} className="row between small" style={{ gap: 8 }}>
                    <span>
                      {item.category} · {naira(item.price)}
                      <span className="muted"> ({item.quantity} in stock)</span>
                    </span>
                    <button
                      className="btn btn-sm btn-accent"
                      disabled={busy !== null || item.quantity <= 0}
                      onClick={async () => {
                        const message = await purchase(shop.id, item.category, 1);
                        if (message) setSummary(message);
                      }}
                    >
                      Buy
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </Card>
      ) : null}

      {school ? (
        <Card>
          <span className="section-label">School</span>
          <div className="col" style={{ gap: 4 }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{school.name}</span>
            <span className="small muted">{prettyType(school.level)} · {prettyType(school.type)} · capacity {countText(school.capacity)}</span>
            <span className="small muted">Hours {school.openingHours}–{school.closingHours} · fee ₦{school.fee.toLocaleString()}</span>
            <span className="small muted">Facilities: {school.facilities.join(", ")}</span>
          </div>
        </Card>
      ) : null}

      {health ? (
        <Card className={careRequested ? "accent" : ""}>
          <span className="section-label">Health facility</span>
          <div className="col" style={{ gap: 4 }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{health.name}</span>
            <span className="small muted">{prettyType(health.type)} · {health.emergency ? "emergency dept open 24/7" : "outpatient"}</span>
            <span className="small muted">Hours {health.openingHours}–{health.closingHours} · fee ₦{health.fee.toLocaleString()}</span>
            <span className="small muted">Services: {health.services.join(", ")}</span>
          </div>
          {MATERNITY_HOSPITALS.includes(location.id) ? (
            <>
              {careRequested && state.character.location_id !== location.id ? (
                <div className="banner">Hospital care is here. Travel to this hospital to open the family ward.</div>
              ) : null}
              <Link className="btn btn-sm btn-accent" to="/phone/hospital">
                Open Hospital app
              </Link>
            </>
          ) : null}
        </Card>
      ) : null}

      {religious ? (
        <Card>
          <span className="section-label">Religious institution</span>
          <div className="col" style={{ gap: 4 }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{religious.name}</span>
            <span className="small muted">{prettyType(religious.faith)} · {prettyType(religious.type)} · {religious.size} · capacity {countText(religious.capacity)}</span>
            <span className="small muted">Hours {religious.openingHours}–{religious.closingHours}</span>
            <span className="small muted">Facilities: {religious.facilities.join(", ")}</span>
          </div>
        </Card>
      ) : null}

      {sport ? (
        <Card>
          <span className="section-label">Sports facility</span>
          <div className="col" style={{ gap: 4 }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{sport.name}</span>
            <span className="small muted">{prettyType(sport.type)} · capacity {countText(sport.capacity)}</span>
            <span className="small muted">Hours {sport.openingHours}–{sport.closingHours} · fee ₦{sport.fee.toLocaleString()}</span>
            <span className="small muted">Facilities: {sport.facilities.join(", ")}</span>
          </div>
        </Card>
      ) : null}

      {civic ? (
        <Card>
          <span className="section-label">Civic institution</span>
          <div className="col" style={{ gap: 4 }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{civic.name}</span>
            <span className="small muted">{prettyType(civic.type)} · {civic.emergency ? "24/7 emergency" : "office hours"}</span>
            <span className="small muted">Hours {civic.openingHours}–{civic.closingHours}</span>
            <span className="small muted">Services: {civic.services.join(", ")}</span>
          </div>
        </Card>
      ) : null}

      {corporate ? (
        <Card>
          <span className="section-label">Corporate location</span>
          <div className="col" style={{ gap: 4 }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{corporate.name}</span>
            <span className="small muted">{prettyType(corporate.type)} · capacity {countText(corporate.capacity)}</span>
            <span className="small muted">Hours {corporate.openingHours}–{corporate.closingHours}</span>
            <span className="small muted">Facilities: {corporate.facilities.join(", ")}</span>
          </div>
        </Card>
      ) : null}

      {state.character.location_id === location.id ? (
        <EatAndSleep locationId={location.id} onNotice={(line) => setSummary(line)} />
      ) : null}

      <Card className="flat">
        <div className="row between small">
          <span className="muted">Wallet</span>
          <span className="mono">{naira(personal?.balance ?? 0)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Time now</span>
          <span>{new Date(state.save.now).toUTCString().replace("GMT", "")}</span>
        </div>
      </Card>
    </div>
  );
}
