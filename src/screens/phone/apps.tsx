import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useGame, useGameState } from "../../state/GameContext";
import { Avatar, Card, Empty } from "../../components/Bits";
import { api } from "../../lib/api";
import { clock, naira, relativeTime, shortDate } from "../../lib/format";
import type { MessageMeta } from "../../types";
import { CompanyOps } from "../../components/Work";

export function parseMeta(raw: string | null): MessageMeta | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MessageMeta;
  } catch {
    return null;
  }
}

// Short lines the player can send next. The fixed presets show first. The AI
// reads the history only when the player taps New, so a chat turn costs one AI
// call and not two.
export function SuggestionChips({
  npcId,
  channel,
  presets,
  disabled,
  onPick,
}: {
  npcId: string;
  channel: "phone" | "face_to_face";
  presets: string[];
  disabled: boolean;
  onPick: (line: string) => void;
}) {
  const { config } = useGame();
  const [lines, setLines] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // A new contact or channel starts again from the plain presets.
  useEffect(() => {
    setLines([]);
    setLoaded(false);
  }, [npcId, channel]);

  const load = useCallback(async () => {
    if (!config?.aiAvailable) return;
    setLoading(true);
    try {
      const result = await api.suggestions(npcId, channel, true);
      setLines(result.suggestions);
      setLoaded(true);
    } catch {
      setLines([]);
    } finally {
      setLoading(false);
    }
  }, [npcId, channel, config?.aiAvailable]);

  const shown = loaded && lines.length > 0 ? lines : presets.slice(0, 3);

  return (
    <div className="suggest">
      <div className="row between">
        <span className="section-label">{loaded && lines.length > 0 ? "Suggested lines" : "Try one of these"}</span>
        <button
          className="btn btn-sm btn-ghost"
          disabled={disabled || loading || !config?.aiAvailable}
          onClick={() => void load()}
        >
          {loading ? "…" : "New"}
        </button>
      </div>
      <div className="chips">
        {shown.map((line) => (
          <button key={line} className="chip" disabled={disabled} onClick={() => onPick(line)}>
            {line}
          </button>
        ))}
      </div>
    </div>
  );
}

export function UniConnectApp() {
  const state = useGameState();
  const { createPost, toggleLike, busy } = useGame();
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const share = async () => {
    const text = draft.trim();
    if (text.length < 2 || busy) return;
    const message = await createPost(text);
    if (message) {
      setDraft("");
      setNotice(message);
    }
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Post to your network</span>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={280}
          rows={2}
          placeholder="Share a win, a question or an opening…"
          aria-label="Write a post"
        />
        <div className="row between">
          <span className="small muted">{draft.length}/280</span>
          <button
            className="btn btn-sm btn-accent"
            disabled={busy !== null || draft.trim().length < 2}
            onClick={() => void share()}
          >
            {busy === "post" ? "Posting…" : "Post"}
          </button>
        </div>
      </Card>

      {notice ? <div className="banner good">{notice}</div> : null}

      <div className="row between">
        <span className="section-label">Professional feed</span>
        <span className="pill">{state.posts.length} posts</span>
      </div>
      {state.posts.length === 0 ? <Empty>The feed is empty.</Empty> : null}
      {state.posts.map((post) => (
        <Card key={post.id} className={post.kind === "player" ? "accent" : ""}>
          <div className="row" style={{ gap: 10 }}>
            <Avatar name={post.author_name} size="sm" />
            <div className="grow col">
              <span style={{ fontWeight: 650, fontSize: 13 }}>
                {post.author_name}
                {post.kind === "player" ? <span className="pill accent" style={{ marginLeft: 6 }}>you</span> : null}
              </span>
              <span className="small muted">{post.author_role}</span>
            </div>
            <span className="small muted">{relativeTime(post.created_at, state.save.now)}</span>
          </div>
          <p className="card-text" style={{ color: "var(--text)" }}>
            {post.body}
          </p>
          <div className="row between">
            <button
              className={`btn btn-sm ${post.liked ? "btn-accent" : "btn-ghost"}`}
              aria-pressed={Boolean(post.liked)}
              aria-label={`Love this post, ${post.likes} reactions`}
              onClick={() => void toggleLike(post.id)}
            >
              ♥ {post.likes}
            </button>
            <span className="small muted">{post.source_event_id ? "linked to a game event" : "world post"}</span>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function MessagesApp() {
  const state = useGameState();
  const { config } = useGame();
  const threads = state.relationships
    .filter((rel) => rel.is_contact)
    .map((rel) => {
      const thread = state.messages.filter((m) => m.npc_id === rel.npc_id);
      const last = thread[thread.length - 1];
      return { rel, last, count: thread.length };
    })
    .sort((a, b) => (b.last ? Date.parse(b.last.created_at) : 0) - (a.last ? Date.parse(a.last.created_at) : 0));

  return (
    <div className="col" style={{ gap: 8 }}>
      <span className="section-label">Conversations</span>
      <p className="small muted">
        {config?.aiAvailable
          ? "Replies use AI with memory. The server checks every reply. Chat cannot move money or change a role."
          : "AI is unavailable. Chats stay quiet until the server has an AI key."}
      </p>
      <p className="small muted">
        You can only message people whose number you have. Ask in person, then add the number in Contacts.
      </p>
      {threads.map(({ rel, last, count }) => (
        <Link key={rel.npc_id} to={`/phone/messages/${rel.npc_id}`} className="card">
          <div className="row" style={{ gap: 10 }}>
            <Avatar name={rel.name} />
            <div className="grow col">
              <div className="row between">
                <span style={{ fontWeight: 650, fontSize: 13.5 }}>{rel.name}</span>
                {last ? <span className="small muted">{relativeTime(last.created_at, state.save.now)}</span> : null}
              </div>
              <span className="small muted truncate">{last ? last.body : rel.role}</span>
            </div>
          </div>
          <div className="row between small">
            <span className="muted">{count} messages · Trust {rel.trust}</span>
            <span className={`pill ${rel.online ? "good" : ""}`}>{
              rel.online ? (rel.busy ? "Busy" : "Online") : "Offline"
            }</span>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function MessageThread() {
  const { npcId } = useParams();
  const state = useGameState();
  const { sendMessage, busy, error, config } = useGame();
  const navigate = useNavigate();
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const rel = state.relationships.find((r) => r.npc_id === npcId);
  const presets = [
    "Hello, how are you?",
    "Can I ask you something?",
    "Do you work here?",
    "Are you from around here?",
    "Excuse me, please.",
    "Goodbye.",
  ];
  const thread = useMemo(
    () => state.messages
      .filter((m) => m.npc_id === npcId && (m.channel ?? "phone") === "phone")
      .sort((a, b) => {
        const t = Date.parse(a.created_at) - Date.parse(b.created_at);
        if (t !== 0) return t;
        if (a.sender === b.sender) return 0;
        return a.sender === "player" ? -1 : 1;
      }),
    [state.messages, npcId],
  );

  if (!rel) return <Empty>Contact not found.</Empty>;

  const scrollDown = () => requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end" }));

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    await sendMessage(rel.npc_id, text);
    scrollDown();
  };

  const sendLine = async (text: string) => {
    if (busy) return;
    await sendMessage(rel.npc_id, text);
    scrollDown();
  };

  return (
    <div className="col thread wa-thread" style={{ gap: 0 }}>
      <div className="wa-header">
        <button className="wa-back" onClick={() => navigate("/phone/messages")} aria-label="Back to messages">
          ←
        </button>
        <Avatar name={rel.name} />
        <div className="wa-header-info grow col">
          <span className="wa-name">{rel.name}</span>
          <span className="wa-status">
            {rel.phone ? `${rel.phone.slice(0, 4)} ${rel.phone.slice(4)}` : rel.role}
          </span>
        </div>
        <div className="wa-header-actions">
          <span className="wa-icon" aria-hidden>📞</span>
          <span className="wa-icon" aria-hidden>⋮</span>
        </div>
      </div>
      <div className="wa-subbar">
        <span className="mono">Trust {rel.trust} · Respect {rel.respect}</span>
        <span className="pill" style={{ marginLeft: "auto" }}>{rel.trust > 50 ? "warm" : "guarded"}</span>
      </div>

      <div className="wa-messages chat">
        {thread.length === 0 ? <Empty>No messages yet. Say something useful.</Empty> : null}
        {thread.map((m) => {
          const meta = m.sender === "npc" ? parseMeta(m.meta) : null;
          return (
            <div key={m.id} className={`bubble ${m.sender === "player" ? "player" : "npc"} wa-bubble`}>
              {m.body}
              {meta?.proposedAction ? (
                <span className="small" style={{ display: "block", marginTop: 6, color: "var(--accent)" }}>
                  Suggested next step: {meta.proposedAction.label}
                </span>
              ) : null}
              {meta?.fallback && config?.aiAvailable ? (
                <span className="small" style={{ display: "block", marginTop: 4, color: "var(--muted-2)" }}>
                  Scripted reply · AI was not available
                </span>
              ) : null}
              <span className="wa-time">
                {clock(m.created_at)}
                {m.sender === "player" ? <span className="wa-ticks"> ✓✓</span> : null}
              </span>
            </div>
          );
        })}
        {thread.length > 0 && thread[thread.length - 1].sender === "player" ? (
          <span className="small muted wa-waiting">
            Waiting for {rel.name.split(" ")[0]} · {rel.online_label ?? "no answer yet"}
          </span>
        ) : null}
        <div ref={endRef} />
      </div>

      {error ? <div className="banner bad">{error}</div> : null}

      <SuggestionChips
        npcId={rel.npc_id}
        channel="phone"
        presets={presets}
        disabled={busy !== null}
        onPick={(line) => void sendLine(line)}
      />

      <div className="wa-composer composer">
        <button className="wa-attach" aria-label="Attach" type="button">📎</button>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message…"
          maxLength={500}
          onKeyDown={(e) => {
            if (e.key === "Enter") void send();
          }}
        />
        <button
          className="wa-send"
          onClick={send}
          disabled={busy !== null || draft.trim().length === 0}
          aria-label="Send"
        >
          {busy === "message" ? "…" : draft.trim().length === 0 ? "🎤" : "➤"}
        </button>
      </div>
    </div>
  );
}

export function ApplicationDetail() {
  const { applicationId } = useParams();
  const state = useGameState();
  const { submitInterview, respondToOffer, advanceTime, busy, error } = useGame();
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"accept" | "decline" | null>(null);

  const application = state.applications.find((a) => a.id === applicationId);
  if (!application) return <Empty>Application not found.</Empty>;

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
    setConfirmAction(null);
    setNotice(null);
    const message = await respondToOffer(application.id, action);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <button className="back-link" onClick={() => navigate("/phone/linkedwork")}>
        ← LinkedWork
      </button>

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

      {notice ? <div className="banner good">{notice}</div> : null}
      {error ? <div className="banner bad">{error}</div> : null}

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
              <button className="btn btn-accent btn-block" disabled={!allAnswered || busy !== null} onClick={() => void submit()}>
                {busy === "interview" ? "Interviewing…" : "Finish interview"}
              </button>
              {!allAnswered ? <p className="small muted">Answer every question to submit.</p> : null}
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
                <button className="btn btn-accent grow" disabled={busy !== null} onClick={() => void decide(confirmAction)}>
                  {busy === "offer" ? "Saving…" : confirmAction === "accept" ? "Confirm accept" : "Confirm decline"}
                </button>
              </div>
            </Card>
          ) : (
            <div className="col" style={{ gap: 8 }}>
              <button className="btn btn-accent btn-block" disabled={busy !== null} onClick={() => setConfirmAction("accept")}>
                Accept offer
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

export function MailApp() {
  const state = useGameState();
  const mail = state.notifications.filter((n) => n.app === "mail" || n.app === "linkedwork" || n.app === "business");
  return (
    <div className="col" style={{ gap: 8 }}>
      <span className="section-label">Inbox</span>
      {mail.length === 0 ? <Empty>No corporate mail yet.</Empty> : null}
      {mail.map((m) => (
        <Card key={m.id}>
          <div className="row between">
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{m.title}</span>
            <span className="small muted">{relativeTime(m.created_at, state.save.now)}</span>
          </div>
          <p className="card-text">{m.body}</p>
        </Card>
      ))}
    </div>
  );
}

export function LinkedWorkApp() {
  const state = useGameState();
  const { applyToJob, busy } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const latestFor = (vacancyId: string) => state.applications.find((a) => a.vacancy_id === vacancyId);
  const liveStatuses = new Set(["interview", "offered", "accepted"]);

  const apply = async (vacancyId: string) => {
    setNotice(null);
    const message = await applyToJob(vacancyId);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      {notice ? <div className="banner good">{notice}</div> : null}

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
      <p className="small muted">
        The server checks each application. Your answers and attributes decide the interview result and the offer.
      </p>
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
                disabled={busy !== null}
                onClick={() => void apply(v.id)}
              >
                {busy === "apply" ? "Sending…" : latestFor(v.id) ? "Apply again" : "Apply"}
              </button>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

export function BankApp() {
  const state = useGameState();
  const { transfer, transferToPerson, requestLoan, repayLoan, busy, error } = useGame();
  const [fromId, setFromId] = useState(state.accounts[0]?.id ?? "");
  const [toId, setToId] = useState(state.accounts[1]?.id ?? state.accounts[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [sendTo, setSendTo] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [loanAmount, setLoanAmount] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const doTransfer = async () => {
    const value = Number(amount);
    if (!value || busy) return;
    setNotice(null);
    const message = await transfer(fromId, toId, value);
    if (message) {
      setNotice(message);
      setAmount("");
    }
  };

  const doSend = async () => {
    const value = Number(sendAmount);
    if (!value || busy) return;
    setNotice(null);
    const message = await transferToPerson(sendTo, value);
    if (message) {
      setNotice(message);
      setSendAmount("");
      setSendTo("");
    }
  };

  const doLoan = async () => {
    const value = Number(loanAmount);
    if (!value || busy) return;
    setNotice(null);
    const message = await requestLoan(value, 90);
    if (message) {
      setNotice(message);
      setLoanAmount("");
    }
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Accounts</span>
      {state.accounts.map((a) => (
        <Card key={a.id}>
          <span className="small muted">{a.label}</span>
          <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em" }}>{naira(a.balance)}</span>
          <div className="row between small">
            <span className="muted">{a.kind === "personal" ? "Personal" : "Company"} account</span>
            <span>Credit limit {naira(a.credit_limit)}</span>
          </div>
          <span className="small mono" style={{ color: "var(--muted-2)" }}>
            Account {a.account_number ? `${a.account_number.slice(0, 3)} ${a.account_number.slice(3, 6)} ${a.account_number.slice(6)}` : "—"}
          </span>
        </Card>
      ))}

      {error ? <div className="banner bad">{error}</div> : null}
      {notice ? <div className="banner good">{notice}</div> : null}

      <Card className="accent">
        <span className="section-label">Transfer between accounts</span>
        <div className="col" style={{ gap: 8 }}>
          <select className="input" value={fromId} onChange={(e) => setFromId(e.target.value)}>
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.label}</option>
            ))}
          </select>
          <select className="input" value={toId} onChange={(e) => setToId(e.target.value)}>
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.label}</option>
            ))}
          </select>
          <input
            className="input"
            type="number"
            placeholder="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <button className="btn btn-accent btn-block" disabled={busy !== null || !amount} onClick={() => void doTransfer()}>
            {busy === "transfer" ? "Transferring…" : "Transfer"}
          </button>
        </div>
      </Card>

      <Card className="accent">
        <span className="section-label">Send to a person</span>
        <p className="small muted">
          Every person has a 10-digit account number. Find it in their contact card or profile.
        </p>
        <div className="col" style={{ gap: 8 }}>
          <input
            className="input"
            inputMode="numeric"
            placeholder="Account number (10 digits)"
            value={sendTo}
            onChange={(e) => setSendTo(e.target.value)}
          />
          <input
            className="input"
            type="number"
            placeholder="Amount"
            value={sendAmount}
            onChange={(e) => setSendAmount(e.target.value)}
          />
          <button
            className="btn btn-accent btn-block"
            disabled={busy !== null || sendTo.replace(/\D/g, "").length !== 10 || !sendAmount}
            onClick={() => void doSend()}
          >
            {busy === "send" ? "Sending…" : "Send money"}
          </button>
        </div>
      </Card>

      <Card>
        <span className="section-label">Credit</span>
        <p className="small muted">
          A personal loan. The bank reviews salary, rent and other loans. A decision comes in one or two days.
        </p>
        <div className="row" style={{ gap: 8 }}>
          <input
            className="input grow"
            type="number"
            placeholder="Loan amount"
            value={loanAmount}
            onChange={(e) => setLoanAmount(e.target.value)}
          />
          <button className="btn btn-accent" disabled={busy !== null || !loanAmount} onClick={() => void doLoan()}>
            {busy === "loan" ? "…" : "Apply"}
          </button>
        </div>
        {state.loans.length > 0 ? (
          <div className="list" style={{ marginTop: 10 }}>
            {state.loans.map((l) => (
              <div key={l.id} className="list-item">
                <div className="grow col">
                  <span style={{ fontWeight: 600, fontSize: 13.5 }}>
                    ₦{Math.round(l.amount).toLocaleString("en-NG")} · {l.status}
                  </span>
                  {l.status === "pending" ? (
                    <span className="small muted">Under review · decision by {shortDate(l.review_at ?? l.due_at)}</span>
                  ) : (
                    <span className="small muted">
                      {l.installment && l.next_due_at && (l.outstanding ?? 0) > l.installment
                        ? `Next installment ${shortDate(l.next_due_at)} · final date ${shortDate(l.due_at)}`
                        : `${l.status === "overdue" ? "Overdue" : "Due"} ${shortDate(l.due_at)}`}{" "}
                      · {(l.interest_rate * 100).toFixed(0)}% interest
                      {l.penalty ? ` · penalty ${naira(l.penalty)}` : ""}
                    </span>
                  )}
                  {l.status === "active" || l.status === "overdue" ? (
                    <span className="small muted">
                      Paid {naira(l.paid ?? 0)} · left {naira(l.outstanding ?? 0)}
                      {l.installment ? ` · ${naira(l.installment)} a month` : ""}
                    </span>
                  ) : null}
                  {l.decision_note ? <span className="small muted">{l.decision_note}</span> : null}
                </div>
                {l.status === "active" || l.status === "overdue" ? (
                  <div className="col" style={{ gap: 6, alignItems: "flex-end" }}>
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null || !l.outstanding}
                      onClick={() => void repayLoan(l.id, "installment")}
                    >
                      {busy === "repay" ? "…" : `Pay ${naira(Math.min(l.installment ?? l.outstanding ?? 0, l.outstanding ?? 0))}`}
                    </button>
                    <button
                      className="btn btn-sm btn-ghost"
                      disabled={busy !== null || !l.outstanding}
                      onClick={() => void repayLoan(l.id, "full")}
                    >
                      Repay all
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <Link className="btn btn-block" to="/phone/property">
        Property and assets
      </Link>

      <span className="section-label">Recent transactions</span>
      <Card>
        {state.transactions.slice(0, 12).map((t) => (
          <div key={t.id} className="row between">
            <div className="col grow">
              <span className="small" style={{ fontWeight: 600 }}>
                {t.description}
              </span>
              <span className="small muted">{shortDate(t.timestamp)} · {t.type.replace(/_/g, " ")}</span>
            </div>
            <span className={`mono small ${t.amount >= 0 ? "amount-pos" : "amount-neg"}`}>{naira(t.amount)}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}

export function PropertyApp() {
  const state = useGameState();
  const { config, buyProperty, sellProperty, upgradeProperty, busy } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"house" | "car" | "restaurant" | "school" | "shop" | "transport">("house");
  const properties = config?.properties ?? [];
  const owned = state.assets.filter((a) => a.status === "owned");
  const monthlyNet = owned.reduce((sum, a) => sum + a.monthly_income - a.monthly_upkeep, 0);
  const personal = state.accounts.find((a) => a.kind === "personal");

  const tabs: { id: typeof tab; label: string }[] = [
    { id: "house", label: "Homes" },
    { id: "car", label: "Cars" },
    { id: "restaurant", label: "Food" },
    { id: "school", label: "Schools" },
    { id: "shop", label: "Shops" },
    { id: "transport", label: "Logistics" },
  ];

  const buy = async (propertyId: string) => {
    if (busy) return;
    setNotice(null);
    const message = await buyProperty(propertyId);
    if (message) setNotice(message);
  };

  const sell = async (assetId: string) => {
    if (busy) return;
    setNotice(null);
    const message = await sellProperty(assetId);
    if (message) setNotice(message);
  };

  const upgrade = async (assetId: string) => {
    if (busy) return;
    setNotice(null);
    const message = await upgradeProperty(assetId);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Your assets</span>
        <span style={{ fontSize: 22, fontWeight: 700 }}>{naira(state.netWorth?.total ?? 0)}</span>
        <span className="small muted">Net worth · {owned.length} propert{owned.length === 1 ? "y" : "ies"} owned</span>
        <div className="row between small" style={{ marginTop: 6 }}>
          <span className="muted">Cash {naira(state.netWorth?.cash ?? 0)} · Assets {naira(state.netWorth?.assets ?? 0)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Loans</span>
          <span className="mono amount-neg">{naira(state.netWorth?.debts ?? 0)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Personal balance · monthly net after upkeep</span>
          <span className="mono">{naira(personal?.balance ?? 0)} · {naira(monthlyNet)}</span>
        </div>
      </Card>

      {notice ? <div className="banner good">{notice}</div> : null}

      {owned.length > 0 ? (
        <>
          <span className="section-label">Owned</span>
          {owned.map((a) => {
            const level = a.level ?? 1;
            const upgradeCost = Math.round(a.price * 0.3 * level);
            return (
              <Card key={a.id}>
                <div className="row between">
                  <span style={{ fontWeight: 650, fontSize: 13.5 }}>{a.name}</span>
                  <span className="pill good">{a.kind} · level {level}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Value</span>
                  <span className="mono">{naira(a.value)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Monthly</span>
                  <span className="mono">{naira(a.monthly_income - a.monthly_upkeep)}</span>
                </div>
                {a.kind === "house" ? <span className="small muted">You own your home. Rent has stopped.</span> : null}
                {a.kind === "car" ? <span className="small muted">Transport fares are half price.</span> : null}
                <div className="row" style={{ gap: 8, marginTop: 6 }}>
                  <button
                    className="btn btn-sm btn-ghost grow"
                    disabled={busy !== null || level >= 3}
                    onClick={() => void upgrade(a.id)}
                  >
                    {level >= 3 ? "Top level" : `Upgrade · ${naira(upgradeCost)}`}
                  </button>
                  <button
                    className="btn btn-sm grow"
                    disabled={busy !== null}
                    onClick={() => void sell(a.id)}
                  >
                    Sell · {naira(Math.round(a.value * 0.85))}
                  </button>
                </div>
              </Card>
            );
          })}
        </>
      ) : (
        <Empty>You own no property yet. Buy a home, a car or a business below.</Empty>
      )}

      {state.assets.some((a) => a.status === "repossessed") ? (
        <>
          <span className="section-label">Repossessed</span>
          {state.assets.filter((a) => a.status === "repossessed").map((a) => (
            <Card key={a.id} className="flat">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{a.name}</span>
              <span className="small muted">{a.note ?? "Taken by the bank."}</span>
            </Card>
          ))}
        </>
      ) : null}

      <span className="section-label">For sale</span>
      <div className="chips">
        {tabs.map((t) => (
          <button key={t.id} className={`chip ${tab === t.id ? "active" : ""}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <p className="small muted">
        You pay from your personal account. Houses stop rent, cars halve fares, and businesses pay monthly
        income after upkeep. A large unpaid loan can lead to seizure.
      </p>
      {properties.filter((p) => p.kind === tab).map((p) => {
        const already = owned.some((a) => a.property_id === p.id);
        const canAfford = (personal?.balance ?? 0) >= p.price;
        return (
          <Card key={p.id}>
            <div className="row between">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{p.name}</span>
              <span className="pill">{p.kind}</span>
            </div>
            <p className="card-text">{p.blurb}</p>
            <div className="row between small">
              <span className="muted">Price</span>
              <span className="mono">{naira(p.price)}</span>
            </div>
            <div className="row between small">
              <span className="muted">Monthly upkeep</span>
              <span className="mono">{naira(p.monthlyUpkeep)}</span>
            </div>
            {p.monthlyIncome > 0 ? (
              <div className="row between small">
                <span className="muted">Monthly income</span>
                <span className="mono amount-pos">{naira(p.monthlyIncome)}</span>
              </div>
            ) : null}
            <button
              className="btn btn-accent btn-block"
              disabled={busy !== null || already || !canAfford}
              onClick={() => void buy(p.id)}
            >
              {already ? "Owned" : !canAfford ? "Not enough cash" : busy === "property" ? "Buying…" : "Buy"}
            </button>
          </Card>
        );
      })}
    </div>
  );
}

export function NewsWireApp() {
  const state = useGameState();
  const news = state.worldEvents.filter((e) => e.type === "world.news");
  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Business news</span>
      {news.length === 0 ? <Empty>No news yet. Advance time to let the city move.</Empty> : null}
      {news.map((e) => {
        const payload = JSON.parse(e.payload) as { title: string; source: string; body: string };
        return (
          <Card key={e.id}>
            <div className="row between">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{payload.title}</span>
              <span className="small muted">{shortDate(e.created_at)}</span>
            </div>
            <p className="card-text">{payload.body}</p>
            <span className="small" style={{ color: "var(--muted-2)" }}>
              Source: {payload.source}
            </span>
          </Card>
        );
      })}
    </div>
  );
}

export function CalendarApp() {
  const state = useGameState();
  return (
    <div className="col" style={{ gap: 8 }}>
      <span className="section-label">Schedule</span>
      {state.calendar.length === 0 ? <Empty>Nothing scheduled.</Empty> : null}
      {state.calendar.map((e) => (
        <Card key={e.id}>
          <div className="row between">
            <div className="col">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{e.title}</span>
              <span className="small muted">
                {shortDate(e.start_time)} · {clock(e.start_time)}
              </span>
            </div>
            <span className={`pill ${e.status === "overdue" ? "bad" : e.status === "done" ? "good" : ""}`}>
              {e.status}
            </span>
          </div>
          <p className="card-text">{e.detail}</p>
        </Card>
      ))}
    </div>
  );
}

export function MyBusinessApp() {
  const state = useGameState();
  const owned = state.companies.find((c) => c.player_owned);
  if (!owned) {
    return (
      <div className="col" style={{ gap: 10 }}>
        <Empty>No company on file. Start a founder path or register later.</Empty>
        <p className="small muted">Dashboard, departments and KPIs arrive in the operations stage.</p>
      </div>
    );
  }
  return (
    <div className="col" style={{ gap: 10 }}>
      <Card>
        <span className="small muted">{owned.industry}</span>
        <span style={{ fontSize: 18, fontWeight: 700 }}>{owned.name}</span>
        <div className="row between small">
          <span className="muted">Valuation</span>
          <span className="mono">{naira(owned.valuation, true)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Cash</span>
          <span className="mono">{naira(owned.cash, true)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Staff</span>
          <span>{owned.employees}</span>
        </div>
      </Card>
      <CompanyOps />
    </div>
  );
}

export function ContactsApp() {
  const state = useGameState();
  const { addContact, busy, error } = useGame();
  const [number, setNumber] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const contacts = state.relationships
    .filter((r) => r.is_contact)
    .sort((a, b) => a.name.localeCompare(b.name));

  const add = async () => {
    if (number.replace(/\D/g, "").length !== 8 || busy) return;
    const message = await addContact(number);
    if (message) {
      setNotice(message);
      setNumber("");
    }
  };

  return (
    <div className="col" style={{ gap: 8 }}>
      <Card className="wa-add">
        <span className="section-label">Add new contact</span>
        <p className="small muted">Enter the 8-digit number a person gave you.</p>
        <div className="row" style={{ gap: 8 }}>
          <input
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="8123 4567"
            inputMode="numeric"
            maxLength={9}
            aria-label="Phone number"
          />
          <button
            className="btn btn-sm btn-accent"
            disabled={busy !== null || number.replace(/\D/g, "").length !== 8}
            onClick={() => void add()}
          >
            {busy === "contact" ? "…" : "Add"}
          </button>
        </div>
        {notice ? <div className="banner good">{notice}</div> : null}
        {error ? <div className="banner bad">{error}</div> : null}
      </Card>

      <div className="row between">
        <span className="section-label">Contacts</span>
        <span className="pill">{contacts.length}</span>
      </div>
      {contacts.length === 0 ? <Empty>No numbers yet. Talk to someone in the World tab first.</Empty> : null}
      {contacts.map((r) => (
        <Link key={r.npc_id} to={`/phone/messages/${r.npc_id}`} className="wa-contact">
          <Avatar name={r.name} />
          <div className="grow col">
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{r.name}</span>
            <span className="small muted truncate">
              {r.role}
              {r.company_name ? ` · ${r.company_name}` : ""}
            </span>
            <span className="small mono" style={{ color: "var(--muted-2)" }}>
              {r.phone ? `${r.phone.slice(0, 4)} ${r.phone.slice(4)}` : "no number"}
              {r.account_number ? ` · Acct ${r.account_number}` : ""}
            </span>
          </div>
          <span className={`pill ${r.online ? "good" : ""}`}>{r.online ? "Online" : "Offline"}</span>
        </Link>
      ))}
    </div>
  );
}

export function TradeDeskApp() {
  const state = useGameState();
  const owned = state.companies.find((c) => c.player_owned);
  const holdings = state.shareholdings;
  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Your holdings</span>
      {holdings.length === 0 ? <Empty>No shareholdings on file.</Empty> : null}
      {holdings.map((h) => {
        const company = state.companies.find((c) => c.id === h.company_id);
        return (
          <Card key={h.id}>
            <div className="row between">
              <span style={{ fontWeight: 650 }}>{company?.name ?? h.company_id}</span>
              <span className="pill">{h.pct}%</span>
            </div>
            <div className="row between small">
              <span className="muted">Shares</span>
              <span className="mono">{h.quantity.toLocaleString("en-NG")}</span>
            </div>
            <div className="row between small">
              <span className="muted">Voting rights</span>
              <span>{h.voting_rights}%</span>
            </div>
            <div className="row between small">
              <span className="muted">Class</span>
              <span>{h.share_class}</span>
            </div>
          </Card>
        );
      })}
      {owned ? (
        <Card className="accent">
          <span className="section-label">Company valuation</span>
          <span style={{ fontSize: 20, fontWeight: 700 }}>{naira(owned.valuation, true)}</span>
          <p className="small muted">Ownership and dividends are recorded here. Trading with other shareholders opens at senior level.</p>
        </Card>
      ) : null}
    </div>
  );
}

export function BoardPortalApp() {
  const state = useGameState();
  const owned = state.companies.find((c) => c.player_owned);
  const upcoming = state.calendar.filter((e) => e.type === "meeting" || e.type === "review");
  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Board agenda</span>
      {owned ? (
        <Card>
          <span style={{ fontWeight: 650 }}>{owned.name}</span>
          <div className="row between small">
            <span className="muted">Reputation</span>
            <span>{owned.reputation}/100</span>
          </div>
          <div className="row between small">
            <span className="muted">Staff</span>
            <span>{owned.employees}</span>
          </div>
          <div className="row between small">
            <span className="muted">Cash</span>
            <span className="mono">{naira(owned.cash, true)}</span>
          </div>
        </Card>
      ) : (
        <Empty>No company on file. Board access requires ownership.</Empty>
      )}
      <span className="section-label">Departments</span>
      {state.departments.length === 0 ? <Empty>No departments yet.</Empty> : null}
      {state.departments.map((d) => (
        <Card key={d.id}>
          <div className="row between">
            <span style={{ fontWeight: 650 }}>{d.name}</span>
            <span className="pill">{d.headcount} staff</span>
          </div>
          <div className="row between small">
            <span className="muted">Monthly salary</span>
            <span className="mono">{naira(d.salary, true)}</span>
          </div>
        </Card>
      ))}
      <span className="section-label">Active projects</span>
      {state.projects.filter((p) => p.status === "active").length === 0 ? <Empty>No active contracts.</Empty> : null}
      {state.projects.filter((p) => p.status === "active").map((p) => (
        <Card key={p.id}>
          <div className="row between">
            <span style={{ fontWeight: 650 }}>{p.name}</span>
            <span className="pill accent">{p.status}</span>
          </div>
          <p className="small muted">Ends {shortDate(p.ends_at)} · payout {naira(p.payout, true)}</p>
        </Card>
      ))}
      {upcoming.length > 0 ? (
        <>
          <span className="section-label">Upcoming meetings</span>
          {upcoming.map((e) => (
            <Card key={e.id}>
              <div className="row between">
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>{e.title}</span>
                <span className="small muted">{shortDate(e.start_time)}</span>
              </div>
              <p className="card-text">{e.detail}</p>
            </Card>
          ))}
        </>
      ) : null}
    </div>
  );
}

export function DealRoomApp() {
  const state = useGameState();
  const owned = state.companies.find((c) => c.player_owned);
  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Deal pipeline</span>
      <Card>
        <span style={{ fontWeight: 650 }}>Local delivery contract</span>
        <p className="card-text">Small, fast, low margin. Good for early cash flow.</p>
        <div className="row between small">
          <span className="muted">Cost</span>
          <span className="mono">₦120,000</span>
        </div>
        <div className="row between small">
          <span className="muted">Payout</span>
          <span className="mono">₦210,000</span>
        </div>
      </Card>
      <Card>
        <span style={{ fontWeight: 650 }}>Retail supply pilot</span>
        <p className="card-text">Larger volume, longer cycle, higher payout.</p>
        <div className="row between small">
          <span className="muted">Cost</span>
          <span className="mono">₦250,000</span>
        </div>
        <div className="row between small">
          <span className="muted">Payout</span>
          <span className="mono">₦470,000</span>
        </div>
      </Card>
      <Card>
        <span style={{ fontWeight: 650 }}>Corporate services retainer</span>
        <p className="card-text">Stable monthly revenue, requires delivery capacity.</p>
        <div className="row between small">
          <span className="muted">Cost</span>
          <span className="mono">₦400,000</span>
        </div>
        <div className="row between small">
          <span className="muted">Payout</span>
          <span className="mono">₦780,000</span>
        </div>
      </Card>
      {owned ? (
        <Card className="accent">
          <span className="section-label">Your company</span>
          <span style={{ fontWeight: 650 }}>{owned.name}</span>
          <p className="small muted">Use MyBusiness to start contracts. DealRoom tracks term sheets and approvals.</p>
        </Card>
      ) : (
        <p className="small muted">DealRoom opens fully with company ownership.</p>
      )}
    </div>
  );
}

export function NextStageApp({ id }: { id: string }) {
  const state = useGameState();
  const copy: Record<string, string> = {
    tradedesk: "Fictional share trading, ownership percentages and dividends.",
    boardportal: "Board agendas, resolutions, voting records and audit trails.",
    dealroom: "Structured deals, term sheets, due diligence and acquisition approval.",
  };
  const owned = state.companies.find((c) => c.player_owned);
  return (
    <div className="col" style={{ gap: 10 }}>
      <Card>
        <span className="section-label">Not available yet</span>
        <p className="card-text">{copy[id] ?? "This app opens at a later stage of your career."}</p>
      </Card>
      <Card className="flat">
        <span className="small muted">
          This app unlocks with seniority or ownership. Current status:{" "}
          {owned ? "company owner, limited governance access" : state.employment ? "employed, no governance access" : "no employer"}.
        </span>
      </Card>
    </div>
  );
}
