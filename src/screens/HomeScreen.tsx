import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useGame, useGameState } from "../state/GameContext";
import { Avatar, Card, Empty, PageHead, SectionLabel, Meter } from "../components/Bits";
import { clock, gameDay, naira, relativeTime, shortDate } from "../lib/format";
import { WorkTasks } from "../components/Work";

const greeting = (hour: number) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

export default function HomeScreen() {
  const state = useGameState();
  const { eat, busy, syncedAt } = useGame();
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const liveNow = new Date(Date.parse(state.save.now) + 6 * (Date.now() - syncedAt)).toISOString();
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

  return (
    <div className="page">
      <PageHead
        title={`${greeting(hour)}, ${firstName}`}
        sub={
          state.employment
            ? `${state.employment.role}, ${state.employment.company_name} (${state.employment.status})`
            : "Independent. No employer on file."
        }
      />

      <Card className="accent">
        <div className="row between">
          <span className="section-label">Current objective</span>
          <span className="pill">Day {gameDay(liveNow)} · {clock(liveNow)}</span>
        </div>
        <p style={{ fontWeight: 600, fontSize: 15.5 }}>{state.save.objective}</p>
        <Meter label="Energy" value={state.character.energy ?? 100} />
        <div className="row" style={{ gap: 8 }}>
          <Link className="btn btn-accent grow" to="/phone">
            Phone
          </Link>
          <button className="btn grow" disabled={busy !== null} onClick={() => void eat()}>
            {busy === "eat" ? "Eating…" : "Eat (₦3,000)"}
          </button>
        </div>
      </Card>

      <div className="stat-grid">
        <div className="stat">
          <span className="stat-label">Cash</span>
          <span className="stat-value">{naira(personal?.balance ?? 0)}</span>
          <span className="small muted">Personal wallet</span>
        </div>
        <div className="stat">
          <span className="stat-label">{state.employment ? "Monthly salary" : "Income"}</span>
          <span className="stat-value">{state.employment ? naira(state.employment.salary) : "—"}</span>
          <span className="small muted">{state.employment ? "Paid on the 25th" : "No salary yet"}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Unread</span>
          <span className="stat-value">{unread}</span>
          <span className="small muted">Phone notifications</span>
        </div>
        <div className="stat">
          <span className="stat-label">Contacts</span>
          <span className="stat-value">{state.relationships.length}</span>
          <span className="small muted">Persistent NPCs</span>
        </div>
      </div>

      {state.employment && state.character.location_id === state.employment.company_location ? (
        <WorkTasks compact />
      ) : state.employment ? (
        <Card className="flat">
          <span className="small muted">Work tasks show here only when you are at your workplace.</span>
        </Card>
      ) : null}

      <SectionLabel action={<Link className="small muted" to="/phone/calendar">Calendar</Link>}>Agenda</SectionLabel>
      <Card>
        {nextEvents.length === 0 ? (
          <Empty>No scheduled events. Advance time or visit the city.</Empty>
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
                  <span className="small muted">{e.detail}</span>
                </div>
                <span className={`pill ${e.status === "overdue" ? "bad" : ""}`}>{e.type}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <SectionLabel action={<Link className="small muted" to="/people">All people</Link>}>Key relationships</SectionLabel>
      <Card>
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
      </Card>

      <SectionLabel action={<Link className="small muted" to="/phone/uniconnect">UniConnect</Link>}>City feed</SectionLabel>
      <Card>
        {news.map((post) => (
          <div key={post.id} className="col" style={{ gap: 4 }}>
            <div className="row between">
              <span style={{ fontWeight: 600, fontSize: 13 }}>{post.author_name}</span>
              <span className="small muted">{relativeTime(post.created_at, state.save.now)}</span>
            </div>
            <p className="card-text">{post.body}</p>
          </div>
        ))}
      </Card>
    </div>
  );
}
