import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../state/GameContext";
import { api } from "../lib/api";
import { clock, naira, shortDate } from "../lib/format";
import { Card, Empty, SectionLabel } from "./Bits";
import type { CompanyDepartment, WorkTask } from "../types";

const APPROACHES: { id: "careful" | "fast" | "delegate" | "escalate"; label: string; hint: string }[] = [
  { id: "careful", label: "Thorough review", hint: "Check the work before it goes out." },
  { id: "fast", label: "Quick turnaround", hint: "Deliver now and fix later." },
  { id: "delegate", label: "Assign and supervise", hint: "Brief the team and review their work." },
  { id: "escalate", label: "Refer upward", hint: "Send your manager a short note with options." },
];

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

const TYPE_LABEL: Record<string, string> = {
  individual: "Your own work",
  delegation: "Delegation",
  senior_review: "Senior review",
  managerial: "Manager approval",
  boss: "Boss submission",
  team: "Team work",
  administrative: "Administrative",
  decision: "Decision",
  inspection: "Inspection",
  escalation: "Escalation",
};

/** The progress bar runs for 4 to 8 real seconds before the result lands. */
function TaskProgress({
  difficulty,
  onDone,
  onCancel,
}: {
  difficulty: number;
  onDone: () => void;
  onCancel: () => void;
}) {
  const seconds = Math.min(8, Math.max(4, 3 + difficulty));
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const tick = setInterval(() => setPct(Math.min(100, ((Date.now() - start) / (seconds * 1000)) * 100)), 60);
    const done = setTimeout(() => {
      clearInterval(tick);
      setPct(100);
      onDone();
    }, seconds * 1000);
    return () => {
      clearInterval(tick);
      clearTimeout(done);
    };
    // The duration is fixed for this task when the run starts.
  }, []);
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="task-progress" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <div className="row between small">
        <span className="muted">Working · {seconds}s</span>
        <button className="btn btn-sm btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Open work tasks for the player's current job. Completing one moves performance. */
export function WorkTasks({ compact = false }: { compact?: boolean }) {
  const state = useGameState();
  const { completeTask, busy, refresh } = useGame();
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [runTask, setRunTask] = useState<{ task: WorkTask; approach: (typeof APPROACHES)[number]["id"] } | null>(null);

  const open = state.workTasks
    .filter((t) => t.status === "open")
    .sort(
      (a, b) =>
        (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) ||
        Date.parse(a.due_at) - Date.parse(b.due_at),
    );
  const waiting = state.workTasks.filter((t) => t.status === "submitted");
  const recent = state.workTasks
    .filter((t) => t.status !== "open" && t.status !== "submitted")
    .sort((a, b) => Date.parse(b.completed_at ?? b.created_at) - Date.parse(a.completed_at ?? a.created_at))
    .slice(0, compact ? 1 : 3);
  const performance = state.employment?.performance ?? 0;
  const openMinutes = open.reduce((sum, t) => sum + (t.estimate_minutes || 0), 0);

  const run = async (taskId: string, approach: (typeof APPROACHES)[number]["id"]) => {
    setNotice(null);
    const message = await completeTask(taskId, approach);
    setRunTask(null);
    setOpenId(null);
    if (message) setNotice(message);
  };

  const start = (task: WorkTask, approach: (typeof APPROACHES)[number]["id"]) => {
    if (busy) return;
    setNotice(null);
    setOpenId(null);
    setRunTask({ task, approach });
  };

  return (
    <>
      <SectionLabel action={state.employment ? <span className="pill">Performance {performance}</span> : undefined}>
        Work inbox{open.length ? ` · ${open.length} open · ${openMinutes} min` : ""}
      </SectionLabel>
      {state.employment &&
      new Date(state.save.now).getUTCHours() === 12 &&
      state.character.location_id === state.employment.company_location ? (
        <Card>
          <div className="row between">
            <span className="section-label">Cafeteria</span>
            <button
              className="btn btn-sm btn-accent"
              disabled={
                busy !== null ||
                state.character.cafeteria_meal_on === state.save.now.slice(0, 10)
              }
              onClick={async () => {
                try {
                  const result = await api.cafeteriaMeal();
                  setNotice(result.message);
                  await refresh();
                } catch (e) {
                  setNotice(e instanceof Error ? e.message : "Cafeteria closed.");
                }
              }}
            >
              {busy !== null
                ? "…"
                : state.character.cafeteria_meal_on === state.save.now.slice(0, 10)
                  ? "Lunch eaten"
                  : "Lunch"}
            </button>
          </div>
          <span className="small muted">
            At your workplace only, 12:00–1:00 p.m. once a day. Food +25.
          </span>
        </Card>
      ) : null}
      <Card>
        {notice ? <div className="banner good">{notice}</div> : null}
        {!state.employment ? (
          <Empty>No employer. Work tasks start when you accept a role.</Empty>
        ) : open.length === 0 ? (
          <Empty>No open tasks. Advance time and your manager will send more.</Empty>
        ) : (
          <div className="col" style={{ gap: 12 }}>
            {open.map((task) => (
              <div key={task.id} className="col" style={{ gap: 6 }}>
                <div className="row between">
                  <span style={{ fontWeight: 650, fontSize: 13.5 }}>{task.title}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <span className={`pill ${task.priority === "urgent" ? "bad" : task.priority === "high" ? "accent" : ""}`}>
                      {task.priority}
                    </span>
                    <span className="pill">L{task.difficulty}</span>
                  </div>
                </div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <span className="pill">{TYPE_LABEL[task.task_type ?? "individual"] ?? task.task_type}</span>
                  {(task.rework_count ?? 0) > 0 ? <span className="pill bad">Rework {task.rework_count}</span> : null}
                </div>
                <span className="small muted">{task.detail}</span>
                {(task.workflow?.length ?? 0) > 1 ? (
                  <div className="task-route small">
                    {task.workflow!.map((step, index) => (
                      <span
                        key={`${task.id}-step-${index}`}
                        className={
                          index < (task.stage ?? 0)
                            ? "done"
                            : index === (task.stage ?? 0)
                              ? "current"
                              : ""
                        }
                      >
                        {index < (task.stage ?? 0) ? "\u2713 " : ""}
                        {step.label}
                      </span>
                    ))}
                  </div>
                ) : null}
                <div className="row between small">
                  <span className="muted">
                    {task.department} · start {shortDate(task.created_at)} {clock(task.created_at)} · ~{task.estimate_minutes} min · due {shortDate(task.due_at)}
                  </span>
                  <span className={`muted ${Date.parse(task.due_at) < Date.parse(state.save.now) ? "bad" : ""}`}>
                    {Date.parse(task.due_at) < Date.parse(state.save.now) ? "late" : "on time"}
                  </span>
                </div>
                {runTask?.task.id === task.id ? (
                  <TaskProgress
                    difficulty={task.difficulty}
                    onDone={() => void run(task.id, runTask.approach)}
                    onCancel={() => setRunTask(null)}
                  />
                ) : openId === task.id ? (
                  <div className="col" style={{ gap: 6 }}>
                    {APPROACHES.map((a) => (
                      <button
                        key={a.id}
                        className="option"
                        disabled={busy !== null}
                        onClick={() => start(task, a.id)}
                      >
                        <div className="col" style={{ gap: 2 }}>
                          <span className="small" style={{ fontWeight: 650 }}>
                            {a.label}
                          </span>
                          <span className="small muted">{a.hint}</span>
                        </div>
                      </button>
                    ))}
                    <button className="btn btn-sm btn-ghost" onClick={() => setOpenId(null)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    {(() => {
                      const reason =
                        task.work_mode === "office" &&
                        state.character?.location_id !== state.employment?.company_location
                          ? "Requires office access."
                          : task.work_mode === "office" &&
                              new Date(state.save.now).getUTCHours() < 8
                            ? "Office tasks start at 8:00 a.m."
                            : task.work_mode === "online" &&
                              new Date(state.save.now).getUTCHours() >= 20
                            ? "Online tasks close at 8:00 p.m."
                            : null;
                      return reason ? <span className="small bad">{reason}</span> : null;
                    })()}
                    <button
                      className="btn btn-sm btn-accent"
                      disabled={
                        busy !== null ||
                        (task.work_mode === "office" &&
                          (state.character?.location_id !== state.employment?.company_location ||
                            new Date(state.save.now).getUTCHours() < 8)) ||
                        (task.work_mode === "online" &&
                          new Date(state.save.now).getUTCHours() >= 20)
                      }
                      onClick={() => setOpenId(task.id)}
                    >
                      {busy === "task" ? "Working…" : "Do this task"}
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
        {waiting.length > 0 ? (
          <div className="col" style={{ gap: 6 }}>
            <span className="section-label">Waiting for a decision</span>
            {waiting.map((task) => (
              <div key={task.id} className="col" style={{ gap: 2 }}>
                <div className="row between small">
                  <span style={{ fontWeight: 600 }}>{task.title}</span>
                  <span className="pill accent">{task.score ?? "—"}</span>
                </div>
                <span className="small muted">
                  {task.feedback ?? "With your senior."}
                  {task.decision_at ? ` Decision around ${clock(task.decision_at)}.` : ""}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        {recent.length > 0 ? (
          <div className="col" style={{ gap: 4 }}>
            <span className="section-label">Recent work</span>
            {recent.map((task) => (
              <div key={task.id} className="row between small">
                <span className="muted truncate" style={{ maxWidth: "70%" }}>
                  {task.title}
                </span>
                <span className={`pill ${task.status === "done" ? "good" : "bad"}`}>
                  {task.status} {task.score ?? ""}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      {state.skills.length > 0 ? (
        <>
          <SectionLabel>Skills</SectionLabel>
          <Card>
            {state.skills.map((skill) => (
              <div key={skill.skill} className="row between small" style={{ padding: "3px 0" }}>
                <span className="muted">{skill.label}</span>
                <span className="row" style={{ gap: 8 }}>
                  <span className="mono">{skill.level}</span>
                  <span className="pill">{skill.uses} uses</span>
                </span>
              </div>
            ))}
          </Card>
        </>
      ) : null}

      {state.reviews.length > 0 && !compact ? (
        <>
          <SectionLabel>Performance reviews</SectionLabel>
          <Card>
            {state.reviews.map((review) => (
              <div key={review.id} className="col" style={{ gap: 2 }}>
                <div className="row between">
                  <span className="small" style={{ fontWeight: 650 }}>
                    Review · score {review.score}
                  </span>
                  <span className={`pill ${review.score >= 50 ? "good" : "bad"}`}>{review.outcome.replace(/_/g, " ")}</span>
                </div>
                <span className="small muted">{review.note}</span>
                <span className="small" style={{ color: "var(--muted-2)" }}>
                  {shortDate(review.created_at)}
                </span>
              </div>
            ))}
          </Card>
        </>
      ) : null}
    </>
  );
}

/** Owner-only company operations: staff and contracts. */
export function CompanyOps() {
  const state = useGameState();
  const { config, hireStaff, startProject, busy } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const company = state.companies.find((c) => c.player_owned);
  if (!company) return null;

  const active = state.projects.find((p) => p.status === "active");
  const templates = config?.projectTemplates ?? [];
  const payroll = state.departments.reduce((sum, d) => sum + d.headcount * d.salary, 0);

  const hire = async (department: CompanyDepartment) => {
    setNotice(null);
    const message = await hireStaff(department.name);
    if (message) setNotice(message);
  };

  const begin = async (templateId: string) => {
    setNotice(null);
    const message = await startProject(templateId);
    if (message) setNotice(message);
  };

  return (
    <>
      {notice ? <div className="banner good">{notice}</div> : null}
      <SectionLabel>Operations</SectionLabel>
      <Card>
        <div className="row between small">
          <span className="muted">Monthly payroll</span>
          <span className="mono">{naira(payroll)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Staff</span>
          <span>{state.departments.reduce((sum, d) => sum + d.headcount, 0)}</span>
        </div>
        {state.departments.length === 0 ? <Empty>No departments set up.</Empty> : null}
        {state.departments.map((dept) => (
          <div key={dept.id} className="row between">
            <div className="col">
              <span className="small" style={{ fontWeight: 600 }}>
                {dept.name}
              </span>
              <span className="small muted">
                {dept.headcount} staff · {naira(dept.salary)} each
              </span>
            </div>
            <button className="btn btn-sm" disabled={busy !== null} onClick={() => void hire(dept)}>
              {busy === "hire" ? "…" : "Hire"}
            </button>
          </div>
        ))}
      </Card>

      <SectionLabel>Contracts</SectionLabel>
      <Card>
        {active ? (
          <div className="col" style={{ gap: 2 }}>
            <span className="small" style={{ fontWeight: 650 }}>
              {active.name}
            </span>
            <span className="small muted">
              Cost {naira(active.cost)} · payout up to {naira(active.payout)}
            </span>
            <span className="small muted">Delivers {shortDate(active.ends_at)}. Advance time to finish it.</span>
          </div>
        ) : (
          <div className="col" style={{ gap: 8 }}>
            {templates.map((t) => (
              <div key={t.id} className="row between">
                <div className="col">
                  <span className="small" style={{ fontWeight: 600 }}>
                    {t.name}
                  </span>
                  <span className="small muted">
                    {t.department} · {naira(t.cost)} cost · {t.days} days
                  </span>
                  <span className="small" style={{ color: "var(--accent)" }}>
                    Payout up to {naira(t.payout)}
                  </span>
                </div>
                <button className="btn btn-sm btn-accent" disabled={busy !== null} onClick={() => void begin(t.id)}>
                  {busy === "project" ? "…" : "Start"}
                </button>
              </div>
            ))}
          </div>
        )}
        {state.projects.filter((p) => p.status !== "active").length > 0 ? (
          <div className="col" style={{ gap: 4 }}>
            <span className="section-label">Past contracts</span>
            {state.projects
              .filter((p) => p.status !== "active")
              .slice(0, 3)
              .map((p) => (
                <div key={p.id} className="col" style={{ gap: 1 }}>
                  <div className="row between small">
                    <span className="muted">{p.name}</span>
                    <span className={`pill ${p.status === "completed" ? "good" : "bad"}`}>{p.status}</span>
                  </div>
                  <span className="small muted">{p.result}</span>
                </div>
              ))}
          </div>
        ) : null}
        <Link className="small muted" to="/business">
          Open the business page
        </Link>
      </Card>
    </>
  );
}
