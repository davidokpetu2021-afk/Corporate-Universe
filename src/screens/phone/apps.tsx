import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { typingKeyFor, useGame, useGameState } from "../../state/GameContext";
import { Avatar, Banner, Card, Collapse, Empty, Meter } from "../../components/Bits";
import { api } from "../../lib/api";
import { clock, isWeekend, naira, relativeTime, shortDate } from "../../lib/format";
import type { MealOption, MessageMeta } from "../../types";
import { CompanyOps } from "../../components/Work";
import { LineIcon } from "../../components/Icons";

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

      {notice ? <Banner tone="good">{notice}</Banner> : null}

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
  const { typingNpcs, hiddenMessageIds } = useGame();
  const threads = state.relationships
    .filter((rel) => rel.is_contact)
    .map((rel) => {
      // Phone chats show phone messages only. In-person talk stays off the phone.
      // A reply that is still typing stays hidden here until it lands.
      const thread = state.messages.filter(
        (m) =>
          m.npc_id === rel.npc_id &&
          (m.channel ?? "phone") === "phone" &&
          !hiddenMessageIds.has(m.id),
      );
      const last = thread[thread.length - 1];
      const pending = (state.pendingReplies ?? []).some(
        (p) => p.npc_id === rel.npc_id && (p.channel ?? "phone") === "phone",
      );
      const typing = Boolean(typingNpcs[typingKeyFor(rel.npc_id, "phone")]);
      return { rel, last, pending, typing };
    })
    .sort((a, b) => {
      const aTime = a.last ? Date.parse(a.last.created_at) : 0;
      const bTime = b.last ? Date.parse(b.last.created_at) : 0;
      if (aTime !== bTime) return bTime - aTime;
      return a.rel.name.localeCompare(b.rel.name);
    });

  return (
    <div className="col" style={{ gap: 6 }}>
      <span className="section-label">Chats</span>
      {threads.map(({ rel, last, pending, typing }) => (
        <Link key={rel.npc_id} to={`/phone/messages/${rel.npc_id}`} className="card wa-chat-card">
          <div className="row" style={{ gap: 10 }}>
            <Avatar name={rel.name} />
            <div className="grow col" style={{ gap: 2 }}>
              <div className="row between">
                <span style={{ fontWeight: 650, fontSize: 13.5 }}>{rel.name}</span>
                {last ? <span className="small muted">{relativeTime(last.created_at, state.save.now)}</span> : null}
              </div>
              <div className="row between small">
                <span className="muted truncate">
                  {typing
                    ? "Typing…"
                    : pending
                      ? "Waiting for reply…"
                      : last
                        ? last.sender === "player"
                          ? `You: ${last.body}`
                          : last.body
                        : rel.role}
                </span>

              </div>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

export function MessageThread() {
  const { npcId } = useParams();
  const state = useGameState();
  const { sendMessage, busy, error, refresh, typingNpcs, hiddenMessageIds } = useGame();
  const [draft, setDraft] = useState("");
  const [suggestOpen, setSuggestOpen] = useState(false);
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
      .filter((m) => m.npc_id === npcId && (m.channel ?? "phone") === "phone" && !hiddenMessageIds.has(m.id))
      .sort((a, b) => {
        const t = Date.parse(a.created_at) - Date.parse(b.created_at);
        if (t !== 0) return t;
        if (a.sender === b.sender) return 0;
        return a.sender === "player" ? -1 : 1;
      }),
    [state.messages, npcId, hiddenMessageIds],
  );

  // When the player also talks to this person face to face, mark each phone
  // bubble so the two chats stay easy to tell apart.
  const showChannel =
    thread.length > 0 &&
    state.messages.some((m) => m.npc_id === npcId && (m.channel ?? "phone") === "face_to_face");
  const pending = (state.pendingReplies ?? []).find(
    (p) => p.npc_id === npcId && (p.channel ?? "phone") === "phone",
  );
  const typing = Boolean(typingNpcs[typingKeyFor(npcId ?? "", "phone")]);
  const waitingOnNpc = Boolean(pending)
    || typing
    || Boolean(thread.length > 0 && thread[thread.length - 1].sender === "player");

  // An unanswered message is retried on the server. Poll while the player waits
  // so the reply appears on its own when the line comes back.
  useEffect(() => {
    if (!waitingOnNpc) return;
    const id = setInterval(() => void refresh(), 12_000);
    return () => clearInterval(id);
  }, [waitingOnNpc, refresh]);

  // Scroll only the phone body. scrollIntoView would also scroll the fixed
  // phone stage and shift the frame sideways.
  const scrollDown = () =>
    requestAnimationFrame(() => {
      const end = endRef.current;
      const body = end?.closest<HTMLElement>(".phone-body");
      if (end && body) body.scrollTop = body.scrollHeight;
    });

  // Show the last message when the thread opens, not the first.
  useEffect(() => {
    scrollDown();
  }, [thread.length, npcId]);

  if (!rel) return <Empty>Contact not found.</Empty>;

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    setSuggestOpen(false);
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
        <Avatar name={rel.name} />
        <div className="wa-header-info grow col">
          <span className="wa-name">{rel.name}</span>
          <span className="wa-status">
            {rel.phone ? `${rel.phone.slice(0, 4)} ${rel.phone.slice(4)}` : rel.role}
          </span>
        </div>
        <div className="wa-header-actions">
          <span className="wa-icon" aria-hidden><LineIcon name="phone" size={18} /></span>
          <span className="wa-icon" aria-hidden><LineIcon name="dots" size={18} /></span>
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
              {showChannel ? <span className="channel-tag">Phone</span> : null}
              {m.body}
              {meta?.proposedAction ? (
                <span className="small" style={{ display: "block", marginTop: 6, color: "var(--accent)" }}>
                  Suggested next step: {meta.proposedAction.label}
                </span>
              ) : null}
              <span className="wa-time">
                {clock(m.created_at)}
                {m.sender === "player" ? (() => {
                  const msgTime = Date.parse(m.created_at);
                  const seen = thread.some(
                    (x) => x.sender === "npc" && Date.parse(x.created_at) > msgTime,
                  );
                  if (seen) return <span className="wa-ticks blue">✓✓</span>;
                  if (!rel.online) return <span className="wa-ticks grey">✓</span>;
                  return <span className="wa-ticks grey">✓✓</span>;
                })() : null}
              </span>
            </div>
          );
        })}
        {pending || typing ? (
          <div className="wa-waiting" role="status">
            {typing ? (
              <span className="wa-typing" aria-hidden>
                <span className="wa-typing-dot" />
                <span className="wa-typing-dot" />
                <span className="wa-typing-dot" />
              </span>
            ) : null}
            <span>
              {typing
                ? "Typing…"
                : `Waiting for reply · ${rel.online_label ?? (rel.online ? "no answer yet" : "asleep")}`}
            </span>
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

      {error ? <Banner tone="bad">{error}</Banner> : null}

      {suggestOpen ? (
        <SuggestionChips
          key={thread.length}
          npcId={rel.npc_id}
          channel="phone"
          presets={presets}
          disabled={busy !== null}
          onPick={(line) => {
            setSuggestOpen(false);
            void sendLine(line);
          }}
        />
      ) : null}

      <div className="wa-composer composer">
        <button className="wa-attach" aria-label="Attach" type="button">
          <LineIcon name="paperclip" size={18} />
        </button>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={() => setSuggestOpen(true)}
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
          {busy === "message" ? "…" : (
            <LineIcon name={draft.trim().length === 0 ? "mic" : "send"} size={18} />
          )}
        </button>
      </div>
    </div>
  );
}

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

export { MailApp } from "./Mail";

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

export function BankApp() {
  const state = useGameState();
  const { transfer, transferToPerson, requestLoan, repayLoan, buyInsurance, busy, error } = useGame();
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

  const doInsure = async () => {
    if (busy) return;
    setNotice(null);
    const message = await buyInsurance();
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Accounts</span>
      {state.accounts.map((a) => (
        <Card key={a.id}>
          <span className="small muted">{a.label}</span>
          <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em" }}>{naira(a.balance)}</span>
          <span className="small muted">
            {a.kind === "personal" ? "Wallet" : a.kind === "bank" ? "Bank" : "Company"} account · Credit limit {naira(a.credit_limit)}
          </span>
          {a.kind === "bank" ? <span className="small muted">Monthly maintenance ₦500 · 0.5% transfer charge</span> : null}
          {a.kind === "personal" && state.robbery?.insuranceActive ? (
            <span className="row" style={{ gap: 6 }}>
              <span className="pill good">Covered</span>
              <span className="small muted">Wallet cover to {shortDate(state.robbery.insuranceUntil ?? "")}</span>
            </span>
          ) : null}
          <span className="small mono" style={{ color: "var(--muted-2)" }}>
            Account {a.account_number ? `${a.account_number.slice(0, 3)} ${a.account_number.slice(3, 6)} ${a.account_number.slice(6)}` : "—"}
          </span>
        </Card>
      ))}

      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {state.robbery ? (
        <Card>
          <span className="section-label">Wallet insurance</span>
          {state.robbery.insuranceActive ? (
            <span className="small">
              Covered to {shortDate(state.robbery.insuranceUntil ?? "")}. If you are robbed, the insurer pays back{" "}
              {state.robbery.insuranceCoverPct}% of the stolen wallet money.
            </span>
          ) : (
            <span className="small muted">
              Not covered. Wallet cover costs {naira(state.robbery.insurancePremium)} for{" "}
              {state.robbery.insuranceDays} days. The premium comes from your bank account, or your wallet if the bank is
              short. If you are robbed, the insurer pays back {state.robbery.insuranceCoverPct}% of the stolen wallet
              money.
            </span>
          )}
          {state.robbery.insurancePayout > 0 ? (
            <span className="small muted">
              Wallet insurance paid back {naira(state.robbery.insurancePayout)} after your last robbery.
            </span>
          ) : null}
          <button className="btn btn-sm btn-accent btn-block" disabled={busy !== null} onClick={() => void doInsure()}>
            {busy === "insurance"
              ? "Saving…"
              : `${state.robbery.insuranceActive ? "Extend cover" : "Buy cover"} · ${naira(state.robbery.insurancePremium)}`}
          </button>
        </Card>
      ) : null}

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
                      onClick={() =>
                        void repayLoan(l.id, "installment").then((message) => {
                          if (message) setNotice(message);
                        })
                      }
                    >
                      {busy === "repay" ? "…" : `Pay ${naira(Math.min(l.installment ?? l.outstanding ?? 0, l.outstanding ?? 0))}`}
                    </button>
                    <button
                      className="btn btn-sm btn-ghost"
                      disabled={busy !== null || !l.outstanding}
                      onClick={() =>
                        void repayLoan(l.id, "full").then((message) => {
                          if (message) setNotice(message);
                        })
                      }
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
  const [tab, setTab] = useState<"car" | "restaurant" | "school" | "shop" | "transport">("car");
  const properties = config?.properties ?? [];
  const owned = state.assets.filter((a) => a.status === "owned");
  const monthlyNet = owned.reduce((sum, a) => sum + a.monthly_income - a.monthly_upkeep, 0);
  const personal = state.accounts.find((a) => a.kind === "personal");

  const tabs: { id: typeof tab; label: string }[] = [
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
          <span className="muted">Personal balance</span>
          <span className="mono">{naira(personal?.balance ?? 0)}</span>
        </div>
        <div className="row between small">
          <span className="muted">Monthly net after upkeep</span>
          <span className="mono">{naira(monthlyNet)}</span>
        </div>
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}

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
                {a.kind === "house" ? (
                  <span className="small muted">You own your home. Rent has stopped. Renting and buying homes is in the Housing app.</span>
                ) : null}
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
        <Empty>You own no property yet. Buy a car, a business or a business premises below.</Empty>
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

      <Card className="accent">
        <span className="section-label">Homes</span>
        <span className="small muted">
          Renting and buying a home live in the Housing app. It shows every free flat, the deposit, the rent and the
          move-in step.
        </span>
        <Link className="btn btn-sm btn-block" to="/phone/housing">
          Open Housing app
        </Link>
      </Card>

      <span className="section-label">For sale</span>
      <div className="chips">
        {tabs.map((t) => (
          <button key={t.id} className={`chip ${tab === t.id ? "selected" : ""}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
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
        <Empty>No company on file yet. Register a business in the Business tab.</Empty>
        <Link className="btn btn-sm btn-accent" to="/business">
          Open Business
        </Link>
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
        {notice ? <Banner tone="good">{notice}</Banner> : null}
        {error ? <Banner tone="bad">{error}</Banner> : null}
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
        </Card>
      ) : null}
    </div>
  );
}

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

export { BoardroomApp as BoardPortalApp } from "./Boardroom";

export function DealRoomApp() {
  const state = useGameState();
  const { pursueDeal, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const owned = state.companies.find((c) => c.player_owned);

  const pursue = async (dealId: string) => {
    setNotice(null);
    const message = await pursueDeal(dealId);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="section-label">Deal pipeline</span>
      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}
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
          <button className="btn btn-sm btn-accent btn-block" disabled={busy !== null || !owned} onClick={() => void pursue("delivery-contract")}>
            {busy === "deal" ? "Starting…" : "Pursue deal"}
          </button>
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
          <button className="btn btn-sm btn-accent btn-block" disabled={busy !== null || !owned} onClick={() => void pursue("retail-pilot")}>
            {busy === "deal" ? "Starting…" : "Pursue deal"}
          </button>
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
          <button className="btn btn-sm btn-accent btn-block" disabled={busy !== null || !owned} onClick={() => void pursue("services-retainer")}>
            {busy === "deal" ? "Starting…" : "Pursue deal"}
          </button>
      </Card>
      {owned ? (
        <Card className="accent">
          <span className="section-label">Your company</span>
          <span style={{ fontWeight: 650 }}>{owned.name}</span>
        </Card>
      ) : null}
    </div>
  );
}

export function NextStageApp() {
  const state = useGameState();
  const owned = state.companies.find((c) => c.player_owned);
  return (
    <div className="col" style={{ gap: 10 }}>
      <Card>
        <span className="section-label">Not available yet</span>
        <span className="small muted">
          {owned ? "Company owner, limited governance access" : state.employment ? "Employed, no governance access" : "No employer"}
        </span>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bills, weather, sport, trading and business tracking
// ---------------------------------------------------------------------------

export function BillsApp() {
  const state = useGameState();
  const { payBill, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const unpaid = state.bills.filter((b) => b.status !== "paid");
  const paid = state.bills.filter((b) => b.status === "paid");
  const dueTotal = unpaid.reduce((sum, b) => sum + Number(b.amount), 0);
  const personal = state.accounts.find((a) => a.kind === "personal");

  const pay = async (id: string) => {
    setNotice(null);
    const message = await payBill(id);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Bills this month</span>
        <span style={{ fontSize: 24, fontWeight: 700 }}>{naira(dueTotal)}</span>
        <span className="small muted">
          {unpaid.length} open · wallet {naira(personal?.balance ?? 0)}
        </span>
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <span className="section-label">Open bills</span>
      {unpaid.length === 0 ? <Empty>Everything is paid. Good.</Empty> : null}
      {unpaid.map((bill) => (
        <Card key={bill.id}>
          <div className="row between">
            <div className="col">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{bill.title}</span>
              <span className="small muted">{bill.provider}</span>
            </div>
            <span className={`pill ${bill.overdue ? "bad" : ""}`}>{bill.overdue ? "late" : "due"}</span>
          </div>
          <div className="row between small">
            <span className="muted">Due {shortDate(bill.due_at)}</span>
            <span className="mono">{naira(bill.amount)}</span>
          </div>
          {bill.note ? <span className="small muted">{bill.note}</span> : null}
          <button
            className="btn btn-sm btn-accent btn-block"
            disabled={busy !== null}
            onClick={() => void pay(bill.id)}
          >
            {busy === "bill" ? "Paying…" : `Pay ${naira(bill.amount)}`}
          </button>
        </Card>
      ))}

      <span className="section-label">Paid</span>
      {paid.slice(0, 6).map((bill) => (
        <div key={bill.id} className="row between">
          <div className="col">
            <span className="small" style={{ fontWeight: 600 }}>{bill.title}</span>
            <span className="small muted">{bill.provider}{bill.note ? ` · ${bill.note}` : ""}</span>
          </div>
          <div className="col" style={{ alignItems: "flex-end" }}>
            <span className="mono small">{naira(bill.amount)}</span>
            <span className="pill good">paid</span>
          </div>
        </div>
      ))}
      {paid.length === 0 ? <p className="small muted">No bills paid yet this month.</p> : null}
    </div>
  );
}

export function WeatherApp() {
  const state = useGameState();
  const weather = state.weather;
  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent weather-hero">
        <span className="section-label">{weather.city} now</span>
        <div className="row" style={{ gap: 12, alignItems: "center" }}>
          <LineIcon name="weather" color="var(--accent-2)" size={42} />
          <div className="col">
            <span style={{ fontSize: 34, fontWeight: 700, lineHeight: 1 }}>{weather.current.high}°</span>
            <span className="small muted">{weather.current.label} · low {weather.current.low}°</span>
          </div>
        </div>
        <div className="row between small">
          <span className="muted">Rain chance</span>
          <span>{weather.current.rain}%</span>
        </div>
        <div className="row between small">
          <span className="muted">Humidity</span>
          <span>{weather.current.humidity}%</span>
        </div>

      </Card>

      <span className="section-label">Next days</span>
      {weather.forecast.map((day) => (
        <Card key={day.date}>
          <div className="row between">
            <div className="row" style={{ gap: 10 }}>
              <LineIcon name="weather" color="var(--accent-2)" size={22} />
              <div className="col">
                <span style={{ fontWeight: 650, fontSize: 13.5 }}>{shortDate(day.date)}</span>
                <span className="small muted">{day.label}</span>
              </div>
            </div>
            <div className="col" style={{ alignItems: "flex-end" }}>
              <span className="mono small">{day.high}° / {day.low}°</span>
              <span className="small muted">{day.rain}% rain</span>
            </div>
          </div>
        </Card>
      ))}

    </div>
  );
}

export function SportsApp() {
  const state = useGameState();
  const { buyTicket, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const sports = state.sports;

  const buy = async (id: string) => {
    setNotice(null);
    const message = await buyTicket(id);
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">{sports.league}</span>
        <span className="small muted">City Stadium holds the big matches. A seat goes on your calendar.</span>
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <span className="section-label">Fixtures</span>
      {sports.fixtures.map((f) => (
        <Card key={f.id}>
          <div className="row between">
            <div className="col">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{f.home} vs {f.away}</span>
              <span className="small muted">{shortDate(f.date)} · {f.kickoff} · {f.venue}</span>
            </div>
            <span className={`pill ${f.score ? "good" : "accent"}`}>{f.score ?? "on sale"}</span>
          </div>
          {!f.score ? (
            <button
              className="btn btn-sm btn-accent btn-block"
              disabled={busy !== null}
              onClick={() => void buy(f.id)}
            >
              {busy === "ticket" ? "Booking…" : `Buy seat · ${naira(f.ticket)}`}
            </button>
          ) : null}
        </Card>
      ))}

      <span className="section-label">Table</span>
      <Card>
        <div className="row between small muted">
          <span style={{ width: 22 }}>#</span>
          <span className="grow">Club</span>
          <span>P</span>
          <span>W</span>
          <span>D</span>
          <span>L</span>
          <span style={{ width: 32, textAlign: "right" }}>Pts</span>
        </div>
        {sports.table.map((row, index) => (
          <div key={row.name} className="row between small" style={{ padding: "4px 0" }}>
            <span style={{ width: 22, color: "var(--muted-2)" }}>{index + 1}</span>
            <span className="grow truncate" style={{ fontWeight: index < 3 ? 650 : 400 }}>{row.name}</span>
            <span>{row.played}</span>
            <span>{row.won}</span>
            <span>{row.drawn}</span>
            <span>{row.lost}</span>
            <span className="mono" style={{ width: 32, textAlign: "right" }}>{row.points}</span>
          </div>
        ))}
      </Card>

      <span className="section-label">Latest results</span>
      {sports.results.map((f) => (
        <div key={f.id} className="row between small">
          <span className="muted">{f.home} vs {f.away}</span>
          <span className="mono">{f.score}</span>
        </div>
      ))}
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (!values || values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 120;
  const height = 34;
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * width},${height - ((v - min) / range) * height}`)
    .join(" ");
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const OWNERSHIP_COLORS = ["var(--accent-2)", "var(--accent)", "var(--accent-4)", "var(--accent-3)"];

export function TradeApp() {
  const state = useGameState();
  const { trade, busy, error } = useGame();
  const [ticker, setTicker] = useState(state.market[0]?.ticker ?? "MER");
  const [quantity, setQuantity] = useState("10");
  const [notice, setNotice] = useState<string | null>(null);
  const [sectorFilter, setSectorFilter] = useState("All");
  const quote = state.market.find((m) => m.ticker === ticker) ?? state.market[0];
  const qty = Math.floor(Number(quantity));
  const cost = quote ? quote.price * (Number.isFinite(qty) ? qty : 0) : 0;
  const personal = state.accounts.find((a) => a.kind === "personal");
  const holding = state.holdings.find((h) => h.ticker === ticker);
  const ownershipColors = OWNERSHIP_COLORS;

  const sectors = useMemo(() => ["All", ...Array.from(new Set(state.market.map((m) => m.sector)))], [state.market]);
  const filteredMarket = useMemo(
    () => (sectorFilter === "All" ? state.market : state.market.filter((m) => m.sector === sectorFilter)),
    [state.market, sectorFilter],
  );

  const indexQuote = state.market.find((m) => m.ticker === "LEK") ?? state.market[0];
  const gainers = state.market.filter((m) => m.change > 0).length;
  const losers = state.market.filter((m) => m.change < 0).length;
  const breadth = state.market.length ? Math.round((gainers / state.market.length) * 100) : 0;
  const totalVolume = state.market.reduce((sum, m) => sum + m.volume, 0);
  const portfolioGain = state.holdings.reduce((sum, h) => sum + h.gain, 0);

  const allocation = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of state.holdings) {
      const q = state.market.find((m) => m.ticker === h.ticker);
      const sector = q?.sector ?? "Other";
      map.set(sector, (map.get(sector) ?? 0) + h.value);
    }
    const rows = Array.from(map.entries()).map(([sector, value]) => ({ sector, value }));
    const total = rows.reduce((sum, r) => sum + r.value, 0) || 1;
    return rows
      .map((r) => ({ ...r, pct: (r.value / total) * 100 }))
      .sort((a, b) => b.value - a.value);
  }, [state.holdings, state.market]);

  const sectorMix = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of state.market) map.set(m.sector, (map.get(m.sector) ?? 0) + m.marketCap);
    const rows = Array.from(map.entries()).map(([sector, cap]) => ({ sector, cap }));
    const max = Math.max(...rows.map((r) => r.cap), 1);
    return rows.map((r) => ({ ...r, pct: (r.cap / max) * 100 })).sort((a, b) => b.cap - a.cap);
  }, [state.market]);

  const formatVolume = (value: number) =>
    value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)}m` : value >= 1_000 ? `${Math.round(value / 1_000)}k` : String(value);

  const send = async (side: "buy" | "sell") => {
    setNotice(null);
    if (!Number.isFinite(qty) || qty < 1) return;
    const message = await trade(ticker, side, qty);
    if (message) setNotice(message);
  };

  const setQuickQty = (value: number) => setQuantity(String(value));

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Your portfolio</span>
        <div className="row between" style={{ alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: 22, fontWeight: 700 }}>{naira(state.portfolioValue)}</span>
          <span className={`small ${portfolioGain >= 0 ? "amount-pos" : "amount-neg"}`}>
            {portfolioGain >= 0 ? "+" : ""}{naira(portfolioGain)}
          </span>
        </div>
        <span className="small muted">
          {state.holdings.length} position{state.holdings.length === 1 ? "" : "s"} · cash {naira(personal?.balance ?? 0)}
        </span>
        {allocation.length > 0 ? (
          <div className="col" style={{ gap: 4, marginTop: 4 }}>
            <div className="mix-bar">
              {allocation.map((row, i) => (
                <div key={row.sector} style={{ width: `${row.pct}%`, background: OWNERSHIP_COLORS[i % OWNERSHIP_COLORS.length] }} />
              ))}
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              {allocation.map((row, i) => (
                <span key={row.sector} className="small muted">
                  <span className="legend-dot" style={{ background: OWNERSHIP_COLORS[i % OWNERSHIP_COLORS.length], display: "inline-block", marginRight: 4 }} />
                  {row.sector} {Math.round(row.pct)}%
                </span>
              ))}
            </div>
          </div>
        ) : (
          <span className="small muted">Buy a position to see your sector mix.</span>
        )}
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}
      {error ? <Banner tone="bad">{error}</Banner> : null}

      <Card>
        <span className="section-label">Market pulse</span>
        <div className="row between" style={{ gap: 8 }}>
          <div className="col" style={{ minWidth: 0 }}>
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{indexQuote?.ticker} · {indexQuote?.name}</span>
            <span className="small muted">Lekota Index</span>
          </div>
          <div className="col" style={{ alignItems: "flex-end" }}>
            <span className="mono">{naira(indexQuote?.price ?? 0)}</span>
            <span className={`small ${indexQuote && indexQuote.change >= 0 ? "amount-pos" : "amount-neg"}`}>
              {indexQuote && indexQuote.change >= 0 ? "+" : ""}{naira(indexQuote?.change ?? 0)}
            </span>
          </div>
        </div>
        <div className="row between small" style={{ gap: 8, flexWrap: "wrap" }}>
          <span className="muted">Advancers {gainers}</span>
          <span className="muted">Decliners {losers}</span>
          <span className="muted">Volume {formatVolume(totalVolume)}</span>
        </div>
        <div className="mix-bar" style={{ height: 8 }}>
          <div style={{ width: `${breadth}%`, background: "var(--good)" }} />
          <div style={{ width: `${100 - breadth}%`, background: "var(--bad)" }} />
        </div>
        <span className="small muted">{breadth}% of listed stocks are up today.</span>
      </Card>

      {quote ? (
        <Card>
          <span className="section-label">Selected company · {quote.ticker}</span>
          <div className="row between" style={{ gap: 8 }}>
            <div className="col" style={{ minWidth: 0 }}>
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{quote.name}</span>
              <span className="small muted">{quote.sector} · {quote.hq}</span>
            </div>
            <div className="col" style={{ alignItems: "flex-end" }}>
              <span className="mono">{naira(quote.price)}</span>
              <span className={`small ${quote.change >= 0 ? "amount-pos" : "amount-neg"}`}>
                {quote.change >= 0 ? "+" : ""}{naira(quote.change)} · {quote.changePct >= 0 ? "+" : ""}{quote.changePct}%
              </span>
            </div>
          </div>
          <Sparkline values={quote.history} />
          <div className="trade-stat-grid">
            <div className="trade-stat">
              <span className="trade-stat-label">Market cap</span>
              <span className="trade-stat-value">{naira(quote.marketCap, true)}</span>
            </div>
            <div className="trade-stat">
              <span className="trade-stat-label">Volume</span>
              <span className="trade-stat-value">{formatVolume(quote.volume)}</span>
            </div>
            <div className="trade-stat">
              <span className="trade-stat-label">Day range</span>
              <span className="trade-stat-value">{naira(quote.dayLow)}–{naira(quote.dayHigh)}</span>
            </div>
            <div className="trade-stat">
              <span className="trade-stat-label">Dividend</span>
              <span className="trade-stat-value">{quote.dividendYield}%</span>
            </div>
            <div className="trade-stat">
              <span className="trade-stat-label">Prev. close</span>
              <span className="trade-stat-value">{naira(quote.prevClose)}</span>
            </div>
            <div className="trade-stat">
              <span className="trade-stat-label">Staff</span>
              <span className="trade-stat-value">{quote.employees ? quote.employees.toLocaleString("en-NG") : "—"}</span>
            </div>
          </div>
          <span className="section-label">Investor mix</span>
          <div className="mix-bar" style={{ height: 12 }}>
            {quote.ownership.map((o, i) => (
              <div key={o.label} style={{ width: `${o.pct}%`, background: ownershipColors[i % ownershipColors.length] }} />
            ))}
          </div>
          <div className="legend-grid">
            {quote.ownership.map((o, i) => (
              <div key={o.label} className="row small" style={{ gap: 6 }}>
                <span className="legend-dot" style={{ background: ownershipColors[i % ownershipColors.length] }} />
                <span className="muted">{o.label}</span>
                <span className="mono" style={{ marginLeft: "auto" }}>{o.pct}%</span>
              </div>
            ))}
          </div>
          {quote.employees > 0 ? (
            <span className="small muted">{quote.employees.toLocaleString("en-NG")} staff in {quote.hq}.</span>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <span className="section-label">Order · {quote?.name}</span>
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {[10, 50, 100, 500].map((value) => (
            <button key={value} type="button" className="chip" onClick={() => setQuickQty(value)}>
              {value}
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 8, marginTop: 4 }}>
          <input
            className="input"
            type="number"
            min={1}
            max={500}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            aria-label="Share quantity"
          />
          <span className="mono small" style={{ alignSelf: "center", whiteSpace: "nowrap" }}>{naira(cost)}</span>
        </div>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <button className="btn btn-accent grow" disabled={busy !== null || !quote || qty < 1} onClick={() => void send("buy")}>
            {busy === "trade" ? "…" : "Buy"}
          </button>
          <button className="btn grow" disabled={busy !== null || qty < 1 || !holding || holding.quantity < qty} onClick={() => void send("sell")}>
            Sell
          </button>
        </div>
        {holding ? (
          <span className="small muted">You hold {holding.quantity} shares · avg {naira(holding.avg_price)}.</span>
        ) : (
          <span className="small muted">No position yet.</span>
        )}
      </Card>

      <span className="section-label">Sector mix</span>
      <Card>
        {sectorMix.map((row) => (
          <div key={row.sector} style={{ padding: "4px 0" }}>
            <div className="row between small" style={{ marginBottom: 4 }}>
              <span className="muted">{row.sector}</span>
              <span className="mono">{naira(row.cap, true)}</span>
            </div>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${row.pct}%` }} />
            </div>
          </div>
        ))}
      </Card>

      <span className="section-label">Holdings</span>
      {state.holdings.length === 0 ? <Empty>No shares yet. Buy a position below.</Empty> : null}
      {state.holdings.map((h) => (
        <Card key={h.id}>
          <div className="row between">
            <span style={{ fontWeight: 650 }}>{h.ticker} · {h.name}</span>
            <span className={`small ${h.gain >= 0 ? "amount-pos" : "amount-neg"}`}>{h.gain >= 0 ? "+" : ""}{naira(h.gain)}</span>
          </div>
          <div className="row between small">
            <span className="muted">{h.quantity} shares · avg {naira(h.avg_price)}</span>
            <span className="mono">{naira(h.price)}</span>
          </div>
          <div className="row between small">
            <span className="muted">Value</span>
            <span className="mono">{naira(h.value)}</span>
          </div>
        </Card>
      ))}

      <div className="row between" style={{ gap: 8 }}>
        <span className="section-label">Market</span>
        <div className="chips" style={{ justifyContent: "flex-end" }}>
          {sectors.map((sector) => (
            <button
              key={sector}
              type="button"
              className={`chip ${sectorFilter === sector ? "selected" : ""}`.trim()}
              onClick={() => setSectorFilter(sector)}
            >
              {sector}
            </button>
          ))}
        </div>
      </div>
      {filteredMarket.map((m) => (
        <button
          key={m.ticker}
          className={`card ${m.ticker === ticker ? "accent" : ""}`}
          style={{ textAlign: "left" }}
          onClick={() => setTicker(m.ticker)}
        >
          <div className="row between" style={{ gap: 8 }}>
            <div className="col" style={{ minWidth: 0 }}>
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{m.ticker} · {m.name}</span>
              <span className="small muted">{m.sector} · {m.changePct >= 0 ? "up" : "down"} {Math.abs(m.changePct)}%</span>
            </div>
            <div className="col" style={{ alignItems: "flex-end", flex: "none" }}>
              <span className="mono">{naira(m.price)}</span>
              <span className={`small ${m.change >= 0 ? "amount-pos" : "amount-neg"}`}>
                {m.change >= 0 ? "+" : ""}{naira(m.change)}
              </span>
            </div>
          </div>
          <Sparkline values={m.history} />
        </button>
      ))}
    </div>
  );
}

export function BusinessApp() {
  const state = useGameState();
  const { startProject, busy, error, config } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const owned = state.companies.find((c) => c.player_owned);
  if (!owned) {
    return (
      <div className="col" style={{ gap: 10 }}>
        <Empty>No company on file yet. Register a business in the Business tab.</Empty>
        <Link className="btn btn-sm btn-accent" to="/business">
          Open Business
        </Link>
      </div>
    );
  }
  const payroll = state.departments.reduce((sum, d) => sum + d.headcount * d.salary, 0);
  const staff = state.departments.reduce((sum, d) => sum + d.headcount, 0);
  const active = state.projects.filter((p) => p.status === "active");
  const completed = state.projects.filter((p) => p.status === "completed");
  const earned = completed.reduce((sum, p) => sum + Number(p.payout), 0);
  const spent = completed.reduce((sum, p) => sum + Number(p.cost), 0);
  const companyTx = state.transactions.filter((t) =>
    state.accounts.some((a) => a.kind === "company" && a.id === t.account_id),
  );
  const inflow = companyTx.filter((t) => t.amount > 0).reduce((sum, t) => sum + t.amount, 0);
  const outflow = companyTx.filter((t) => t.amount < 0).reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const start = async (templateId: string) => {
    setNotice(null);
    const message = await startProject(templateId);
    if (message) setNotice(message);
  };

  const rows: { label: string; value: string; tone?: string }[] = [
    { label: "Cash", value: naira(owned.cash, true) },
    { label: "Valuation", value: naira(owned.valuation, true) },
    { label: "Monthly payroll", value: naira(payroll), tone: "amount-neg" },
    { label: "Staff", value: String(staff) },
    { label: "Completed contract profit", value: naira(earned - spent), tone: earned - spent >= 0 ? "amount-pos" : "amount-neg" },
    { label: "Money in (recent)", value: naira(inflow), tone: "amount-pos" },
    { label: "Money out (recent)", value: naira(outflow), tone: "amount-neg" },
    { label: "Reputation", value: `${owned.reputation}/100` },
  ];

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="small muted">{owned.industry}</span>
        <span style={{ fontSize: 19, fontWeight: 700 }}>{owned.name}</span>
        <span className="small muted">{active.length} active contract{active.length === 1 ? "" : "s"} · {staff} on payroll</span>
      </Card>

      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      <span className="section-label">Tracking</span>
      <Card>
        {rows.map((row) => (
          <div key={row.label} className="row between small" style={{ padding: "4px 0" }}>
            <span className="muted">{row.label}</span>
            <span className={`mono ${row.tone ?? ""}`}>{row.value}</span>
          </div>
        ))}
      </Card>

      <span className="section-label">Contracts</span>
      {active.length === 0 ? <Empty>No running contract. Start one below.</Empty> : null}
      {active.map((p) => (
        <Card key={p.id}>
          <div className="row between">
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{p.name}</span>
            <span className="pill accent">running</span>
          </div>
          <div className="row between small">
            <span className="muted">Cost {naira(p.cost)}</span>
            <span className="mono">payout {naira(p.payout)}</span>
          </div>
          <span className="small muted">Delivers {shortDate(p.ends_at)}.</span>
        </Card>
      ))}

      {active.length === 0 ? (
        <>
          <span className="section-label">Pursue a contract</span>
          {(config?.projectTemplates ?? []).map((t) => (
            <Card key={t.id}>
              <div className="row between">
                <span style={{ fontWeight: 650, fontSize: 13.5 }}>{t.name}</span>
                <button
                  className="btn btn-sm btn-accent"
                  disabled={busy !== null}
                  onClick={() => void start(t.id)}
                >
                  {busy === "project" ? "…" : "Start"}
                </button>
              </div>
              <span className="small muted">
                {t.department} · {naira(t.cost)} cost · {t.days} days · payout up to {naira(t.payout)}
              </span>
            </Card>
          ))}
        </>
      ) : null}

      <span className="section-label">Recent company money</span>
      <Card>
        {companyTx.slice(0, 8).map((t) => (
          <div key={t.id} className="row between small" style={{ padding: "3px 0" }}>
            <span className="muted truncate" style={{ maxWidth: "65%" }}>{t.description}</span>
            <span className={`mono ${t.amount >= 0 ? "amount-pos" : "amount-neg"}`}>{naira(t.amount)}</span>
          </div>
        ))}
        {companyTx.length === 0 ? <p className="small muted">No company transactions yet.</p> : null}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Police, housing, food delivery, gym and hospital apps
// ---------------------------------------------------------------------------

const POLICE_CASE_STATUS: Record<string, string> = {
  none: "Not reported",
  pending: "Under review",
  recovered: "Recovered",
  closed: "Closed",
};

export function PoliceApp() {
  const state = useGameState();
  const { reportRobbery, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const cases = state.policeCases ?? [];
  const robbery = state.robbery;

  const report = async () => {
    if (busy) return;
    setNotice(null);
    const message = await reportRobbery();
    if (message) setNotice(message);
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Metropolitan Police</span>
        <span style={{ fontWeight: 650, fontSize: 14 }}>Robbery reports</span>
        <span className="small muted">
          Report a robbery within 7 days. A case settles in 3 days. If the police find the robbers, half of the loss not
          paid by insurance comes back to your wallet.
        </span>
        {robbery?.lastAt ? (
          <div className="row between small">
            <span className="muted">Last robbery</span>
            <span className="mono">
              {shortDate(robbery.lastAt)} · {naira(robbery.lastAmount)}
            </span>
          </div>
        ) : null}
      </Card>

      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      <span className="section-label">Your cases</span>
      {cases.length === 0 ? (
        <Empty>No robbery on record. Your record is clean.</Empty>
      ) : (
        cases.map((c) => (
          <Card key={c.id}>
            <div className="row between">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>Robbery · {shortDate(c.robberyAt)}</span>
              <span
                className={`pill ${c.status === "recovered" ? "good" : c.status === "pending" ? "accent" : c.status === "none" ? "bad" : ""}`}
              >
                {POLICE_CASE_STATUS[c.status] ?? c.status}
              </span>
            </div>
            <div className="row between small">
              <span className="muted">Taken from wallet</span>
              <span className="mono">{naira(c.amount)}</span>
            </div>
            {c.payout > 0 ? (
              <div className="row between small">
                <span className="muted">Recovered</span>
                <span className="mono amount-pos">{naira(c.payout)}</span>
              </div>
            ) : null}
            {c.status === "pending" && c.dueAt ? (
              <span className="small muted">Police update due {shortDate(c.dueAt)}.</span>
            ) : null}
            {c.status === "none" && c.canReport ? (
              <button
                className="btn btn-sm btn-accent btn-block"
                style={{ marginTop: 8 }}
                disabled={busy !== null}
                onClick={() => void report()}
              >
                {busy === "police" ? "Filing…" : "Report to police"}
              </button>
            ) : null}
            {c.status === "none" && !c.canReport ? (
              <span className="small muted">
                This case can no longer be reported. The police take reports within 7 days of the robbery.
              </span>
            ) : null}
          </Card>
        ))
      )}

      <Link className="btn btn-block" to="/phone/bank">
        Wallet insurance in Bank
      </Link>
    </div>
  );
}

export function HousingApp() {
  const state = useGameState();
  const { rentHome, buyHome, moveInHome, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const [housingMode, setHousingMode] = useState<"rent" | "lease" | "buy" | "mortgage">("rent");
  const housing = state.housing;

  const say = (line: string | null) => {
    if (line) setNotice(line);
  };

  if (!housing) {
    return (
      <div className="col" style={{ gap: 10 }}>
        <Empty>No housing record yet.</Empty>
      </div>
    );
  }

  return (
    <div className="col" style={{ gap: 10 }}>
      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {housing.pendingMoveIn ? (
        <Card className="accent">
          <div className="row between">
            <span style={{ fontWeight: 650 }}>{housing.pendingMoveIn.label}</span>
            <span className="pill accent">Ready to move in</span>
          </div>
          <span className="small muted">
            {housing.pendingMoveIn.building} · {housing.pendingMoveIn.mode}
          </span>
          <button
            className="btn btn-sm btn-accent"
            disabled={busy !== null}
            onClick={() => void moveInHome(housing.pendingMoveIn!.householdId).then(say)}
          >
            {busy === "housing" ? "Moving…" : "Move in now"}
          </button>
          <span className="small muted">
            This moves you out of {housing.home?.building ?? "your current home"} to {housing.pendingMoveIn.building}.
            Kemi and the whole family move with you.
          </span>
        </Card>
      ) : null}

      <Card>
        <span className="section-label">Your home</span>
        {housing.home ? (
          <>
            <div className="row between">
              <span style={{ fontWeight: 650 }}>{housing.home.label}</span>
              <span className="pill">{housing.home.tenancy ?? housing.home.kind}</span>
            </div>
            <span className="small muted">
              {housing.home.building}
              {housing.tenancy ? ` · ${housing.tenancy.mode} · rent ${naira(housing.tenancy.monthly_rent)}/month` : ""}
            </span>
            {housing.tenancy?.ends_at ? (
              <span className="small muted">
                Agreement ends {shortDate(housing.tenancy.ends_at)}
                {housing.tenancy.months_left !== null ? ` (${housing.tenancy.months_left} months)` : ""}
              </span>
            ) : null}
            <span className="small muted">Landlord: {housing.tenancy?.landlord ?? "Private owner"}</span>
            <div className="row between small">
              <span className="muted">Service charge</span>
              <span className="mono">{naira(housing.tenancy?.service_charge ?? 0)}</span>
            </div>
            <div className="row between small">
              <span className="muted">Security, waste, maintenance</span>
              <span className="mono">
                {naira(housing.monthlyCharges.security + housing.monthlyCharges.waste + housing.monthlyCharges.maintenance)}
              </span>
            </div>
            <span className="section-label">Household</span>
            {housing.members.map((member) => (
              <div key={member.id} className="row between small">
                <span>{member.name}</span>
                <span className="muted">
                  {member.relation} · age {member.age}
                </span>
              </div>
            ))}
          </>
        ) : (
          <span className="small muted">No home on record.</span>
        )}
      </Card>

      <span className="section-label">Available homes</span>
      <div className="row" style={{ gap: 6 }}>
        {(["rent", "lease", "buy", "mortgage"] as const).map((mode) => (
          <button
            key={mode}
            className={`chip ${housingMode === mode ? "selected" : ""}`}
            onClick={() => setHousingMode(mode)}
          >
            {mode === "lease" ? "Lease" : mode === "buy" ? "Buy cash" : mode === "mortgage" ? "Mortgage" : "Rent"}
          </button>
        ))}
      </div>
      <span className="small muted">{housing.chargesNote}</span>
      {housing.listings.length === 0 ? (
        <Empty>No flat is free at the moment.</Empty>
      ) : (
        housing.listings.map((listing) => {
          const upfront =
            housingMode === "rent"
              ? (listing.monthly_payment ? listing.monthly_rent : listing.annual_rent) +
                listing.deposit +
                listing.agency_fee +
                listing.legal_fee +
                listing.agreement_fee +
                listing.service_charge
              : housingMode === "lease"
                ? listing.lease.advance + listing.legal_fee + listing.agreement_fee + listing.service_charge
                : housingMode === "buy"
                  ? listing.purchase_price +
                    Math.round(listing.purchase_price * 0.03) +
                    Math.round(listing.purchase_price * 0.015) +
                    listing.agreement_fee
                  : listing.mortgage.down +
                    Math.round(listing.purchase_price * 0.03) +
                    Math.round(listing.purchase_price * 0.015) +
                    listing.agreement_fee;
          return (
            <Collapse key={listing.id} title={listing.label} summary={`${naira(upfront)} up front`}>
              <div className="col" style={{ gap: 2 }}>
                <span className="small muted">
                  {listing.building} · {listing.neighbourhood} · {listing.bedrooms} bedroom
                  {listing.bedrooms === 1 ? "" : "s"}
                </span>
                <div className="row between small">
                  <span className="muted">Monthly rent</span>
                  <span className="mono">{naira(listing.monthly_rent)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Yearly rent</span>
                  <span className="mono">{naira(listing.annual_rent)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Deposit</span>
                  <span className="mono">{naira(listing.deposit)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Agency and legal</span>
                  <span className="mono">{naira(listing.agency_fee + listing.legal_fee + listing.agreement_fee)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Purchase price</span>
                  <span className="mono">{naira(listing.purchase_price)}</span>
                </div>
                <div className="row between small">
                  <span className="muted">Mortgage (monthly)</span>
                  <span className="mono">{naira(listing.mortgage.monthly)}</span>
                </div>
                <span className="small muted">
                  {listing.landlord} · {listing.monthly_payment ? "monthly rent accepted" : "yearly rent in advance only"}
                </span>
                <button
                  className="btn btn-sm btn-accent"
                  disabled={busy !== null}
                  onClick={() => {
                    if (housingMode === "rent" || housingMode === "lease") {
                      void rentHome(listing.id, housingMode).then(say);
                    } else {
                      void buyHome(listing.id, housingMode).then(say);
                    }
                  }}
                >
                  {housingMode === "rent"
                    ? `Rent · ${naira(upfront)} up front`
                    : housingMode === "lease"
                      ? `Lease · ${naira(upfront)}`
                      : housingMode === "buy"
                        ? `Buy · ${naira(upfront)}`
                        : `Mortgage · ${naira(upfront)} down`}
                </button>
                <span className="small muted">
                  After you pay, choose Move in to leave {housing.home?.building ?? "your current home"}. Kemi and the whole
                  family move with you.
                </span>
              </div>
            </Collapse>
          );
        })
      )}
    </div>
  );
}

export function FoodApp() {
  const state = useGameState();
  const { refresh } = useGame();
  const [menu, setMenu] = useState<{ deliveryFee: number; meals: MealOption[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [ordering, setOrdering] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.deliveryMeals();
      setMenu({ deliveryFee: data.deliveryFee, meals: data.meals });
      setError(null);
    } catch (e) {
      setMenu(null);
      setError(e instanceof Error ? e.message : "The menu did not load.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const order = async (mealId: string) => {
    if (ordering) return;
    setNotice(null);
    setError(null);
    setOrdering(mealId);
    try {
      const result = await api.orderMeal(mealId, true);
      setNotice(result.message);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The order did not go through.");
    } finally {
      setOrdering(null);
    }
  };

  const fee = menu?.deliveryFee ?? 0;
  const wallet = state.accounts.find((a) => a.kind === "personal")?.balance ?? 0;

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Food delivery</span>
        <span style={{ fontWeight: 650, fontSize: 14 }}>City restaurants, to your door</span>
        <span className="small muted">
          A delivery fee of {naira(fee)} is added to each order. Your food arrives at once.
        </span>
        <div className="row between small">
          <span className="muted">Wallet</span>
          <span className="mono">{naira(wallet)}</span>
        </div>
        <div className="row" style={{ gap: 12 }}>
          <div className="grow">
            <Meter label="Food" value={state.character.food ?? 100} tone="food" />
          </div>
          <div className="grow">
            <Meter label="Water" value={state.character.hydration ?? 100} />
          </div>
        </div>
      </Card>

      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      <div className="row between">
        <span className="section-label">Menu</span>
        <button className="btn btn-sm btn-ghost" disabled={loading} onClick={() => void load()}>
          {loading ? "…" : "Refresh"}
        </button>
      </div>
      {loading && !menu ? <Empty>Loading menu…</Empty> : null}
      {(menu?.meals ?? []).map((meal) => (
        <Card key={meal.id}>
          <div className="row between">
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{meal.name}</span>
            <span className="mono">{naira(meal.price + fee)}</span>
          </div>
          <span className="small muted">
            Food +{meal.nutrition ?? 0} · Water +{meal.hydration ?? 0} · Energy +6
          </span>
          <span className="small muted">
            Meal {naira(meal.price)} + delivery {naira(fee)}
          </span>
          <button
            className="btn btn-sm btn-accent btn-block"
            style={{ marginTop: 8 }}
            disabled={ordering !== null}
            onClick={() => void order(meal.id)}
          >
            {ordering === meal.id ? "Ordering…" : `Order · ${naira(meal.price + fee)}`}
          </button>
        </Card>
      ))}
    </div>
  );
}

export function HospitalApp() {
  const state = useGameState();
  const { payHospitalBill, registerBirth, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const hospital = state.hospital;
  const bills = state.family?.medicalBills ?? [];
  const upcoming = state.family?.upcoming ?? [];
  const say = (line: string | null) => {
    if (line) setNotice(line);
  };

  if (!hospital) {
    return (
      <div className="col" style={{ gap: 10 }}>
        <Empty>No hospital record yet.</Empty>
      </div>
    );
  }

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Hospital care</span>
        <span style={{ fontWeight: 650, fontSize: 14 }}>
          {hospital.atHospital ? hospital.hospitalName : "Not at a hospital"}
        </span>
        <span className="small muted">
          {hospital.atHospital
            ? hospital.note
            : "Travel to a hospital in World to see the family ward. Bills and visits for your family show here."}
        </span>
      </Card>

      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {hospital.atHospital ? (
        <>
          <span className="section-label">Family ward</span>
          {hospital.patients.length === 0 ? (
            <Empty>No relative is under care here now.</Empty>
          ) : (
            <Card>
              {hospital.patients.map((patient) => (
                <div key={patient.id} className="col" style={{ gap: 4, marginTop: 4 }}>
                  <div className="row between">
                    <span style={{ fontWeight: 650 }}>
                      {patient.patient_name} · {patient.relationship}
                    </span>
                    <span className="pill">{patient.department}</span>
                  </div>
                  <span className="small muted">
                    {patient.type.replace(/_/g, " ")} · {patient.status}
                    {patient.attended_at ? ` · seen ${shortDate(patient.attended_at)}` : ""}
                  </span>
                  <span className="small muted">Clinician: {patient.clinician}</span>
                  {patient.findings ? (
                    <div className="col" style={{ gap: 2 }}>
                      <span className="section-label">Report</span>
                      <span className="small">{patient.findings}</span>
                    </div>
                  ) : null}
                  {patient.instructions ? <span className="small muted">{patient.instructions}</span> : null}
                  {patient.follow_up_at ? (
                    <span className="small muted">Follow-up {shortDate(patient.follow_up_at)}</span>
                  ) : null}
                  {patient.type === "delivery" && patient.status === "completed" ? (
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void registerBirth(patient.id).then(say)}
                    >
                      {busy === "family" ? "Sending…" : "Complete birth registration"}
                    </button>
                  ) : null}
                </div>
              ))}
            </Card>
          )}
        </>
      ) : null}

      <span className="section-label">Medical bills</span>
      {bills.length === 0 ? (
        <Empty>No medical bills.</Empty>
      ) : (
        <Card>
          {bills.map((bill) => (
            <div key={bill.id} className="col" style={{ gap: 2, marginBottom: 4 }}>
              <div className="row between small">
                <span>
                  {bill.title} · {naira(bill.amount)}
                </span>
                <span className={`pill ${bill.status === "paid" ? "good" : ""}`}>{bill.status.replace(/_/g, " ")}</span>
              </div>
              {bill.status === "unpaid" ? (
                <button
                  className="btn btn-sm btn-accent"
                  disabled={busy !== null}
                  onClick={() => void payHospitalBill(bill.id).then(say)}
                >
                  {busy === "hospital" ? "Paying…" : `Pay ${naira(bill.amount)} · ${bill.hoursLeft}h left`}
                </button>
              ) : (
                <span className="small muted">{bill.note ?? ""}</span>
              )}
            </div>
          ))}
        </Card>
      )}

      {upcoming.length > 0 ? (
        <>
          <span className="section-label">Next hospital visits for Kemi</span>
          <Card>
            {upcoming.map((visit) => (
              <div key={visit.id} className="row between small">
                <span>{visit.type}</span>
                <span className="muted">
                  {shortDate(visit.scheduled_at)} {clock(visit.scheduled_at)}
                </span>
              </div>
            ))}
          </Card>
        </>
      ) : null}

      <span className="section-label">Hospitals in World</span>
      <Card>
        <Link className="btn btn-sm btn-block" to="/world/meridian-general-hospital">
          Meridian General Hospital
        </Link>
        <Link className="btn btn-sm btn-block" to="/world/palm-grove-private-clinic">
          Palm Grove Private Clinic
        </Link>
        <Link className="btn btn-sm btn-block" to="/world/railway-maternity-clinic">
          Railway Maternity &amp; Child Clinic
        </Link>
        <span className="small muted">Open a hospital page in World to travel there and meet the staff.</span>
      </Card>
    </div>
  );
}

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
