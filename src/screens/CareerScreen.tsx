import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Collapse, Empty, PageHead } from "../components/Bits";
import { api } from "../lib/api";
import { isWeekend, naira, shortDate } from "../lib/format";
import { ATTRIBUTES } from "../types";
import { WorkTasks } from "../components/Work";

const DEFAULT_LADDER = ["Intern / Trainee", "Junior Officer", "Officer", "Senior Officer", "Assistant Manager", "Manager", "Senior Manager", "General Manager", "Director", "Executive Director", "CEO"];

/** Find the player's rung. The longest matching title wins. */
function rungIndex(ladder: string[], role: string): number {
  const r = role.trim().toLowerCase();
  if (!r) return -1;
  const exact = ladder.findIndex((rung) => rung.toLowerCase() === r);
  if (exact >= 0) return exact;
  let best = -1;
  let bestLen = 0;
  ladder.forEach((rung, i) => {
    const g = rung.toLowerCase();
    if (r.includes(g) && g.length > bestLen) {
      best = i;
      bestLen = g.length;
    }
  });
  if (best >= 0) return best;
  ladder.forEach((rung, i) => {
    const g = rung.toLowerCase();
    if (g.includes(r) && r.length > bestLen) {
      best = i;
      bestLen = r.length;
    }
  });
  return best;
}

/** Compact licence and training summary for the Career page. */
function HustleCreds() {
  const state = useGameState();
  const [data, setData] = useState<any | null>(null);

  useEffect(() => {
    let live = true;
    api
      .hustleOverview()
      .then((next) => {
        if (live) setData(next);
      })
      .catch(() => {
        if (live) setData(null);
      });
    return () => {
      live = false;
    };
  }, [state.save.now]);

  const jobs: any[] = data?.jobs ?? [];
  const active = data?.activeTraining ?? null;
  const licensed = jobs.filter((j) => j.requiresTraining && j.licensed);
  const weekend = isWeekend(state.save.now);
  const summary = active
    ? active.examReady
      ? "Exam ready"
      : "In training"
    : `${licensed.length} licence${licensed.length === 1 ? "" : "s"}`;

  return (
    <Collapse title="Hustle licences & training" summary={summary}>
      {active ? (
        <div className="col" style={{ gap: 4 }}>
          <div className="row between">
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{active.name}</span>
            <span className={`pill ${active.examReady ? "good" : "accent"}`}>
              {active.examReady ? "exam ready" : "in training"}
            </span>
          </div>
          <span className="small muted">
            {active.provider} · for {active.jobName}
            {active.examReady
              ? ""
              : ` · ${Math.floor(active.remainingMinutes / 1440)}d ${Math.floor((active.remainingMinutes % 1440) / 60)}h left`}
          </span>
          <Link className="btn btn-sm btn-accent" to="/phone/training" style={{ marginTop: 4 }}>
            {active.examReady ? "Open exam in Training" : "Open Training"}
          </Link>
        </div>
      ) : (
        <span className="small muted">No active hustle training.</span>
      )}
      <span className="section-label" style={{ marginTop: 8 }}>
        Licences
      </span>
      {licensed.length === 0 ? (
        <span className="small muted">No hustle licences yet. Open Training to enrol.</span>
      ) : (
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {licensed.map((j) => (
            <span key={j.id} className="pill good">
              {j.name}
            </span>
          ))}
        </div>
      )}
      {weekend ? (
        <span className="small muted" style={{ marginTop: 6 }}>
          City Hustle runs on weekends too. Office applications and reviews wait for Monday.
        </span>
      ) : null}
      <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        <Link className="btn btn-sm" to="/phone/hustle">
          Open City Hustle
        </Link>
        <Link className="btn btn-sm btn-ghost" to="/phone/training">
          Open Training
        </Link>
      </div>
    </Collapse>
  );
}

export default function CareerScreen() {
  const state = useGameState();
  const { requestReview, busy } = useGame();
  const employment = state.employment;
  const weekend = isWeekend(state.save.now);
  const LADDER = employment?.career_ladder?.length ? employment.career_ladder : DEFAULT_LADDER;
  const currentIndex = employment ? rungIndex(LADDER, employment.role) : -1;
  const applications = state.applications;

  return (
    <div className="page">
      <PageHead title="Career" />

      <Collapse
        title={employment ? `${employment.role} · ${employment.company_name}` : "Current employment"}
        summary={employment ? `Performance ${employment.performance ?? 0}` : "Not employed"}
        defaultOpen
        className={employment ? "accent" : ""}
      >
        {employment ? (
          <>
            <div className="row between" style={{ gap: 6, flexWrap: "wrap" }}>
              <div className="col" style={{ minWidth: 0, flex: "1 1 auto" }}>
                <span style={{ fontWeight: 700, fontSize: 16 }}>{employment.role}</span>
                <span className="small muted">
                  {employment.department} · {employment.company_name}
                </span>
              </div>
              <span className="pill accent" style={{ flexShrink: 0 }}>{employment.status}</span>
            </div>
            <div className="row between small">
              <span className="muted">Salary</span>
              <span className="mono">{naira(employment.salary)} / month</span>
            </div>
            <div className="row between small">
              <span className="muted">Started</span>
              <span>{shortDate(employment.start_date)}</span>
            </div>
            <div className="row between small">
              <span className="muted">Company reputation</span>
              <span>{employment.company_reputation}</span>
            </div>
            <div className="row between small">
              <span className="muted">Performance this month</span>
              <span className="mono">{employment.performance ?? 0}/100</span>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${employment.performance ?? 0}%` }} />
            </div>
          </>
        ) : (
          <Link className="btn btn-sm" to="/phone/linkedwork">
            Open LinkedWork
          </Link>
        )}
      </Collapse>

      {employment ? <WorkTasks /> : null}

      <HustleCreds />

      {employment ? (
        <Collapse title="Review record" summary={`${state.reviews.length} reviews`}>
          <div className="row between">
            <span className="section-label">Reviews</span>
            <button className="btn btn-sm btn-accent" disabled={busy !== null || weekend} onClick={() => void requestReview()}>
              {busy === "review" ? "Reviewing…" : weekend ? "Opens Monday" : "Request review"}
            </button>
          </div>
          {weekend ? <span className="small muted">Reviews run on weekdays. Request a review from Monday.</span> : null}
          {state.reviews.length === 0 ? (
            <Empty>No reviews yet.</Empty>
          ) : (
            <div className="col" style={{ gap: 8 }}>
              {state.reviews.map((r) => (
                <div key={r.id} className="col" style={{ gap: 2 }}>
                  <div className="row between">
                    <span style={{ fontWeight: 650, fontSize: 13.5 }}>
                      {shortDate(r.created_at)} · score {r.score}
                    </span>
                    <span className={`pill ${r.score >= 50 ? "good" : "bad"}`}>{r.outcome.replace(/_/g, " ")}</span>
                  </div>
                  <span className="small muted">{r.note}</span>
                </div>
              ))}
              <div className="row between small" style={{ marginTop: 6 }}>
                <span className="muted">Tasks done</span>
                <span>{state.workTasks.filter((t) => t.status === "done").length}</span>
              </div>
              <div className="row between small">
                <span className="muted">Tasks failed</span>
                <span>{state.workTasks.filter((t) => t.status === "failed" || t.status === "missed").length}</span>
              </div>
              <div className="row between small">
                <span className="muted">Open tasks</span>
                <span>{state.workTasks.filter((t) => t.status === "open").length}</span>
              </div>
            </div>
          )}
        </Collapse>
      ) : null}

      <Collapse title="Career ladder" summary={employment ? LADDER[currentIndex] ?? employment.role : `${LADDER.length} levels`}>
        <div className="col" style={{ gap: 6 }}>
          {LADDER.map((rung, i) => {
            const active = i === currentIndex;
            const passed = currentIndex > -1 && i < currentIndex;
            return (
              <div key={rung} className="row" style={{ gap: 10 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    background: active ? "var(--accent)" : passed ? "var(--good)" : "var(--surface-3)",
                  }}
                />
                <span
                  className="small"
                  style={{ color: active ? "var(--text)" : "var(--muted)", fontWeight: active ? 700 : 500 }}
                >
                  {rung}
                </span>
              </div>
            );
          })}
        </div>
      </Collapse>

      <Collapse title="Your profile strength">
        {ATTRIBUTES.map((a) => (
          <div key={a.key} className="row between small">
            <span className="muted">{a.label}</span>
            <span className="mono">{state.character[a.key]}</span>
          </div>
        ))}
      </Collapse>

      <Collapse title="Applications" summary={`${applications.length}`}>
        {applications.length === 0 ? (
          <Empty>No applications yet.</Empty>
        ) : (
          <div className="list">
            {applications.map((a) => (
              <Link key={a.id} to={`/phone/linkedwork/${a.id}`} className="list-item">
                <div className="grow col">
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>{a.vacancy_title}</span>
                  <span className="small muted">{a.company_name}</span>
                </div>
                <span className="pill">{a.status}</span>
              </Link>
            ))}
          </div>
        )}
        <Link className="btn btn-sm btn-ghost" to="/phone/linkedwork">
          Vacancies
        </Link>
      </Collapse>
    </div>
  );
}
