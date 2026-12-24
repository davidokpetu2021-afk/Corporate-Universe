import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty } from "../../../components/Bits";
import { api } from "../../../lib/api";
import { naira } from "../../../lib/format";

export function HustleApp() {
  const state = useGameState();
  const { hustleShift, busy } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [overview, setOverview] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await api.hustleOverview();
      setOverview(data);
    } catch {
      if (!silent) setOverview(null);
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

  const jobs: any[] = overview?.jobs ?? [];
  const active = overview?.activeTraining ?? null;
  const nowStamp = String(overview?.now ?? state.save.now);
  const nowDate = new Date(nowStamp);
  const hour = nowDate.getUTCHours();
  const minute = nowDate.getUTCMinutes();
  const nowMinutes = hour * 60 + minute;
  const inWindow = nowMinutes >= 8 * 60 && nowMinutes < 22 * 60;
  const wallet = state.accounts.find((a) => a.kind === "personal")?.balance ?? 0;

  const run = async (jobId: string) => {
    setNotice(null);
    setError(null);
    setRunning(jobId);
    try {
      const message = await hustleShift(jobId);
      if (message) setNotice(message);
      void load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The shift did not close.");
    } finally {
      setRunning(null);
    }
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">City Hustle</span>
        <span style={{ fontWeight: 650, fontSize: 14 }}>Side work every day, 8:00 a.m. to 10:00 p.m.</span>
        <span className="small muted">
          Pick a shift, earn cash, and spend energy. Licensed jobs unlock only after training and an exam pass in the Training app. Shifts run every day inside the working window, including weekends.
        </span>
        <div className="row between small">
          <span className="muted">Wallet</span>
          <span className="mono">{naira(wallet)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Energy</span>
          <span className="mono">{state.character.energy ?? 0}/100</span>
        </div>
        <div className="row between small">
          <span className="muted">Now</span>
          <span className="mono">{String(hour).padStart(2, "0")}:{String(minute).padStart(2, "0")}</span>
        </div>
        {active ? (
          <Link to="/phone/training" className="btn btn-sm btn-ghost btn-block" style={{ marginTop: 6 }}>
            {active.examReady ? `Exam ready: ${active.name}` : `In training: ${active.name}`}
          </Link>
        ) : null}
      </Card>

      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {!inWindow ? (
        <Card>
          <span className="small muted">Hustle shifts run every day from 8:00 a.m. to 10:00 p.m. Come back in the working window.</span>
        </Card>
      ) : null}

      <span className="section-label">Jobs</span>
      {loading && jobs.length === 0 ? <Empty>Loading jobs…</Empty> : null}
      {jobs.map((job) => {
        const fits = inWindow && (nowMinutes + job.minutes) <= 22 * 60;
        const licensed = Boolean(job.licensed);
        return (
          <Card key={job.id}>
            <div className="row between">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{job.name}</span>
              <span className={`pill ${licensed ? "accent" : ""}`}>
                {naira(job.pay)} · {naira(job.payPerHour ?? Math.round((job.pay * 60) / job.minutes))}/h
              </span>
            </div>
            <span className="small muted">{job.detail}</span>
            <div className="row between small">
              <span className="muted">Time</span>
              <span>{Math.floor(job.minutes / 60)}h {job.minutes % 60}m</span>
            </div>
            <div className="row between small">
              <span className="muted">Energy toll</span>
              <span>{job.energy} pts</span>
            </div>
            <div className="row between small">
              <span className="muted">Licence</span>
              <span style={{ textAlign: "right" }}>
                {!job.requiresTraining
                  ? "No licence needed"
                  : licensed
                    ? "Licensed"
                    : `Needs ${job.training?.name ?? "training"} (${job.training?.days ?? ""} game days)`}
              </span>
            </div>
            <button
              className="btn btn-sm btn-accent btn-block"
              style={{ marginTop: 8 }}
              disabled={busy !== null || !licensed || !fits || (state.character.energy ?? 0) < job.energy}
              onClick={() => void run(job.id)}
            >
              {running === job.id
                ? "Working…"
                : !licensed
                  ? "Licence required"
                  : !fits
                    ? "Does not fit today"
                    : "Start shift"}
            </button>
            {!licensed ? (
              <Link to="/phone/training" className="btn btn-sm btn-ghost btn-block" style={{ marginTop: 6 }}>
                Open Training app
              </Link>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}
