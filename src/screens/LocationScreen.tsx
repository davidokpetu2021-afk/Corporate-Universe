import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { BackLink, Card, PageHead } from "../components/Bits";
import { WorkTasks } from "../components/Work";
import { clock, naira, shortDate } from "../lib/format";
import { hoursText, isOpenNow } from "../lib/hours";

export default function LocationScreen() {
  const { locationId } = useParams();
  const { config, visit, purchase, busy, error, complainToHr, requestReview, completeOnboarding } = useGame();
  const state = useGameState();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<string | null>(null);
  const [hrTopic, setHrTopic] = useState<string>("salary");

  const location = config?.locations.find((l) => l.id === locationId);

  useEffect(() => {
    if (!location || !config || location.id === "palm-heights") return;
    if (!isOpenNow(config.locationHours?.[location.id], state.save.now, config.publicHolidays ?? [])) {
      navigate("/world", { replace: true });
    }
  }, [location, config, state.save.now, navigate]);

  if (!location) {
    return (
      <div className="page">
        <BackLink to="/world">World</BackLink>
        <Card>That location does not exist.</Card>
      </div>
    );
  }

  // Everyone in the building: managers, staff, clients and cleaners.
  const nearbyPeople = state.relationships
    .filter((r) => r.current_location === location.id)
    .sort((a, b) =>
      Number(b.is_contact) - Number(a.is_contact) ||
      Number(b.can_talk) - Number(a.can_talk) ||
      a.rank - b.rank ||
      a.name.localeCompare(b.name),
    );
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
      <PageHead title={location.name} sub={`${location.district} district · 2 hours per visit`} />
      <p className="small muted">Open {hoursText(config?.locationHours?.[location.id])}</p>

      {summary ? <div className="banner good">{summary}</div> : null}
      {error ? <div className="banner bad">{error}</div> : null}

      <Card>
        <div className="row between">
          <span className="section-label">Available actions</span>
          {state.character.location_id !== location.id ? (
            <button
              className="btn btn-sm btn-accent"
              disabled={busy !== null}
              onClick={async () => {
                const result = await visit(location.id);
                setSummary(result);
              }}
            >
              Travel here
            </button>
          ) : null}
        </div>
        {state.character.location_id !== location.id ? (
          <p className="card-text">Travel here first. Actions only work on site.</p>
        ) : (
          location.actions.map((action) => (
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
          ))
        )}
      </Card>

      <Card>
        <span className="section-label">People here</span>
        {state.character.location_id !== location.id ? (
          <p className="card-text">You are not in this building. Travel here to meet the people inside.</p>
        ) : (
          <>
        {nearbyPeople.length === 0 ? (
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
                  <div className="grow col">
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>
                      {p.name}
                      {p.extra ? <span className="pill" style={{ marginLeft: 6 }}>Resident</span> : null}
                      {p.is_contact ? <span className="pill accent" style={{ marginLeft: 6 }}>Contact</span> : null}
                    </span>
                    <span className="small muted">
                      {p.role}
                      {p.company_name ? ` · ${p.company_name}` : ""} · level {p.rank}
                    </span>
                  </div>
                  <span className={`pill ${!locked && !asleep ? "good" : ""}`}>
                    {locked ? "Locked" : asleep ? "Asleep" : p.busy ? "Busy" : "Talk"}
                  </span>
                </button>
              );
            })}
          </div>
        )}

          </>
        )}
      </Card>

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
          <p className="card-text">Meet your line manager and collect your access card. Needed for high-level company tasks.</p>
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
          <p className="small muted">Tasks, meetings and reviews for your role. Complain to HR from here.</p>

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
              <span className="muted">Performance</span>
              <span className="mono">{state.employment.performance ?? 50}/100</span>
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
            <button className="btn btn-sm btn-ghost" disabled={busy !== null} onClick={() => void requestReview()}>
              {busy === "review" ? "Reviewing…" : "Request review"}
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
                        await purchase(shop.id, item.category, 1);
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
            <span className="small muted">{school.level} · {school.type} · capacity {school.capacity}</span>
            <span className="small muted">Hours {school.openingHours}–{school.closingHours} · fee ₦{school.fee.toLocaleString()}</span>
            <span className="small muted">Facilities: {school.facilities.join(", ")}</span>
          </div>
        </Card>
      ) : null}

      {health ? (
        <Card>
          <span className="section-label">Health facility</span>
          <div className="col" style={{ gap: 4 }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{health.name}</span>
            <span className="small muted">{health.type.replace("_", " ")} · {health.emergency ? "emergency dept open 24/7" : "outpatient"}</span>
            <span className="small muted">Hours {health.openingHours}–{health.closingHours} · fee ₦{health.fee.toLocaleString()}</span>
            <span className="small muted">Services: {health.services.join(", ")}</span>
          </div>
        </Card>
      ) : null}

      {religious ? (
        <Card>
          <span className="section-label">Religious institution</span>
          <div className="col" style={{ gap: 4 }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{religious.name}</span>
            <span className="small muted">{religious.faith} · {religious.type} · {religious.size} · capacity {religious.capacity}</span>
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
            <span className="small muted">{sport.type.replace("_", " ")} · capacity {sport.capacity}</span>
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
            <span className="small muted">{civic.type.replace("_", " ")} · {civic.emergency ? "24/7 emergency" : "office hours"}</span>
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
            <span className="small muted">{corporate.type.replace("_", " ")} · capacity {corporate.capacity}</span>
            <span className="small muted">Hours {corporate.openingHours}–{corporate.closingHours}</span>
            <span className="small muted">Facilities: {corporate.facilities.join(", ")}</span>
          </div>
        </Card>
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
