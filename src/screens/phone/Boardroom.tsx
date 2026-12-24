import { useState } from "react";
import { useGame, useGameState } from "../../state/GameContext";
import { Banner, Card, Empty } from "../../components/Bits";
import { clock, naira, shortDate } from "../../lib/format";
import type { BoardMeeting } from "../../types";

const PROPOSAL_TYPES = [
  { id: "budget", label: "Department budget" },
  { id: "hiring", label: "Hiring and payroll" },
  { id: "expansion", label: "Expansion project" },
  { id: "investment", label: "Investment into the company" },
  { id: "salary", label: "Salary adjustment" },
  { id: "other", label: "Other resolution" },
];

const DECISION_CLASS: Record<string, string> = {
  approved: "good",
  rejected: "bad",
  revision: "accent",
  deferred: "",
};

function MeetingCard({
  meeting,
  open,
  onOpen,
  onJoin,
  busy,
}: {
  meeting: BoardMeeting;
  open: boolean;
  onOpen: () => void;
  onJoin: () => void;
  busy: string | null;
}) {
  const start = `${shortDate(meeting.start_time)} ${clock(meeting.start_time)}`;
  return (
    <Card className={open ? "accent" : ""}>
      <div className="row between" style={{ flexWrap: "wrap", gap: "4px 10px" }}>
        <span style={{ fontWeight: 650, fontSize: 13.5 }}>{meeting.title}</span>
        <span className="pill">{meeting.type_label}</span>
      </div>
      <div className="row between small">
        <span className="muted">{start} · {meeting.duration_minutes} min</span>
        <span className={`pill ${meeting.status === "in_progress" ? "accent" : meeting.status === "held" ? "good" : ""}`}>
          {meeting.status.replace(/_/g, " ")}
        </span>
      </div>
      <span className="small muted">Organiser: {meeting.organizer_name} · You: {meeting.my_response}</span>
      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        {meeting.status === "scheduled" && !meeting.can_join ? (
          <span className="small muted">Entry opens at the scheduled time.</span>
        ) : null}
        {meeting.status !== "held" && meeting.status !== "in_progress" && meeting.can_join ? (
          <button className="btn btn-sm btn-accent" disabled={busy !== null} onClick={onJoin}>
            {busy === "board" ? "Joining…" : "Join meeting"}
          </button>
        ) : null}
        <button className="btn btn-sm" onClick={onOpen}>
          {open ? "Hide details" : "Open details"}
        </button>
      </div>
    </Card>
  );
}

function MeetingDetail({ meeting }: { meeting: BoardMeeting }) {
  const state = useGameState();
  const {
    joinBoardMeeting,
    startBoardMeeting,
    submitBoardProposal,
    boardVote,
    closeBoardMeeting,
    attachBoardDocument,
    reviewBoardDocument,
    busy,
  } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [docName, setDocName] = useState("");
  const [docSummary, setDocSummary] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [title, setTitle] = useState("");
  const [proposalType, setProposalType] = useState("budget");
  const [amount, setAmount] = useState("");
  const [percent, setPercent] = useState("0");
  const [target, setTarget] = useState(state.departments[0]?.name ?? "");
  const [detail, setDetail] = useState("");

  const admitted = meeting.status === "in_progress" && meeting.my_response === "attended";

  const run = async (fn: () => Promise<string | null>) => {
    setNotice(null);
    const message = await fn();
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 8 }}>
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {meeting.status === "scheduled" ? (
        <button className="btn btn-sm btn-accent" disabled={busy !== null || !meeting.can_join} onClick={() => void run(() => joinBoardMeeting(meeting.id))}>
          {meeting.can_join ? "Join meeting" : "Join when the meeting starts"}
        </button>
      ) : null}
      {meeting.status === "scheduled" && meeting.meeting_type === "emergency" ? (
        <button className="btn btn-sm" disabled={busy !== null} onClick={() => void run(() => startBoardMeeting(meeting.id))}>
          Start emergency meeting now
        </button>
      ) : null}

      <Card>
        <span className="section-label">Participants</span>
        {meeting.participants.map((person) => (
          <div key={person.id} className="row between small" style={{ padding: "3px 0" }}>
            <div className="col">
              <span style={{ fontWeight: 600 }}>{person.name}</span>
              <span className="muted">{person.role}{person.required ? " · required" : ""}</span>
            </div>
            <span className={`pill ${person.response === "attended" ? "good" : ""}`}>{person.response}</span>
          </div>
        ))}
      </Card>

      <Card>
        <span className="section-label">Agenda and resolutions</span>
        {meeting.agenda.length === 0 ? <Empty>No agenda items.</Empty> : null}
        {meeting.agenda.map((item) => (
          <div key={item.id} className="col" style={{ gap: 4, padding: "6px 0" }}>
            <div className="row between">
              <span className="small" style={{ fontWeight: 650 }}>{item.title}</span>
              <span className={`pill ${item.decision ? DECISION_CLASS[item.decision] ?? "" : ""}`}>
                {item.decision ?? "open"}
              </span>
            </div>
            <span className="small muted">
              {item.proposal_type.replace(/_/g, " ")}
              {item.amount > 0 ? ` · ${naira(item.amount)}` : ""}
              {item.percent > 0 ? ` · ${item.percent}%` : ""}
              {item.target ? ` · ${item.target}` : ""}
              {` · filed by ${item.proposed_by}`}
            </span>
            {item.detail ? <span className="small muted">{item.detail}</span> : null}
            {item.discussion.map((line) => (
              <span key={line} className="small" style={{ color: "var(--muted-2)" }}>{line}</span>
            ))}
            {item.decision_note ? <span className="small">{item.decision_note}</span> : null}
            {item.votes.length > 0 ? (
              <span className="small muted">
                Votes: {item.votes.map((v) => `${v.voter_name} ${v.vote}`).join(" · ")}
              </span>
            ) : null}
            {item.status === "open" && admitted ? (
              <div className="row" style={{ gap: 6 }}>
                {["Yes", "No", "Abstain"].map((vote) => (
                  <button
                    key={vote}
                    className="btn btn-sm"
                    disabled={busy !== null}
                    onClick={() => void run(() => boardVote(item.id, vote))}
                  >
                    {vote}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </Card>

      <Card>
        <span className="section-label">Document review</span>
        {(meeting.documents ?? []).length === 0 ? <Empty>No papers circulated.</Empty> : null}
        {(meeting.documents ?? []).map((doc) => (
          <div key={doc.id} className="col" style={{ gap: 3, padding: "6px 0" }}>
            <div className="row between">
              <span className="small" style={{ fontWeight: 650 }}>{doc.name}</span>
              <span className={`pill ${doc.status === "reviewed" ? "good" : doc.status === "flagged" ? "bad" : ""}`}>
                {doc.status}
              </span>
            </div>
            <span className="small muted">
              {doc.kind}
              {doc.summary ? ` · ${doc.summary}` : ""}
            </span>
            {doc.review_note ? <span className="small">{doc.review_note}</span> : null}
            {doc.reviewed_by ? (
              <span className="small muted">
                Reviewed by {doc.reviewed_by}
                {doc.reviewed_at ? ` · ${shortDate(doc.reviewed_at)}` : ""}
              </span>
            ) : null}
            {meeting.status !== "held" && doc.status !== "reviewed" ? (
              <div className="row" style={{ gap: 6 }}>
                <button
                  className="btn btn-sm"
                  disabled={busy !== null}
                  onClick={() => void run(() => reviewBoardDocument(doc.id, "reviewed"))}
                >
                  Mark reviewed
                </button>
                <button
                  className="btn btn-sm"
                  disabled={busy !== null || reviewNote.trim().length < 3}
                  onClick={() => void run(() => reviewBoardDocument(doc.id, "flagged", reviewNote))}
                >
                  Flag
                </button>
              </div>
            ) : null}
          </div>
        ))}
        {meeting.status !== "held" ? (
          <div className="col" style={{ gap: 6, marginTop: 8 }}>
            <input className="input" aria-label="Document name" placeholder="Document name" value={docName} maxLength={100} onChange={(e) => setDocName(e.target.value)} />
            <input className="input" aria-label="Document summary" placeholder="Short summary (optional)" value={docSummary} maxLength={300} onChange={(e) => setDocSummary(e.target.value)} />
            <input className="input" aria-label="Review note" placeholder="Review note (needed to flag)" value={reviewNote} maxLength={300} onChange={(e) => setReviewNote(e.target.value)} />
            <button
              className="btn btn-sm btn-block"
              disabled={busy !== null || docName.trim().length < 3}
              onClick={() =>
                void run(async () => {
                  const message = await attachBoardDocument({
                    meetingId: meeting.id,
                    name: docName.trim(),
                    summary: docSummary.trim() || undefined,
                  });
                  if (message) {
                    setDocName("");
                    setDocSummary("");
                  }
                  return message;
                })
              }
            >
              {busy === "board" ? "Circulating…" : "Circulate document"}
            </button>
          </div>
        ) : null}
      </Card>

      {admitted && meeting.status !== "held" ? (
        <Card>
          <span className="section-label">File a proposal</span>
          <div className="col" style={{ gap: 6 }}>
            <select className="input" aria-label="Proposal type" value={proposalType} onChange={(e) => setProposalType(e.target.value)}>
              {PROPOSAL_TYPES.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
            <input className="input" aria-label="Proposal title" placeholder="Proposal title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
            <input
              className="input"
              aria-label="Amount in naira"
              type="number"
              placeholder="Amount in naira (0 if not a money proposal)"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <input
              className="input"
              aria-label="Percentage"
              type="number"
              placeholder="Percentage (salary changes only)"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
            />
            {state.departments.length > 0 ? (
              <select className="input" aria-label="Department" value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">No department</option>
                {state.departments.map((d) => (
                  <option key={d.id} value={d.name}>{d.name}</option>
                ))}
              </select>
            ) : null}
            <input className="input" aria-label="Short note" placeholder="Short note (optional)" value={detail} maxLength={200} onChange={(e) => setDetail(e.target.value)} />
            <button
              className="btn btn-accent btn-block"
              disabled={busy !== null || title.trim().length < 3}
              onClick={() =>
                void run(() =>
                  submitBoardProposal({
                    meetingId: meeting.id,
                    title,
                    proposalType,
                    amount: Number(amount || 0),
                    percent: Number(percent || 0),
                    target: target || undefined,
                    detail: detail || undefined,
                  }),
                )
              }
            >
              {busy === "board" ? "Filing…" : "File proposal and call the vote"}
            </button>
            <span className="small muted">
              The governance engine reads real cash (₦{(state.boardroom?.financials?.cash ?? 0).toLocaleString("en-NG")}),
              payroll (₦{(state.boardroom?.financials?.payroll ?? 0).toLocaleString("en-NG")}) and revenue
              (₦{(state.boardroom?.financials?.revenue ?? 0).toLocaleString("en-NG")}). It can approve, reject, ask for a
              smaller amount or defer.
            </span>
          </div>
        </Card>
      ) : null}

      <Card>
        <span className="section-label">Action items</span>
        {(meeting.action_items ?? []).length === 0 ? (
          <Empty>No action items yet. An approved resolution creates one.</Empty>
        ) : null}
        {(meeting.action_items ?? []).map((item) => (
          <div key={item.id} className="row between small" style={{ padding: "4px 0", gap: 8 }}>
            <div className="col" style={{ gap: 1 }}>
              <span style={{ fontWeight: 600 }}>{item.title}</span>
              <span className="muted">
                {item.owner} · due {shortDate(item.due_at)}
              </span>
            </div>
            <span className={`pill ${item.status === "done" ? "good" : "accent"}`}>{item.status}</span>
          </div>
        ))}
      </Card>

      <Card>
        <span className="section-label">Minutes</span>
        {meeting.minutes.length === 0 ? <Empty>No minutes yet.</Empty> : null}
        {meeting.minutes.map((line) => (
          <div key={line.id} className="col" style={{ gap: 1, padding: "3px 0" }}>
            <span className="small">{line.body}</span>
            <span className="small muted">{shortDate(line.created_at)} {clock(line.created_at)}</span>
          </div>
        ))}
        {meeting.status === "in_progress" ? (
          <button
            className="btn btn-sm btn-accent"
            style={{ marginTop: 8 }}
            disabled={busy !== null}
            onClick={() => void run(() => closeBoardMeeting(meeting.id))}
          >
            Close meeting and file minutes
          </button>
        ) : null}
      </Card>
    </div>
  );
}

export function BoardroomApp() {
  const state = useGameState();
  const board = state.boardroom;
  const { scheduleBoardMeeting, joinBoardMeeting, busy } = useGame();
  const [openId, setOpenId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [meetingType, setMeetingType] = useState("board");
  const [inHours, setInHours] = useState("24");
  const [duration, setDuration] = useState("60");
  const [agenda, setAgenda] = useState("");
  const [invited, setInvited] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [showSchedule, setShowSchedule] = useState(false);

  if (!board) return <Empty>Boardroom is loading.</Empty>;
  if (!board.available) {
    return (
      <div className="col" style={{ gap: 10 }}>
        <Empty>{board.reason ?? "Boardroom is not open to you."}</Empty>
        <Card>
          <span className="section-label">Access</span>
          <span className="small muted">
            Boardroom is for company owners and invited employees. You cannot enter a meeting just because it exists.
          </span>
        </Card>
      </div>
    );
  }

  const active = board.meetings.find((m) => m.id === openId) ?? null;
  const upcoming = board.meetings.filter((m) => m.status !== "held");
  const past = board.meetings.filter((m) => m.status === "held");

  const schedule = async () => {
    setNotice(null);
    const lines = agenda
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const message = await scheduleBoardMeeting({
      title,
      meetingType,
      inHours: Number(inHours || 24),
      durationMinutes: Number(duration || 60),
      agenda: lines,
      directorIds: Object.entries(invited).filter(([, on]) => on).map(([id]) => id),
    });
    if (message) {
      setNotice(message);
      setTitle("");
      setAgenda("");
      setShowSchedule(false);
    }
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card>
        <div className="row between">
          <span style={{ fontWeight: 650 }}>{board.company?.name}</span>
          <span className="pill accent">{board.isOwner ? "Owner" : "Invited staff"}</span>
        </div>
        <div className="row between small">
          <span className="muted">Cash</span>
          <span className="mono">{naira(board.financials?.cash ?? 0, true)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Monthly profit</span>
          <span className={`mono ${(board.financials?.profit ?? 0) < 0 ? "bad" : ""}`}>
            {naira(board.financials?.profit ?? 0, true)}
          </span>
        </div>
        <div className="row between small">
          <span className="muted">Payroll · debt</span>
          <span className="mono">
            {naira(board.financials?.payroll ?? 0, true)} · {naira(board.financials?.debt ?? 0, true)}
          </span>
        </div>
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {board.restricted > 0 ? (
        <span className="small muted">
          {board.restricted} restricted meeting{board.restricted === 1 ? "" : "s"} on file. You are not on the guest list.
        </span>
      ) : null}

      {board.isOwner ? (
        <>
          <div className="row between">
            <span className="section-label">Meetings</span>
            <button className="btn btn-sm btn-accent" onClick={() => setShowSchedule((v) => !v)}>
              {showSchedule ? "Close" : "Schedule"}
            </button>
          </div>
          {showSchedule ? (
            <Card>
              <span className="section-label">Schedule a meeting</span>
              <div className="col" style={{ gap: 6 }}>
                <input className="input" aria-label="Meeting title" placeholder="Meeting title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} />
                <select className="input" aria-label="Meeting type" value={meetingType} onChange={(e) => setMeetingType(e.target.value)}>
                  {board.meetingTypes.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
                <div className="row" style={{ gap: 6 }}>
                  <input className="input" aria-label="Starts in hours" type="number" placeholder="Starts in hours" value={inHours} onChange={(e) => setInHours(e.target.value)} />
                  <input className="input" aria-label="Duration in minutes" type="number" placeholder="Minutes" value={duration} onChange={(e) => setDuration(e.target.value)} />
                </div>
                <textarea
                  className="input"
                  aria-label="Agenda"
                  rows={4}
                  placeholder={"One agenda line per row\nApprove the equipment budget\nReview the expansion plan"}
                  value={agenda}
                  onChange={(e) => setAgenda(e.target.value)}
                />
                {board.directors.length > 0 ? (
                  <div className="col" style={{ gap: 2 }}>
                    <span className="small muted">Invite directors</span>
                    {board.directors.map((d) => (
                      <label key={d.person_id} className="row between small">
                        <span>{d.name} · {d.role}</span>
                        <input
                          type="checkbox"
                          aria-label={`Invite ${d.name}`}
                          checked={invited[d.person_id] ?? true}
                          onChange={(e) => setInvited((prev) => ({ ...prev, [d.person_id]: e.target.checked }))}
                        />
                      </label>
                    ))}
                  </div>
                ) : null}
                {notice ? <Banner tone="good">{notice}</Banner> : null}
                <button className="btn btn-accent btn-block" disabled={busy !== null || title.trim().length < 3} onClick={() => void schedule()}>
                  {busy === "board" ? "Scheduling…" : "Send invitations"}
                </button>
              </div>
            </Card>
          ) : null}
        </>
      ) : (
        <span className="section-label">Your invitations</span>
      )}

      {upcoming.length === 0 ? <Empty>No open meetings.</Empty> : null}
      {upcoming.map((meeting) => (
        <div key={meeting.id} className="col" style={{ gap: 6 }}>
          <MeetingCard
            meeting={meeting}
            open={openId === meeting.id}
            onOpen={() => setOpenId((prev) => (prev === meeting.id ? null : meeting.id))}
            onJoin={() =>
              void joinBoardMeeting(meeting.id).then((message) => {
                if (message) setNotice(message);
              })
            }
            busy={busy}
          />
          {active?.id === meeting.id ? <MeetingDetail meeting={active} /> : null}
        </div>
      ))}

      {past.length > 0 ? (
        <>
          <span className="section-label">Minutes on file</span>
          {past.slice(0, 5).map((meeting) => (
            <div key={meeting.id} className="col" style={{ gap: 6 }}>
              <MeetingCard
                meeting={meeting}
                open={openId === meeting.id}
                onOpen={() => setOpenId((prev) => (prev === meeting.id ? null : meeting.id))}
                onJoin={() => undefined}
                busy={busy}
              />
              {active?.id === meeting.id ? <MeetingDetail meeting={meeting} /> : null}
            </div>
          ))}
        </>
      ) : null}
    </div>
  );
}
