import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Avatar, Card, Collapse, Empty, Meter, PageHead } from "../components/Bits";
import { clock, gameDay, naira, relativeTime, shortDate } from "../lib/format";
import { WorkTasks } from "../components/Work";

const greeting = (hour: number) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

export default function HomeScreen() {
  const state = useGameState();
  const { eat, sleep, busy, liveNow } = useGame();
  const [hours, setHours] = useState(4);
  const [notice, setNotice] = useState<string | null>(null);
  const personal = state.accounts.find((a) => a.kind === "personal");
  const unread = state.notifications.filter((n) => !n.read).length;
  const nextEvents = state.calendar
    .filter((e) => e.status === "scheduled")
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))
    .slice(0, 3);
  const people = [...state.relationships].sort((a, b) => b.trust + b.influence - (a.trust + a.influence)).slice(0, 3);
  const news = state.posts.slice(0, 3);
  const hour = new Date(liveNow).getUTCHours();
  const firstName = state.character.preferred_name || state.character.first_name;

  const doEat = async () => {
    setNotice(null);
    const message = await eat();
    if (message) setNotice(message);
  };

  const doSleep = async (place: "home" | "hotel") => {
    setNotice(null);
    const message = await sleep(place, place === "home" ? hours : Math.max(hours, 8));
    if (message) setNotice(message);
  };

  return (
    <div className="page">
      <PageHead
        title={`${greeting(hour)}, ${firstName}`}
        right={<span className="pill">Day {gameDay(liveNow)}</span>}
      />

      <Card className="accent">
        <div className="row between">
          <span className="section-label">Current objective</span>
          <span className="pill">{clock(liveNow)}</span>
        </div>
        <p style={{ fontWeight: 600, fontSize: 15.5 }}>{state.save.objective}</p>
        <Meter label="Energy" value={state.character.energy ?? 100} />
        <Meter label="Food" value={state.character.food ?? 100} tone="food" />
        {notice ? <div className="banner good">{notice}</div> : null}
        <div className="row" style={{ gap: 8 }}>
          <Link className="btn btn-accent grow" to="/phone">
            Phone
          </Link>
          <button className="btn grow" disabled={busy !== null} onClick={() => void doEat()}>
            {busy === "eat" ? "Eating…" : "Eat (₦3,000)"}
          </button>
        </div>
      </Card>

      <Collapse title="Sleep" summary={`Energy ${Math.round(state.character.energy ?? 100)}%`}>
        <div className="col" style={{ gap: 8 }}>
          <div className="row" style={{ gap: 8 }}>
            <select
              className="input"
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              aria-label="Hours of sleep"
            >
              {[1, 2, 3, 4, 5].map((h) => (
                <option key={h} value={h}>
                  {h} hour{h === 1 ? "" : "s"}
                </option>
              ))}
            </select>
            <button className="btn grow" disabled={busy !== null} onClick={() => void doSleep("home")}>
              {busy === "sleep" ? "Sleeping…" : "Sleep at home"}
            </button>
          </div>
          <button className="btn btn-block" disabled={busy !== null} onClick={() => void doSleep("hotel")}>
            {busy === "sleep" ? "Sleeping…" : "Sleep at a hotel (₦12,000)"}
          </button>
        </div>
      </Collapse>

      <div className="stat-grid">
        <div className="stat">
          <span className="stat-label">Cash</span>
          <span className="stat-value">{naira(personal?.balance ?? 0)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">{state.employment ? "Monthly salary" : "Income"}</span>
          <span className="stat-value">{state.employment ? naira(state.employment.salary) : "—"}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Unread</span>
          <span className="stat-value">{unread}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Contacts</span>
          <span className="stat-value">{state.relationships.length}</span>
        </div>
      </div>

      {state.employment && state.character.location_id === state.employment.company_location ? (
        <WorkTasks compact />
      ) : null}

      <Collapse title="Agenda" summary={`${nextEvents.length} upcoming`}>
        {nextEvents.length === 0 ? (
          <Empty>No scheduled events.</Empty>
        ) : (
          <div className="list">
            {nextEvents.map((e) => (
              <div key={e.id} className="list-item">
                <div className="col" style={{ width: 48 }}>
                  <span className="small mono" style={{ color: "var(--accent)" }}>
                    {shortDate(e.start_time)}
                  </span>
                  <span className="small muted">{clock(e.start_time)}</span>
                </div>
                <div className="grow col">
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>{e.title}</span>
                </div>
                <span className={`pill ${e.status === "overdue" ? "bad" : ""}`}>{e.type}</span>
              </div>
            ))}
          </div>
        )}
        <Link className="btn btn-sm btn-ghost" to="/phone/calendar">
          Calendar
        </Link>
      </Collapse>

      <Collapse title="Key relationships" summary={`${people.length} people`}>
        {people.map((p) => (
          <div key={p.id} className="row" style={{ gap: 12 }}>
            <Avatar name={p.name} />
            <div className="grow col" style={{ gap: 6 }}>
              <div className="row between">
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>{p.name}</span>
                <span className="small muted truncate" style={{ maxWidth: 130 }}>
                  {p.role}
                </span>
              </div>
              <Meter label="Trust" value={p.trust} />
            </div>
          </div>
        ))}
        <Link className="btn btn-sm btn-ghost" to="/people">
          All people
        </Link>
      </Collapse>

      <Collapse title="City feed" summary={`${news.length} posts`}>
        {news.map((post) => (
          <div key={post.id} className="col" style={{ gap: 4 }}>
            <div className="row between">
              <span style={{ fontWeight: 600, fontSize: 13 }}>{post.author_name}</span>
              <span className="small muted">{relativeTime(post.created_at, state.save.now)}</span>
            </div>
            <p className="card-text">{post.body}</p>
          </div>
        ))}
        <Link className="btn btn-sm btn-ghost" to="/phone/uniconnect">
          UniConnect
        </Link>
      </Collapse>
    </div>
  );
}
