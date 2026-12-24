import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty } from "../../../components/Bits";
import { clock, isWeekend, naira, shortDate } from "../../../lib/format";

export function ApplicationDetail() {
  const { applicationId } = useParams();
  const state = useGameState();
  const { submitInterview, respondToOffer, advanceTime, busy, error } = useGame();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"accept" | "decline" | null>(null);

  const application = state.applications.find((a) => a.id === applicationId);
  if (!application) return <Empty>Application not found.</Empty>;
  const weekend = isWeekend(state.save.now);

  const questions = application.questions ?? [];
  const interviewReached = !application.interview_at || Date.parse(application.interview_at) <= Date.parse(state.save.now);
  const allAnswered = questions.length > 0 && questions.every((q) => answers[q.id]);
  const statusLabel: Record<string, string> = {
    interview: "Interview",
    offered: "Offer open",
    accepted: "Accepted",
    rejected: application.rejection_stage === "screening" ? "Screening not passed" : "Not selected",
    declined: "Declined",
    expired: "Expired",
  };

  const advanceToInterview = async () => {
    if (!application.interview_at) return;
    const days = Math.max(1, Math.ceil((Date.parse(application.interview_at) - Date.parse(state.save.now)) / 86400_000));
    await advanceTime(days);
  };

  const submit = async () => {
    if (!allAnswered || busy) return;
    setNotice(null);
    const message = await submitInterview(application.id, questions.map((q) => answers[q.id]));
    if (message) setNotice(message);
  };

  const decide = async (action: "accept" | "decline" | "negotiate") => {
    if (action === "accept" && weekend) return;
    setConfirmAction(null);
    setNotice(null);
    const message = await respondToOffer(application.id, action);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card>
        <div className="row between">
          <div className="col">
            <span style={{ fontWeight: 700, fontSize: 16 }}>{application.vacancy_title}</span>
            <span className="small muted">
              {application.company_name} · {application.department}
            </span>
          </div>
          <span
            className={`pill ${application.status === "offered" ? "accent" : application.status === "accepted" ? "good" : application.status === "rejected" || application.status === "declined" || application.status === "expired" ? "bad" : ""}`}
          >
            {statusLabel[application.status] ?? application.status}
          </span>
        </div>
        <div className="row between small">
          <span className="muted">Salary range</span>
          <span className="mono">
            {naira(application.salary_min, true)} – {naira(application.salary_max, true)}
          </span>
        </div>
        <div className="row between small">
          <span className="muted">Level</span>
          <span>L{application.level}</span>
        </div>
        <p className="card-text">{application.requirements}</p>
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      {application.status === "interview" ? (
        <>
          <Card>
            <span className="section-label">Interview</span>
            <div className="row between">
              <div className="col">
                <span style={{ fontWeight: 650 }}>{application.interviewer_name ?? "Recruiter"}</span>
                <span className="small muted">{application.interviewer_role ?? "Hiring manager"}</span>
              </div>
              <span className="small muted">
                {application.interview_at ? `${shortDate(application.interview_at)} · ${clock(application.interview_at)}` : "—"}
              </span>
            </div>
            {!interviewReached ? (
              <>
                <p className="card-text">The panel is not free yet. Advance time to the interview date.</p>
                <button className="btn btn-accent btn-block" disabled={busy !== null} onClick={() => void advanceToInterview()}>
                  {busy === "time" ? "Waiting…" : "Advance to interview"}
                </button>
              </>
            ) : questions.length === 0 ? (
              <p className="card-text">The panel is ready. Reopen this screen to load the questions.</p>
            ) : (
              <p className="small muted">Answer each question. The server scores the result and decides the offer.</p>
            )}
          </Card>

          {interviewReached && questions.length > 0 ? (
            <>
              {questions.map((q, index) => (
                <Card key={q.id}>
                  <span className="small muted">Question {index + 1}</span>
                  <span style={{ fontWeight: 650, fontSize: 13.5 }}>{q.prompt}</span>
                  <div className="col" style={{ gap: 8 }}>
                    {q.options.map((o) => (
                      <button
                        key={o.id}
                        className={`option ${answers[q.id] === o.id ? "selected" : ""}`}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: o.id }))}
                      >
                        <span className="small">{o.label}</span>
                      </button>
                    ))}
                  </div>
                </Card>
              ))}
              {weekend ? <p className="small muted">Interviews run on weekdays. Come back on Monday to finish.</p> : null}
              <button className="btn btn-accent btn-block" disabled={!allAnswered || busy !== null || weekend} onClick={() => void submit()}>
                {busy === "interview" ? "Interviewing…" : weekend ? "Interviews open on Monday" : "Finish interview"}
              </button>
              {!allAnswered && !weekend ? <p className="small muted">Answer every question to submit.</p> : null}
            </>
          ) : null}
        </>
      ) : null}

      {application.status === "offered" ? (
        <>
          <Card className="accent">
            <span className="section-label">Offer</span>
            <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em" }}>
              {naira(application.offer_salary ?? 0)}
            </span>
            <span className="small muted">per month, paid on the 25th. Probation applies.</span>
            <div className="row between small">
              <span className="muted">Fit score</span>
              <span>{application.fit_score}/100</span>
            </div>
            <div className="row between small">
              <span className="muted">Respond by</span>
              <span>{application.offer_expires_at ? shortDate(application.offer_expires_at) : "—"}</span>
            </div>
            {application.note ? <p className="card-text">{application.note}</p> : null}
          </Card>

          {confirmAction ? (
            <Card>
              <p className="card-text">
                {confirmAction === "accept"
                  ? `Accept ${naira(application.offer_salary ?? 0)} per month? Any current role will end.`
                  : "Decline this offer? You cannot reopen it."}
              </p>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn grow" onClick={() => setConfirmAction(null)}>
                  Cancel
                </button>
                <button className="btn btn-accent grow" disabled={busy !== null || (confirmAction === "accept" && weekend)} onClick={() => void decide(confirmAction)}>
                  {busy === "offer" ? "Saving…" : confirmAction === "accept" ? "Confirm accept" : "Confirm decline"}
                </button>
              </div>
            </Card>
          ) : (
            <div className="col" style={{ gap: 8 }}>
              <button className="btn btn-accent btn-block" disabled={busy !== null || weekend} onClick={() => setConfirmAction("accept")}>
                {weekend ? "Accepting opens on Monday" : "Accept offer"}
              </button>
              <div className="row" style={{ gap: 8 }}>
                <button
                  className="btn grow"
                  disabled={busy !== null || application.negotiated === 1}
                  onClick={() => void decide("negotiate")}
                >
                  {application.negotiated === 1 ? "Negotiation used" : "Negotiate once"}
                </button>
                <button className="btn grow" disabled={busy !== null} onClick={() => setConfirmAction("decline")}>
                  Decline
                </button>
              </div>
              {weekend ? <p className="small muted">Accepting an offer starts new work. Offers can be accepted from Monday.</p> : null}
            </div>
          )}
        </>
      ) : null}

      {application.status === "accepted" ? (
        <Card className="accent">
          <span className="section-label">Contract</span>
          <span style={{ fontWeight: 650 }}>{application.vacancy_title}</span>
          <span className="small muted">{application.company_name}</span>
          <div className="row between small">
            <span className="muted">Salary</span>
            <span className="mono">{naira(application.offer_salary ?? 0)} / month</span>
          </div>
          <p className="card-text">Probation started. Check your Calendar for onboarding.</p>
        </Card>
      ) : null}

      {application.status === "rejected" || application.status === "declined" || application.status === "expired" ? (
        <Card>
          <span className="section-label">
            {application.rejection_stage === "screening" ? "Screening result" : "Feedback"}
          </span>
          <p className="card-text">{application.note || "No note was recorded."}</p>
          {application.rejection_stage === "screening" ? (
            <p className="small muted">
              No interview was booked. Screening reads the core skill for the role and your professionalism score. The
              panel only meets candidates who pass. Build the missing skill, then apply again.
            </p>
          ) : null}
          <Link className="btn btn-sm" to="/phone/linkedwork">
            Back to vacancies
          </Link>
        </Card>
      ) : null}
    </div>
  );
}
