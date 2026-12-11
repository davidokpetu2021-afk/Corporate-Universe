import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { Card, Empty, PageHead, SectionLabel } from "../components/Bits";
import { naira, shortDate } from "../lib/format";
import { ATTRIBUTES } from "../types";
import { WorkTasks } from "../components/Work";

const LADDERS: Record<string, string[]> = {
  "Corporate Banking": ["Trainee", "Junior Officer", "Officer", "Senior Officer", "Assistant Manager", "Manager", "Senior Manager", "General Manager", "Director", "Executive Director"],
  Technology: ["Graduate Trainee", "Junior Developer", "Developer", "Senior Developer", "Lead Engineer", "Engineering Manager", "Head of Engineering", "CTO"],
  Operations: ["Trainee", "Operator", "Supervisor", "Operations Manager", "Head of Operations", "COO"],
  Commercial: ["Assistant", "Category Analyst", "Category Manager", "Head of Commercial", "Commercial Director"],
  Finance: ["Graduate Trainee", "Analyst", "Senior Analyst", "Finance Manager", "Head of Finance", "CFO"],
};
const DEFAULT_LADDER = ["Intern / Trainee", "Junior Officer", "Officer", "Senior Officer", "Assistant Manager", "Manager", "Senior Manager", "General Manager", "Director", "Executive Director", "CEO"];

function ladderFor(department?: string): string[] {
  if (department && LADDERS[department]) return LADDERS[department];
  return DEFAULT_LADDER;
}

export default function CareerScreen() {
  const state = useGameState();
  const { requestReview, busy } = useGame();
  const employment = state.employment;
  const LADDER = ladderFor(employment?.department);
  const currentIndex = employment ? LADDER.findIndex((r) => employment.role.includes(r) || r.includes(employment.role)) : -1;
  const applications = state.applications;

  return (
    <div className="page">
      <PageHead title="Career" sub="Employment, vacancies and performance." />

      <Card className={employment ? "accent" : ""}>
        <span className="section-label">Current employment</span>
        {employment ? (
          <>
            <div className="row between">
              <div className="col">
                <span style={{ fontWeight: 700, fontSize: 16 }}>{employment.role}</span>
                <span className="small muted">
                  {employment.department} · {employment.company_name}
                </span>
              </div>
              <span className="pill accent">{employment.status}</span>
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
              <span className="muted">Performance</span>
              <span className="mono">{employment.performance ?? 50}/100</span>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${employment.performance ?? 50}%` }} />
            </div>
          </>
        ) : (
          <>
            <p className="card-text">You are not employed. Apply through LinkedWork, pass the interview, then accept the offer.</p>
            <Link className="btn btn-sm" to="/phone/linkedwork">
              Open LinkedWork
            </Link>
          </>
        )}
      </Card>

      {employment ? <WorkTasks /> : null}

      {employment ? (
        <Card>
          <div className="row between">
            <span className="section-label">Review record</span>
            <button className="btn btn-sm btn-accent" disabled={busy !== null} onClick={() => void requestReview()}>
              {busy === "review" ? "Reviewing…" : "Request review"}
            </button>
          </div>
          {state.reviews.length === 0 ? (
            <Empty>No reviews yet. Thirty days on the job triggers the first one.</Empty>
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
        </Card>
      ) : null}

      <SectionLabel>Career ladder</SectionLabel>
      <Card>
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
        <p className="small muted">CEO is a role, not ownership.</p>
      </Card>

      <SectionLabel>Your profile strength</SectionLabel>
      <Card>
        {ATTRIBUTES.map((a) => (
          <div key={a.key} className="row between small">
            <span className="muted">{a.label}</span>
            <span className="mono">{state.character[a.key]}</span>
          </div>
        ))}
      </Card>

      <SectionLabel action={<Link className="small muted" to="/phone/linkedwork">Vacancies</Link>}>
        Applications
      </SectionLabel>
      <Card>
        {applications.length === 0 ? (
          <Empty>No applications yet. Browse LinkedWork for open roles.</Empty>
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
      </Card>
    </div>
  );
}
