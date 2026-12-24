import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Avatar, Card, Collapse, Meter, PageHead } from "../components/Bits";
import { clock, gameDay, naira } from "../lib/format";
import { nextStepFor } from "../lib/nextStep";
import { weeklySummary } from "../lib/weekly";
import { WorkTasks } from "../components/Work";

const greeting = (hour: number) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

export default function HomeScreen() {
  const state = useGameState();
  const { liveNow, config } = useGame();
  const energyValue = state.character.energy ?? 100;
  const energyLabel =
    [...(config?.energyStates ?? [])].sort((a, b) => b.min - a.min).find((s) => energyValue >= s.min)?.label ?? "Energy";
  const personal = state.accounts.find((a) => a.kind === "personal");
  const unread = state.notifications.filter((n) => !n.read).length;
  const people = [...state.relationships].sort((a, b) => b.trust + b.influence - (a.trust + a.influence)).slice(0, 3);
  const hour = new Date(liveNow).getUTCHours();
  const firstName = state.character.preferred_name || state.character.first_name;
  const homeLocation = state.housing?.home?.location_id ?? "ogene-villa";
  const nextStep = nextStepFor(state);
  const week = weeklySummary(state, liveNow);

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
        <Meter
          label={energyValue <= 39 ? `Energy · ${energyLabel}` : "Energy"}
          value={energyValue}
          tone={energyValue <= 19 ? "bad" : undefined}
        />
        <Meter label="Food" value={state.character.food ?? 100} tone="food" />
        <Meter label="Water" value={state.character.hydration ?? 100} />
        <div className="row" style={{ gap: 8 }}>
          <Link className="btn btn-accent grow" to="/phone">
            Phone
          </Link>
          <Link className="btn grow" to={`/world/${homeLocation}`}>
            Go home
          </Link>
          <Link className="btn grow" to="/life">
            Life
          </Link>
        </div>
      </Card>

      <Card>
        <span className="section-label">Next step</span>
        <p style={{ margin: 0, fontWeight: 650, fontSize: 15.5, overflowWrap: "anywhere" }}>{nextStep.title}</p>
        <p className="small muted" style={{ margin: 0, overflowWrap: "anywhere" }}>{nextStep.detail}</p>
        {nextStep.to && nextStep.cta ? (
          <Link className="btn btn-accent btn-block" to={nextStep.to}>
            {nextStep.cta}
          </Link>
        ) : null}
      </Card>

      <Card>
        <div className="row between">
          <span className="section-label">This week</span>
          <span className="small muted">Last {week.windowDays} days</span>
        </div>
        <div className="row between small">
          <span className="muted">Money in</span>
          <span className="mono">{naira(week.moneyIn)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Money out</span>
          <span className="mono">{naira(week.moneyOut)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Net</span>
          <span className="mono">
            {week.net < 0 ? "-" : "+"}
            {naira(Math.abs(week.net))}
          </span>
        </div>
        <div className="row between small">
          <span className="muted">Tasks done</span>
          <span>{week.tasksDone}</span>
        </div>
      </Card>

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
    </div>
  );
}
