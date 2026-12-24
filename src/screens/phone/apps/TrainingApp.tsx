import { useCallback, useEffect, useState } from "react";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty, Meter } from "../../../components/Bits";
import { api } from "../../../lib/api";
import { clock, naira, shortDate } from "../../../lib/format";

export function TrainingApp() {
  const state = useGameState();
  const { startTraining, startHustleTraining, submitHustleExam, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [programs, setPrograms] = useState<any[]>([]);
  const [hustle, setHustle] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [examAnswers, setExamAnswers] = useState<Record<number, number>>({});
  const [examResult, setExamResult] = useState<{ passed: boolean; message: string } | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await api.listTraining();
      setPrograms(data.programs ?? []);
      setHustle(data.hustle ?? null);
    } catch {
      if (!silent) {
        setPrograms([]);
        setHustle(null);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    void load(true);
  }, [state.save.now, load]);

  const run = async (id: string) => {
    setNotice(null);
    setExamResult(null);
    const msg = await startTraining(id);
    if (msg) setNotice(msg);
    void load(true);
  };

  const enrolHustle = async (jobId: string) => {
    setNotice(null);
    setExamResult(null);
    const msg = await startHustleTraining(jobId);
    if (msg) setNotice(msg);
    void load(true);
  };

  const submitExam = async (active: any) => {
    setNotice(null);
    const answers = (active.paper ?? []).map((_: any, i: number) => examAnswers[i] ?? -1);
    const result = await submitHustleExam(active.jobId, answers);
    if (result) {
      setExamResult(result);
      setNotice(result.message);
      setExamAnswers({});
    }
    void load(true);
  };

  const active = hustle?.activeTraining ?? null;
  const jobs = hustle?.jobs ?? [];

  return (
    <div className="col" style={{ gap: 10 }}>
      {error ? <Banner tone="bad">{error}</Banner> : null}
      {examResult ? <Banner tone={examResult.passed ? "good" : "bad"}>{examResult.message}</Banner> : null}
      {notice && !examResult ? <Banner tone="good">{notice}</Banner> : null}
      {loading && !hustle ? <Empty>Loading…</Empty> : null}

      {active ? (
        <Card className="accent">
          <div className="row between">
            <div className="col">
              <span className="section-label">Current training</span>
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{active.name}</span>
              <span className="small muted">
                {active.provider} · for {active.jobName}
              </span>
            </div>
            <span className={`pill ${active.examReady ? "good" : "accent"}`}>
              {active.examReady ? "exam ready" : `attempt ${Number(active.attempts ?? 0) + 1}`}
            </span>
          </div>
          <Meter label="Training progress" value={active.progressPct} />
          <div className="row between small">
            <span className="muted">Time left</span>
            <span className="mono">
              {Math.floor(active.remainingMinutes / 1440)}d {Math.floor((active.remainingMinutes % 1440) / 60)}h {active.remainingMinutes % 60}m
            </span>
          </div>
          <div className="row between small">
            <span className="muted">Training ends</span>
            <span className="mono">{shortDate(active.endsAt)} · {clock(active.endsAt)}</span>
          </div>

          <span className="section-label">Lecture notes</span>
          {active.currentNote ? (
            <div className="col" style={{ gap: 4 }}>
              <span style={{ fontWeight: 650, fontSize: 13 }}>{active.currentNote.title}</span>
              <span className="small">{active.currentNote.body}</span>
            </div>
          ) : (
            <span className="small muted">The first note unlocks when training starts.</span>
          )}
          <div className="col" style={{ gap: 6, marginTop: 6 }}>
            {(active.notes ?? []).map((n: any, i: number) => (
              <div key={i} className="row between small" style={{ alignItems: "flex-start", gap: 8 }}>
                <div className="col" style={{ gap: 2, flex: 1 }}>
                  <span style={{ fontWeight: n.unlocked ? 600 : 400, opacity: n.unlocked ? 1 : 0.55 }}>{n.title}</span>
                  {n.unlocked ? <span className="small muted">{n.body}</span> : null}
                </div>
                <span className="small muted mono" style={{ whiteSpace: "nowrap" }}>
                  {n.unlocked ? `${shortDate(n.at)} ${clock(n.at)}` : "locked"}
                </span>
              </div>
            ))}
          </div>

          {active.examReady ? (
            <>
              <span className="section-label">Examination</span>
              <span className="small muted">
                Pass mark {active.passMark}/{active.paper?.length ?? 0} correct. A failed exam restarts the full training from day one. There is no extra exam fee.
              </span>
              {(active.paper ?? []).map((q: any, i: number) => (
                <div key={i} className="col" style={{ gap: 6 }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{i + 1}. {q.question}</span>
                  <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                    {(q.options ?? []).map((opt: string, oi: number) => (
                      <button
                        key={oi}
                        type="button"
                        className={`chip ${examAnswers[i] === oi ? "selected" : ""}`.trim()}
                        onClick={() => setExamAnswers((prev) => ({ ...prev, [i]: oi }))}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <button
                className="btn btn-sm btn-accent btn-block"
                style={{ marginTop: 8 }}
                disabled={busy !== null || Object.keys(examAnswers).length < (active.paper?.length ?? 0)}
                onClick={() => void submitExam(active)}
              >
                {busy === "train" ? "Marking…" : "Submit exam"}
              </button>
            </>
          ) : (
            <span className="small muted">Finish the training period to unlock the exam. It takes 30 game minutes.</span>
          )}
        </Card>
      ) : null}

      <span className="section-label">City Hustle licences</span>
      <Card>
        <span className="small muted">
          Licensed jobs need training in this app. Finish the training period, pass the exam and get the licence. Only one training at a time. A failed exam restarts the training from day one, with no extra exam fee.
        </span>
      </Card>
      {jobs.length === 0 && !loading ? <Empty>No hustle courses open right now.</Empty> : null}
      {jobs.map((job: any) => {
        const isActive = active && active.jobId === job.id;
        const blocked = Boolean(active) || busy !== null;
        return (
          <Card key={job.id}>
            <div className="row between">
              <div className="col">
                <span style={{ fontWeight: 650, fontSize: 13.5 }}>{job.name}</span>
                <span className="small muted">{naira(job.pay)} · {Math.round(job.minutes / 60)}h {job.minutes % 60}m · {job.energy} energy</span>
              </div>
              <span className={`pill ${job.licensed ? "good" : job.requiresTraining ? "" : "accent"}`}>
                {job.licensed ? (job.requiresTraining ? "Licensed" : "Open to all") : isActive ? "Training…" : "Licence needed"}
              </span>
            </div>
            <p className="card-text">{job.detail}</p>
            {job.requiresTraining && job.training ? (
              <div className="col" style={{ gap: 4 }}>
                <span className="small"><strong>{job.training.name}</strong> · {job.training.provider}</span>
                <span className="small muted">{job.training.blurb}</span>
                <div className="row between small">
                  <span className="muted">Training time</span>
                  <span className="mono">{job.training.days} game days</span>
                </div>
                <div className="row between small">
                  <span className="muted">Course fee</span>
                  <span className="mono">{naira(job.training.fee)}</span>
                </div>
              </div>
            ) : (
              <span className="small muted">No training or licence needed.</span>
            )}
            {job.requiresTraining && !job.licensed ? (
              <button
                className="btn btn-sm btn-accent btn-block"
                style={{ marginTop: 8 }}
                disabled={blocked}
                onClick={() => void enrolHustle(job.id)}
              >
                {isActive
                  ? "Training in progress"
                  : active
                    ? "Finish current training first"
                    : busy === "train"
                      ? "Working…"
                      : "Register for training"}
              </button>
            ) : null}
          </Card>
        );
      })}

      <span className="section-label">Other training programmes</span>
      {programs.length === 0 && !loading ? <Empty>No programmes open right now.</Empty> : null}
      {programs.map((p: any) => (
        <Card key={p.id}>
          <div className="row between">
            <div className="col">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{p.name}</span>
              <span className="small muted">{p.provider} · {p.days} days</span>
            </div>
            <span className="pill">{p.cost > 0 ? `₦${p.cost.toLocaleString()}` : "Free"}</span>
          </div>
          <p className="card-text">{p.blurb}</p>
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {Object.entries(p.boost ?? {}).map(([k, v]) => (
              <span key={k} className="pill accent">
                {k} +{String(v)}
              </span>
            ))}
          </div>
          <button
            className="btn btn-sm btn-accent"
            style={{ marginTop: 8 }}
            disabled={busy !== null || Boolean(active)}
            onClick={() => void run(p.id)}
          >
            {busy === "train" ? "Training…" : active ? "Finish current training first" : "Enrol"}
          </button>
        </Card>
      ))}
    </div>
  );
}
