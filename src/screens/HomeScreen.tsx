import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Avatar, Card, Collapse, Meter, PageHead } from "../components/Bits";
import { clock, gameDay, naira, shortDate } from "../lib/format";
import { nextStepFor } from "../lib/nextStep";
import { api } from "../lib/api";
import { WorkTasks } from "../components/Work";

const greeting = (hour: number) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

export default function HomeScreen() {
  const state = useGameState();
  const { liveNow, config, sleep, refresh, busy } = useGame();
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
  const week = state.weekly;
  const nextBill = state.bills
    .filter((b) => b.status !== "paid" && b.due_at)
    .sort((a, b) => Date.parse(String(a.due_at)) - Date.parse(String(b.due_at)))[0];
  const billMs = nextBill ? Date.parse(String(nextBill.due_at)) - Date.parse(liveNow) : 0;
  const billDays = Math.ceil(billMs / 86400_000);
  const billLateDays = Math.floor(-billMs / 86400_000);
  const billWhen = !nextBill
    ? ""
    : nextBill.overdue || billMs < 0
      ? billLateDays >= 1
        ? `Overdue by ${billLateDays} day${billLateDays === 1 ? "" : "s"}`
        : "Overdue"
      : billDays === 0
        ? "Due today"
        : billDays === 1
          ? "Due tomorrow"
          : `Due in ${billDays} days`;
  const foodValue = state.character.food ?? 100;
  const waterValue = state.character.hydration ?? 100;
  const lowNeed = energyValue <= 20 || foodValue <= 20 || waterValue <= 20;
  const atHome = state.character.location_id === homeLocation;
  const [careBusy, setCareBusy] = useState<string | null>(null);
  const [careNote, setCareNote] = useState<string | null>(null);

  const eatNow = async () => {
    if (careBusy) return;
    setCareBusy("eat");
    setCareNote(null);
    try {
      let mealId = "";
      let delivery = false;
      try {
        const menu = await api.meals();
        const meal = menu.meals.find((m) => m.available);
        if (meal) mealId = meal.id;
      } catch {
        // Not at a place that serves food; use delivery below.
      }
      if (!mealId) {
        const menu = await api.deliveryMeals();
        const meal = menu.meals.find((m) => m.available) ?? menu.meals[0];
        if (meal) {
          mealId = meal.id;
          delivery = true;
        }
      }
      if (!mealId) throw new Error("No meal is available now.");
      const result = await api.orderMeal(mealId, delivery);
      setCareNote(result.message);
      await refresh();
    } catch (e) {
      setCareNote(e instanceof Error ? e.message : "The meal did not go through.");
    } finally {
      setCareBusy(null);
    }
  };

  const sleepNow = async () => {
    if (careBusy) return;
    setCareBusy("sleep");
    setCareNote(null);
    const message = await sleep(5);
    if (message) setCareNote(message);
    setCareBusy(null);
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
        <Meter
          label={energyValue <= 39 ? `Energy · ${energyLabel}` : "Energy"}
          value={energyValue}
          tone={energyValue <= 19 ? "bad" : undefined}
        />
        <Meter label="Food" value={foodValue} tone="food" />
        <Meter label="Water" value={waterValue} />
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

      {lowNeed ? (
        <Card>
          <span className="section-label">Quick care</span>
          <span className="small muted">
            {atHome ? "Eat or sleep at home now." : "Order food now, or go home to sleep."}
          </span>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-accent grow"
              disabled={busy !== null || careBusy !== null}
              onClick={() => void eatNow()}
            >
              {careBusy === "eat" ? "Eating…" : atHome ? "Eat at home" : "Order food"}
            </button>
            {atHome ? (
              <button
                type="button"
                className="btn grow"
                disabled={busy !== null || careBusy !== null}
                onClick={() => void sleepNow()}
              >
                {careBusy === "sleep" ? "Sleeping…" : "Sleep 5h"}
              </button>
            ) : (
              <Link className="btn grow" to={`/world/${homeLocation}`}>
                Go home to sleep
              </Link>
            )}
          </div>
          {careNote ? (
            <span className="small muted" style={{ overflowWrap: "anywhere" }}>
              {careNote}
            </span>
          ) : null}
        </Card>
      ) : null}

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

      {nextBill ? (
        <Card>
          <div className="row between">
            <span className="section-label">Next bill</span>
            <span className="small muted">{billWhen}</span>
          </div>
          <div className="row between small">
            <span style={{ fontWeight: 650, overflowWrap: "anywhere" }}>{nextBill.title}</span>
            <span className="mono">{naira(nextBill.amount)}</span>
          </div>
          <span className="small muted">
            {nextBill.provider} · due {shortDate(nextBill.due_at)}
          </span>
          <Link className="btn btn-sm btn-block" to="/phone/bills">
            Open Bills
          </Link>
        </Card>
      ) : null}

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
            <Avatar name={p.name} npcId={p.npc_id} />
            <div className="grow col" style={{ gap: 6 }}>
              <div className="row between">
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>{p.name}</span>
                <span className="small muted truncate" style={{ maxWidth: 160 }}>
                  {p.role} · {p.gender_label ?? (p.gender === "female" ? "Woman" : "Man")}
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
