import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty, Meter } from "../../../components/Bits";
import { naira, shortDate } from "../../../lib/format";

export function GymApp() {
  const state = useGameState();
  const { gymJoin, gymPay, gymCancel, gymTrain, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const gym = state.gym;
  const [gymId, setGymId] = useState(gym?.gyms[0]?.id ?? "gym-meridian");
  const [plan, setPlan] = useState("twice");
  const [programme, setProgramme] = useState("general");

  if (!gym) {
    return (
      <div className="col" style={{ gap: 10 }}>
        <Empty>No gym record yet.</Empty>
      </div>
    );
  }

  const say = (line: string | null) => {
    if (line) setNotice(line);
  };
  const membership = gym.membership;
  const gymName = membership ? gym.gyms.find((g) => g.id === membership.gym_id)?.name ?? membership.gym_id : null;
  const programmeLabel = (id: string) => gym.programmes.find((p) => p.id === id)?.label ?? id;
  const active = membership?.status === "active";

  return (
    <div className="col" style={{ gap: 10 }}>
      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      <Card className="accent">
        <span className="section-label">Fitness metrics</span>
        <div className="row between small">
          <span className="muted">Fitness (cuts energy drain)</span>
          <span className="mono">
            {gym.fitness}% / {gym.maxFitness}%
          </span>
        </div>
        <Meter label="Fitness" value={(gym.fitness / gym.maxFitness) * 100} />
        <span className="small muted">
          Sessions are {gym.sessionMinutes} minutes. Gyms are open 06:00–20:00. Enrolment {naira(gym.enrolmentFee)}.
        </span>
      </Card>

      <Card>
        <span className="section-label">Membership</span>
        {membership ? (
          <>
            <div className="row between">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{gymName}</span>
              <span className={`pill ${active ? "good" : "bad"}`}>{membership.status}</span>
            </div>
            <span className="small muted">
              {membership.plan_label} · {membership.programme_label} · max gain {membership.maxGain}%
            </span>
            <div className="row between small">
              <span className="muted">This week</span>
              <span>
                {membership.sessionsThisWeek}/{membership.weeklySessions} sessions
              </span>
            </div>
            <div className="row between small">
              <span className="muted">Next charge</span>
              <span>
                {shortDate(membership.next_due_at)} · {naira(membership.monthly_fee)}
              </span>
            </div>
            <div className="row" style={{ gap: 8, marginTop: 6 }}>
              {active ? (
                <button
                  className="btn btn-sm btn-accent grow"
                  disabled={busy !== null}
                  onClick={() => void gymTrain().then(say)}
                >
                  Train now ({gym.sessionMinutes} min)
                </button>
              ) : (
                <button
                  className="btn btn-sm btn-accent grow"
                  disabled={busy !== null}
                  onClick={() => void gymPay().then(say)}
                >
                  Pay {naira(membership.monthly_fee)}
                </button>
              )}
              <button
                className="btn btn-sm btn-ghost"
                disabled={busy !== null}
                onClick={() => void gymCancel().then(say)}
              >
                Cancel
              </button>
            </div>
            <span className="small muted">Train at the gym building in World. Travel there first.</span>
          </>
        ) : (
          <>
            <span className="small muted">Join a gym to start training.</span>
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
              <select
                className="input grow"
                value={programme}
                onChange={(e) => setProgramme(e.target.value)}
                aria-label="Programme"
              >
                {gym.programmes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} · up to {p.maxGain}%
                  </option>
                ))}
              </select>
            </div>
            <button
              className="btn btn-sm btn-accent btn-block"
              style={{ marginTop: 8 }}
              disabled={busy !== null}
              onClick={() => void gymJoin(gymId, plan, programme).then(say)}
            >
              Join · {naira(gym.enrolmentFee + (gym.plans.find((p) => p.id === plan)?.monthlyFee ?? 0))}
            </button>
          </>
        )}
      </Card>

      <span className="section-label">Gyms in the city</span>
      <Card>
        {gym.gyms.map((g) => {
          const selected = membership?.gym_id === g.id;
          return (
            <div key={g.id} className="col" style={{ gap: 2, marginTop: 8 }}>
              <div className="row between small">
                <span style={{ fontWeight: 600 }}>{g.name}</span>
                <span className={`pill ${selected ? "good" : ""}`}>
                  {g.openingHours}–{g.closingHours}
                </span>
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

      <span className="section-label">Recent sessions</span>
      {gym.attendance.length === 0 ? (
        <Empty>No sessions yet.</Empty>
      ) : (
        <Card>
          {gym.attendance.map((a, index) => (
            <div key={`${a.at}-${index}`} className="row between small" style={{ padding: "4px 0" }}>
              <span className="muted">
                {shortDate(a.at)} · {programmeLabel(a.programme)}
              </span>
              <span className="mono">
                +{a.gain}% · {a.minutes} min
              </span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
