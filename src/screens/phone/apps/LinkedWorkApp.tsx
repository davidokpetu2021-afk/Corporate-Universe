import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card } from "../../../components/Bits";
import { isWeekend, naira, shortDate } from "../../../lib/format";

export function LinkedWorkApp() {
  const state = useGameState();
  const { applyToJob, busy } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const latestFor = (vacancyId: string) => state.applications.find((a) => a.vacancy_id === vacancyId);
  const liveStatuses = new Set(["interview", "offered", "accepted"]);
  const weekend = isWeekend(state.save.now);

  const apply = async (vacancyId: string) => {
    setNotice(null);
    const message = await applyToJob(vacancyId);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {weekend ? (
        <Card>
          <span className="small muted">No new job applications on weekends. Applications open again on Monday.</span>
        </Card>
      ) : null}

      {state.applications.length > 0 ? (
        <>
          <span className="section-label">Your applications</span>
          {state.applications.map((a) => (
            <Link key={a.id} to={`/phone/linkedwork/${a.id}`} className="card">
              <div className="row between">
                <div className="col">
                  <span style={{ fontWeight: 650, fontSize: 13.5 }}>{a.vacancy_title}</span>
                  <span className="small muted">{a.company_name}</span>
                </div>
                <span
                  className={`pill ${a.status === "offered" ? "accent" : a.status === "accepted" ? "good" : a.status === "rejected" || a.status === "declined" ? "bad" : ""}`}
                >
                  {a.rejection_stage === "screening" ? "screened out" : a.status}
                </span>
              </div>
              {a.status === "interview" && a.interview_at ? (
                <span className="small muted">Interview {shortDate(a.interview_at)}</span>
              ) : null}
              {a.rejection_stage === "screening" ? (
                <span className="small muted">{a.note}</span>
              ) : null}
            </Link>
          ))}
        </>
      ) : null}

      <span className="section-label">Open vacancies</span>
      {state.vacancies.map((v) => (
        <Card key={v.id}>
          <div className="row between">
            <div className="col">
              <span style={{ fontWeight: 650 }}>{v.title}</span>
              <span className="small muted">
                {v.company_name} · {v.department}
              </span>
            </div>
            <span className="pill">{`L${v.level}`}</span>
          </div>
          <div className="row between small">
            <span className="muted">Salary</span>
            <span className="mono">
              {naira(v.salary_min, true)} – {naira(v.salary_max, true)}
            </span>
          </div>
          <p className="card-text">{v.requirements}</p>
          <div className="row between">
            <span className="pill">Rep {v.company_reputation}</span>
            {latestFor(v.id) && liveStatuses.has(latestFor(v.id)!.status) ? (
              <Link className="btn btn-sm" to={`/phone/linkedwork/${latestFor(v.id)!.id}`}>
                View application
              </Link>
            ) : (
              <button
                className="btn btn-sm btn-accent"
                disabled={busy !== null || weekend}
                onClick={() => void apply(v.id)}
              >
                {busy === "apply" ? "Sending…" : weekend ? "Opens Monday" : latestFor(v.id) ? "Apply again" : "Apply"}
              </button>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
