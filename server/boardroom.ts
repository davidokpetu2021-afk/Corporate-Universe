// BOARDROOM for CUNIVERSE: real board and executive meetings.
//
// Access control is enforced on the server. A meeting has participants, an
// agenda, proposals with real naira values, votes, a decision and saved
// minutes. An approved resolution changes the company: a budget, a hire, a
// project, the payroll or the ledger.
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { gameHooks, RuleError } from "./hooks.ts";
import { employedCompany } from "./business.ts";

type Row = Record<string, unknown>;

function one(sql: string, ...params: unknown[]): Row | undefined {
  return db.prepare(sql).get(...(params as never[])) as Row | undefined;
}
function many(sql: string, ...params: unknown[]): Row[] {
  return db.prepare(sql).all(...(params as never[])) as Row[];
}
function run(sql: string, ...params: unknown[]) {
  return db.prepare(sql).run(...(params as never[]));
}

const MEETING_TYPES = [
  "board",
  "executive",
  "departmental",
  "budget",
  "investment",
  "emergency",
  "strategy",
  "performance",
] as const;

const TYPE_LABEL: Record<string, string> = {
  board: "Board meeting",
  executive: "Executive meeting",
  departmental: "Departmental meeting",
  budget: "Budget review",
  investment: "Investment meeting",
  emergency: "Emergency meeting",
  strategy: "Strategy meeting",
  performance: "Performance review",
};

const DIRECTOR_POOL = [
  { name: "Funmi Adeleke", role: "Board chair" },
  { name: "Segun Ojo", role: "Finance director" },
  { name: "Ada Nweze", role: "Non-executive director" },
  { name: "Ibrahim Musa", role: "Operations director" },
  { name: "Chidinma Eze", role: "Non-executive director" },
];

function nowFor(playerId: string) {
  return gameHooks().getNow(playerId);
}

function ownedCompany(playerId: string) {
  // The company the player actually owns, through shares or the business file.
  return (
    one(
      `SELECT c.* FROM companies c JOIN shareholdings s ON s.company_id = c.id
       WHERE s.shareholder_id = ? AND c.player_owned = 1 AND c.status != 'sold'
       ORDER BY c.rowid LIMIT 1`,
      playerId,
    ) ??
    one(
      `SELECT c.* FROM companies c JOIN business_registrations r ON r.company_id = c.id
       WHERE r.player_id = ? AND c.status != 'sold' ORDER BY c.rowid LIMIT 1`,
      playerId,
    )
  );
}

function companyContext(playerId: string) {
  const owned = ownedCompany(playerId);
  if (owned) return { company: owned, isOwner: true };
  const employed = employedCompany(playerId);
  if (employed) return { company: employed, isOwner: false };
  return null;
}

function addActionItem(
  meetingId: string,
  playerId: string,
  agendaId: string,
  title: string,
  owner: string,
  dueAt: string,
  at: string,
) {
  run(
    `INSERT INTO board_action_items (id, meeting_id, player_id, agenda_id, title, owner, due_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
    randomUUID(),
    meetingId,
    playerId,
    agendaId,
    title,
    owner,
    dueAt,
    at,
  );
}

function actionItemRows(meetingId: string) {
  return many("SELECT * FROM board_action_items WHERE meeting_id = ? ORDER BY created_at, title", meetingId);
}

function documentRows(meetingId: string) {
  return many("SELECT * FROM board_documents WHERE meeting_id = ? ORDER BY created_at, name", meetingId);
}

function addMinutes(meetingId: string, body: string, at: string) {
  run(
    "INSERT INTO board_minutes (id, meeting_id, body, created_at) VALUES (?, ?, ?, ?)",
    randomUUID(),
    meetingId,
    body,
    at,
  );
}

function participantRows(meetingId: string) {
  return many("SELECT * FROM board_participants WHERE meeting_id = ? ORDER BY required DESC, name", meetingId);
}

function agendaRows(meetingId: string): (Row & { discussion: string[]; votes: Row[] })[] {
  return many("SELECT * FROM board_agenda_items WHERE meeting_id = ? ORDER BY position, created_at", meetingId).map((item) => ({
    ...item,
    discussion: (() => {
      try {
        const parsed = JSON.parse(String(item.discussion ?? "[]"));
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })(),
    votes: many("SELECT * FROM board_votes WHERE agenda_id = ? ORDER BY created_at", item.id),
  }));
}

function meetingRows(companyId: string, playerId: string, isOwner: boolean) {
  const meetings = many("SELECT * FROM board_meetings WHERE company_id = ? ORDER BY start_time DESC LIMIT 20", companyId);
  const result = [];
  let restricted = 0;
  for (const meeting of meetings) {
    const participants = participantRows(String(meeting.id));
    const me = participants.find((p) => p.person_id === playerId);
    if (!isOwner && !me) {
      restricted += 1;
      continue;
    }
    result.push({
      ...meeting,
      type_label: TYPE_LABEL[String(meeting.meeting_type)] ?? String(meeting.meeting_type),
      participants,
      agenda: agendaRows(String(meeting.id)),
      minutes: many("SELECT * FROM board_minutes WHERE meeting_id = ? ORDER BY created_at", meeting.id),
      action_items: actionItemRows(String(meeting.id)),
      documents: documentRows(String(meeting.id)),
      my_response: me?.response ?? (isOwner ? "owner" : "none"),
      can_join:
        String(meeting.status) !== "held" &&
        (String(meeting.status) === "in_progress" ||
          (Date.parse(String(meeting.start_time)) <= Date.parse(nowFor(playerId)) &&
            Date.parse(String(meeting.start_time)) + Number(meeting.duration_minutes) * 60_000 + 12 * 3_600_000 >
              Date.parse(nowFor(playerId)))),
    });
  }
  return { meetings: result, restricted };
}

function standingDirectors(companyId: string): { person_id: string; name: string; role: string }[] {
  return many(
    `SELECT DISTINCT p.person_id, p.name, p.role FROM board_participants p
     JOIN board_meetings m ON m.id = p.meeting_id WHERE m.company_id = ? AND p.person_kind = 'npc'`,
    companyId,
  ).map((row) => ({ person_id: String(row.person_id), name: String(row.name), role: String(row.role) }));
}

function ensureOwnerDirectors(companyId: string) {
  const existing = standingDirectors(companyId);
  if (existing.length >= 3) return existing.slice(0, 5);
  const created: { person_id: string; name: string; role: string }[] = [...existing];
  for (const director of DIRECTOR_POOL) {
    if (created.length >= 3) break;
    if (created.some((c) => c.name === director.name)) continue;
    created.push({ person_id: `director-${companyId}-${created.length}`, name: director.name, role: director.role });
  }
  return created;
}

function createMeeting(
  playerId: string,
  company: Row,
  input: {
    title: string;
    meetingType: string;
    startTime: string;
    durationMinutes: number;
    organizerId: string;
    organizerName: string;
    agenda: { title: string; detail?: string; proposalType?: string; amount?: number; percent?: number; target?: string }[];
    participants: { person_id: string; name: string; role: string; required: boolean; kind?: string }[];
    accessRoles?: string[];
  },
) {
  const now = nowFor(playerId);
  const id = randomUUID();
  run(
    `INSERT INTO board_meetings
      (id, player_id, company_id, title, meeting_type, organizer_id, organizer_name, start_time, duration_minutes, status, access_roles, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)`,
    id,
    playerId,
    company.id,
    input.title,
    input.meetingType,
    input.organizerId,
    input.organizerName,
    input.startTime,
    input.durationMinutes,
    JSON.stringify(input.accessRoles ?? []),
    now,
  );
  for (const person of input.participants) {
    run(
      `INSERT INTO board_participants (id, meeting_id, person_id, person_kind, name, role, required, response)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'invited')`,
      randomUUID(),
      id,
      person.person_id,
      person.kind ?? "npc",
      person.name,
      person.role,
      person.required ? 1 : 0,
    );
  }
  input.agenda.forEach((item, index) => {
    run(
      `INSERT INTO board_agenda_items
        (id, meeting_id, position, title, detail, proposal_type, amount, percent, target, proposed_by, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
      randomUUID(),
      id,
      index,
      item.title,
      item.detail ?? "",
      item.proposalType ?? "other",
      item.amount ?? 0,
      item.percent ?? 0,
      item.target ?? "",
      input.organizerName,
      now,
    );
  });
  addMinutes(id, `Meeting called by ${input.organizerName}. ${input.agenda.length} agenda item${input.agenda.length === 1 ? "" : "s"} filed.`, now);
  return id;
}

/** Create the meetings a player should see, once each. */
export function ensureBoardMeetings(playerId: string): void {
  const context = companyContext(playerId);
  if (!context) return;
  const { company, isOwner } = context;
  const now = nowFor(playerId);
  if (isOwner) {
    if (String(company.status) === "formation") return;
    const existing = one("SELECT id FROM board_meetings WHERE company_id = ? LIMIT 1", company.id);
    if (existing) return;
    const directors = ensureOwnerDirectors(String(company.id));
    const playerName = gameHooks().playerName(playerId);
    createMeeting(playerId, company, {
      title: `Inaugural board meeting - ${String(company.name)}`,
      meetingType: "board",
      startTime: new Date(Date.parse(now) + 24 * 3_600_000).toISOString(),
      durationMinutes: 60,
      organizerId: playerId,
      organizerName: playerName,
      agenda: [
        { title: "Approve the first operating budget", proposalType: "budget", amount: 1_500_000, target: "Operations" },
        { title: "Authorise a first hire", proposalType: "hiring", amount: 180_000, target: "headcount" },
        { title: "Review an expansion plan", proposalType: "expansion", amount: 2_000_000, target: "branch" },
      ],
      participants: [
        { person_id: playerId, name: playerName, role: isOwner ? "Founder and chair" : "Attendee", required: true, kind: "player" },
        ...directors.map((d) => ({ person_id: d.person_id, name: d.name, role: d.role, required: true })),
      ],
      accessRoles: ["owner", "director"],
    });
    return;
  }
  // An employee is invited by their manager when a meeting is due.
  const employed = one(
    `SELECT e.*, c.name AS company_name FROM employments e JOIN companies c ON c.id = e.company_id
     WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('active','probation')
     ORDER BY e.start_date DESC LIMIT 1`,
    playerId,
  );
  if (!employed) return;
  const recent = one(
    `SELECT m.id FROM board_meetings m JOIN board_participants p ON p.meeting_id = m.id
     WHERE p.person_id = ? AND m.company_id = ? AND m.created_at > ? LIMIT 1`,
    playerId,
    employed.company_id,
    new Date(Date.parse(now) - 40 * 86_400_000).toISOString(),
  );
  if (recent) return;
  const boss = one(
    `SELECT * FROM npcs WHERE company_id = ? AND id != ? ORDER BY rowid LIMIT 1`,
    employed.company_id,
    playerId,
  );
  if (!boss) return;
  const playerName = gameHooks().playerName(playerId);
  const employee = employed;
  createMeeting(playerId, { ...company, id: employed.company_id, name: employed.company_name }, {
    title: `Departmental review - ${String(employed.department)}`,
    meetingType: "departmental",
    startTime: new Date(Date.parse(now) + 24 * 3_600_000).toISOString(),
    durationMinutes: 45,
    organizerId: String(boss.id),
    organizerName: String(boss.name),
    agenda: [
      { title: `Review the ${String(employed.department)} workload`, proposalType: "other", detail: "Open review of current work and staffing." },
      { title: "Approve a small equipment budget", proposalType: "budget", amount: 250_000, target: String(employed.department) },
    ],
    participants: [
      { person_id: playerId, name: playerName, role: String(employed.role), required: true, kind: "player" },
      { person_id: String(boss.id), name: String(boss.name), role: "Organiser", required: true },
    ],
    accessRoles: [String(employed.department)],
  });
  gameHooks().notify(
    playerId,
    "mail",
    `Meeting invitation - ${String(employed.company_name)}`,
    `${String(boss.name)} invited you to ${String(employed.department)}. The meeting is in BOARDROOM tomorrow.`,
    null,
    {
      sender: String(boss.name),
      action: "/phone/boardportal",
      attachment: { label: "Meeting invitation", kind: "invitation", ref: `invite-${playerId}` },
      priority: "high",
    },
  );
}

function isParticipant(meetingId: string, playerId: string) {
  return one("SELECT * FROM board_participants WHERE meeting_id = ? AND person_id = ?", meetingId, playerId);
}

/** Join a meeting. Access and time are both checked. */
export function joinBoardMeeting(playerId: string, meetingId: unknown) {
  const id = typeof meetingId === "string" ? meetingId : "";
  const meeting = one("SELECT * FROM board_meetings WHERE id = ?", id);
  if (!meeting) throw new RuleError("Meeting not found.", 404);
  const context = companyContext(playerId);
  if (!context || String(context.company.id) !== String(meeting.company_id)) {
    throw new RuleError("You do not work for this organisation.");
  }
  if (!context.isOwner && !isParticipant(id, playerId)) {
    throw new RuleError("You are not on the guest list for this meeting.");
  }
  const now = nowFor(playerId);
  if (String(meeting.status) === "held") throw new RuleError("This meeting has ended.");
  // An emergency meeting may already be open before its scheduled time.
  const startedEarly = String(meeting.status) === "in_progress" && Date.parse(String(meeting.start_time)) > Date.parse(now);
  if (!startedEarly && Date.parse(String(meeting.start_time)) > Date.parse(now)) {
    throw new RuleError(`The meeting starts at ${String(meeting.start_time).slice(0, 10)} ${String(meeting.start_time).slice(11, 16)}. You cannot enter early.`);
  }
  const ends = Date.parse(String(meeting.start_time)) + Number(meeting.duration_minutes) * 60_000 + 12 * 3_600_000;
  if (!startedEarly && Date.parse(now) > ends) {
    run("UPDATE board_meetings SET status = 'held' WHERE id = ?", id);
    throw new RuleError("The meeting has already ended. Read the minutes instead.");
  }
  if (String(meeting.status) === "scheduled") {
    run("UPDATE board_meetings SET status = 'in_progress', joined_at = ? WHERE id = ?", now, id);
    addMinutes(id, `${gameHooks().playerName(playerId)} joined the meeting.`, now);
  }
  if (context.isOwner) {
    const exists = isParticipant(id, playerId);
    if (!exists) {
      run(
        `INSERT INTO board_participants (id, meeting_id, person_id, person_kind, name, role, required, response)
         VALUES (?, ?, ?, 'player', ?, 'Founder and chair', 1, 'attended')`,
        randomUUID(),
        id,
        playerId,
        gameHooks().playerName(playerId),
      );
    }
  }
  run("UPDATE board_participants SET response = 'attended' WHERE meeting_id = ? AND person_id = ?", id, playerId);
  return { message: "You joined the meeting." };
}

function financials(company: Row) {
  const cash = Number(company.cash ?? 0);
  const debt = Number(company.debt ?? 0);
  const payrollRow = one(
    "SELECT COALESCE(SUM(headcount * salary), 0) AS total FROM company_departments WHERE company_id = ?",
    company.id,
  );
  const payroll = Number(payrollRow?.total ?? 0);
  const statement = one(
    "SELECT * FROM business_statements WHERE company_id = ? ORDER BY period_to DESC LIMIT 1",
    company.id,
  );
  const revenue = Number(company.monthly_revenue ?? statement?.revenue ?? 0);
  const expenses = Number(company.monthly_expenses ?? statement?.other_expenses ?? 0);
  const profit = revenue - expenses - payroll;
  return { cash, debt, payroll, revenue, expenses, profit };
}

interface ProposalInput {
  proposalType: string;
  title: string;
  amount: number;
  percent: number;
  target: string;
  detail: string;
}

/**
 * The governance engine. It reads the real cash, debt, revenue and payroll.
 * It never invents a figure. A proposal can pass, fail, be deferred or come
 * back for a smaller amount.
 */
export function decideProposal(company: Row, item: ProposalInput, votes: { vote: string }[]) {
  const fin = financials(company);
  const amount = Number(item.amount ?? 0);
  const percent = Number(item.percent ?? 0);
  const yes = votes.filter((v) => v.vote === "Yes").length;
  const no = votes.filter((v) => v.vote === "No").length;
  const voteScore = (yes - no) * 4;
  const cashShare = fin.cash > 0 ? amount / fin.cash : 99;
  const notes: string[] = [];
  let decision: "approved" | "rejected" | "revision" | "deferred" = "revision";
  let recommended = amount;
  let note = "";

  if (item.proposalType === "investment") {
    decision = amount > 0 ? "approved" : "rejected";
    note =
      decision === "approved"
        ? `The board accepts ₦${amount.toLocaleString("en-NG")} of new capital. Company cash is ₦${fin.cash.toLocaleString("en-NG")} and debt is ₦${fin.debt.toLocaleString("en-NG")}.`
        : "An investment of zero cannot be approved.";
    return { decision, note, recommended, discussion: [`Finance director: the company holds ₦${fin.cash.toLocaleString("en-NG")} in cash.`] };
  }

  if (item.proposalType === "salary") {
    if (percent <= 0 || percent > 100) return { decision: "rejected" as const, note: "The salary change is outside the allowed range.", recommended: 0, discussion: [] };
    if (fin.profit < 0 && percent > 5) {
      decision = "deferred";
      note = `The company is losing money (monthly profit ₦${fin.profit.toLocaleString("en-NG")}). A pay rise of ${percent}% cannot be approved now. The board will review it later.`;
    } else if (percent > 20) {
      decision = "revision";
      recommended = 12;
      note = `A ${percent}% rise is too high against a monthly profit of ₦${fin.profit.toLocaleString("en-NG")}. The board recommends 12%.`;
    } else {
      decision = percent <= 10 || fin.profit > fin.payroll ? "approved" : "revision";
      recommended = decision === "approved" ? percent : Math.min(10, Math.floor(percent / 2));
      note =
        decision === "approved"
          ? `A ${percent}% pay adjustment fits the payroll and the profit.`
          : `The board recommends ${recommended}% instead of ${percent}%.`;
    }
    return { decision, note, recommended, discussion: [`Finance director: monthly payroll is ₦${fin.payroll.toLocaleString("en-NG")} against revenue of ₦${fin.revenue.toLocaleString("en-NG")}.`] };
  }

  if (item.proposalType === "budget") {
    if (amount <= 0) return { decision: "rejected" as const, note: "A budget of zero has no effect.", recommended: 0, discussion: [] };
    if (amount > fin.cash) {
      decision = "rejected";
      note = `The request is ₦${amount.toLocaleString("en-NG")} but the company holds ₦${fin.cash.toLocaleString("en-NG")}. The board cannot approve money that is not there.`;
    } else if (cashShare > 0.6) {
      decision = "revision";
      recommended = Math.max(0, Math.round(fin.cash * 0.35));
      note = `The request uses ${Math.round(cashShare * 100)}% of company cash. The board recommends ₦${recommended.toLocaleString("en-NG")}.`;
    } else if (fin.profit < 0 && amount > Math.abs(fin.profit)) {
      decision = "deferred";
      note = `The company has a monthly shortfall of ₦${Math.abs(fin.profit).toLocaleString("en-NG")}. The board defers this budget.`;
    } else {
      decision = "approved";
      note = `₦${amount.toLocaleString("en-NG")} is within cash and leaves working capital.`;
    }
    return { decision, note, recommended, discussion: [`Finance director: cash ₦${fin.cash.toLocaleString("en-NG")}, debt ₦${fin.debt.toLocaleString("en-NG")}, monthly revenue ₦${fin.revenue.toLocaleString("en-NG")}.`] };
  }

  if (item.proposalType === "hiring") {
    const monthly = amount > 0 ? amount : 150_000;
    if (fin.revenue > 0 && monthly * 12 > fin.revenue * 0.5) {
      decision = "revision";
      recommended = Math.max(80_000, Math.round(fin.revenue * 0.5 / 12));
      note = `The yearly cost of ₦${(monthly * 12).toLocaleString("en-NG")} is more than half of revenue. The board recommends a role at ₦${recommended.toLocaleString("en-NG")} a month.`;
    } else if (fin.cash < monthly * 2) {
      decision = "deferred";
      note = `Cash of ₦${fin.cash.toLocaleString("en-NG")} cannot cover two months of the new salary. Recruitment is deferred.`;
    } else {
      decision = "approved";
      note = `The hire fits the payroll. One recruitment is authorised.`;
      recommended = monthly;
    }
    return { decision, note, recommended, discussion: [`Chair: the board reviews every new salary against the payroll and revenue.`] };
  }

  if (item.proposalType === "expansion") {
    if (amount <= 0) return { decision: "rejected" as const, note: "An expansion needs a cost.", recommended: 0, discussion: [] };
    if (amount > fin.cash * 0.75) {
      decision = "revision";
      recommended = Math.round(fin.cash * 0.5);
      note = `The plan needs ₦${amount.toLocaleString("en-NG")} against cash of ₦${fin.cash.toLocaleString("en-NG")}. The board recommends ₦${recommended.toLocaleString("en-NG")}.`;
    } else if (fin.profit < 0) {
      decision = "deferred";
      note = `The business is not profitable yet (monthly ₦${fin.profit.toLocaleString("en-NG")}). Expansion is deferred until the accounts turn positive.`;
    } else {
      decision = "approved";
      note = `₦${amount.toLocaleString("en-NG")} is available and the business is profitable. The project is approved.`;
    }
    return { decision, note, recommended, discussion: [`Operations director: expansion creates a real project and a real cost.`] };
  }

  // Other proposals pass on a simple governance score.
  const score = 50 + voteScore + (fin.cash > 0 ? 10 : -20) + (fin.profit > 0 ? 10 : -10);
  decision = score >= 55 ? "approved" : score >= 40 ? "deferred" : "rejected";
  note = `Governance score ${Math.max(0, Math.min(100, score))}. Cash ₦${fin.cash.toLocaleString("en-NG")}, monthly profit ₦${fin.profit.toLocaleString("en-NG")}.`;
  notes.push(`Chair: ${yes} for, ${no} against.`);
  return { decision, note, recommended, discussion: notes };
}

function npcVotes(company: Row, item: ProposalInput, participants: Row[], playerVote: string | null) {
  const fin = financials(company);
  const votes: { voter_id: string; voter_name: string; vote: string }[] = [];
  for (const person of participants) {
    if (person.person_kind === "player") continue;
    const role = String(person.role ?? "");
    let yes = 55;
    if (/finance/i.test(role)) yes = fin.cash > item.amount && fin.debt < Math.max(1, fin.cash) ? 65 : 25;
    else if (/chair/i.test(role)) yes = fin.profit >= 0 ? 62 : 40;
    else if (/operations/i.test(role)) yes = item.proposalType === "expansion" ? 60 : 50;
    const roll = Math.random() * 100;
    votes.push({
      voter_id: String(person.person_id),
      voter_name: String(person.name),
      vote: roll < yes ? "Yes" : roll < yes + 20 ? "Abstain" : "No",
    });
  }
  if (playerVote) votes.push({ voter_id: "player", voter_name: "You", vote: playerVote });
  return votes;
}

function applyDecision(
  playerId: string,
  company: Row,
  item: Row,
  decision: string,
  note: string,
  recommended: number,
  at: string,
) {
  const account = gameHooks().companyAccount(playerId);
  const proposalType = String(item.proposal_type);
  const target = String(item.target ?? "");
  if (decision !== "approved") {
    addMinutes(String(item.meeting_id), `Resolution "${String(item.title)}": ${decision}. ${note}`, at);
    gameHooks().notify(
      playerId,
      "mail",
      `Board decision - ${String(item.title)}`,
      `${decision === "rejected" ? "Rejected" : decision === "deferred" ? "Deferred" : "Revision requested"}. ${note}`,
      null,
      {
        sender: "Boardroom",
        action: "/phone/boardportal",
        attachment: { label: "Board resolution", kind: "resolution", ref: String(item.id) },
        priority: "high",
      },
    );
    return;
  }
  if (proposalType === "budget") {
    const dept = one(
      "SELECT * FROM company_departments WHERE company_id = ? AND (name = ? OR ? = '') ORDER BY name LIMIT 1",
      company.id,
      target,
      target,
    );
    if (dept) {
      run("UPDATE company_departments SET budget_limit = budget_limit + ? WHERE id = ?", recommended, dept.id);
      addMinutes(String(item.meeting_id), `Budget approved for ${String(dept.name)}: spending limit rises by ₦${recommended.toLocaleString("en-NG")}.`, at);
      addActionItem(
        String(item.meeting_id),
        playerId,
        String(item.id),
        `Release ₦${recommended.toLocaleString("en-NG")} budget to ${String(dept.name)}`,
        String(dept.manager_name ?? "Department manager"),
        new Date(Date.parse(at) + 7 * 86_400_000).toISOString(),
        at,
      );
    }
  } else if (proposalType === "hiring") {
    run("UPDATE companies SET hiring_approved = hiring_approved + 1 WHERE id = ?", company.id);
    addMinutes(String(item.meeting_id), `Recruitment authorised: one hire at up to ₦${recommended.toLocaleString("en-NG")} a month.`, at);
    addActionItem(
      String(item.meeting_id),
      playerId,
      String(item.id),
      `Start recruitment for the approved role at ₦${recommended.toLocaleString("en-NG")} a month`,
      "Human resources",
      new Date(Date.parse(at) + 14 * 86_400_000).toISOString(),
      at,
    );
  } else if (proposalType === "expansion") {
    const projectId = randomUUID();
    run(
      `INSERT INTO company_projects (id, company_id, name, department, cost, payout, status, started_at, ends_at, result)
       VALUES (?, ?, ?, 'Operations', ?, ?, 'active', ?, ?, NULL)`,
      projectId,
      company.id,
      `${String(item.title)} (board approved)`,
      recommended,
      Math.round(recommended * 1.7),
      at,
      new Date(Date.parse(at) + 21 * 86_400_000).toISOString(),
    );
    if (account) gameHooks().post(playerId, account, -recommended, "business_expansion", `Board-approved expansion - ${String(item.title)}`, at);
    run("UPDATE companies SET cash = ? WHERE id = ?", account ? gameHooks().balance(playerId, account) : Number(company.cash), company.id);
    addMinutes(String(item.meeting_id), `Expansion approved: a project starts with ₦${recommended.toLocaleString("en-NG")}.`, at);
    addActionItem(
      String(item.meeting_id),
      playerId,
      String(item.id),
      `Execute the approved expansion project`,
      "Operations",
      new Date(Date.parse(at) + 21 * 86_400_000).toISOString(),
      at,
    );
  } else if (proposalType === "investment") {
    if (account) gameHooks().post(playerId, account, recommended, "business_investment", `Board-approved investment - ${String(item.title)}`, at);
    run("UPDATE companies SET cash = ?, valuation = valuation + ? WHERE id = ?", account ? gameHooks().balance(playerId, account) : Number(company.cash), Math.round(recommended * 0.25), company.id);
    addMinutes(String(item.meeting_id), `Investment approved: ₦${recommended.toLocaleString("en-NG")} enters the company account.`, at);
    addActionItem(
      String(item.meeting_id),
      playerId,
      String(item.id),
      `Record ₦${recommended.toLocaleString("en-NG")} investment in the company ledger`,
      "Finance",
      new Date(Date.parse(at) + 3 * 86_400_000).toISOString(),
      at,
    );
  } else if (proposalType === "salary") {
    const dept = one(
      "SELECT * FROM company_departments WHERE company_id = ? AND (name = ? OR ? = '') ORDER BY name LIMIT 1",
      company.id,
      target,
      target,
    );
    if (dept) {
      const newSalary = Math.round(Number(dept.salary) * (1 + recommended / 100));
      run("UPDATE company_departments SET salary = ? WHERE id = ?", newSalary, dept.id);
      addMinutes(String(item.meeting_id), `Salary change approved for ${String(dept.name)}: ${recommended}% to ₦${newSalary.toLocaleString("en-NG")} a month.`, at);
      addActionItem(
        String(item.meeting_id),
        playerId,
        String(item.id),
        `Update ${String(dept.name)} payroll to ₦${newSalary.toLocaleString("en-NG")} a month`,
        "Payroll",
        new Date(Date.parse(at) + 7 * 86_400_000).toISOString(),
        at,
      );
    } else {
      addMinutes(String(item.meeting_id), `Salary change of ${recommended}% approved.`, at);
      addActionItem(
        String(item.meeting_id),
        playerId,
        String(item.id),
        `Apply the approved ${recommended}% salary change`,
        "Payroll",
        new Date(Date.parse(at) + 7 * 86_400_000).toISOString(),
        at,
      );
    }
  } else {
    addMinutes(String(item.meeting_id), `Resolution approved. ${note}`, at);
  }
  gameHooks().recordEvent(playerId, "board.resolution", { companyId: company.id, itemId: item.id, proposalType, decision, recommended }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    `Resolution approved - ${String(item.title)}`,
    note,
    null,
    {
      sender: "Boardroom",
      action: "/phone/boardportal",
      attachment: { label: "Board resolution", kind: "resolution", ref: String(item.id) },
      priority: "high",
    },
  );
}

function settleItem(playerId: string, company: Row, item: Row, participants: Row[], playerVote: string | null, at: string) {
  if (item.status !== "open") return null;
  const proposal: ProposalInput = {
    proposalType: String(item.proposal_type),
    title: String(item.title),
    amount: Number(item.amount ?? 0),
    percent: Number(item.percent ?? 0),
    target: String(item.target ?? ""),
    detail: String(item.detail ?? ""),
  };
  const votes = npcVotes(company, proposal, participants, playerVote);
  // Save the NPC votes.
  for (const vote of votes) {
    if (vote.voter_id === "player") continue;
    try {
      run(
        `INSERT OR IGNORE INTO board_votes (id, meeting_id, agenda_id, voter_id, voter_name, vote, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        randomUUID(),
        item.meeting_id,
        item.id,
        vote.voter_id,
        vote.voter_name,
        vote.vote,
        at,
      );
    } catch {
      // A repeated vote is ignored.
    }
  }
  const result = decideProposal(company, proposal, votes);
  const discussion = [...result.discussion];
  discussion.push(`Vote: ${votes.filter((v) => v.vote === "Yes").length} for, ${votes.filter((v) => v.vote === "No").length} against, ${votes.filter((v) => v.vote === "Abstain").length} abstaining.`);
  run(
    `UPDATE board_agenda_items SET status = 'decided', decision = ?, decision_note = ?, discussion = ?, decided_at = ? WHERE id = ?`,
    result.decision,
    result.note,
    JSON.stringify(discussion),
    at,
    item.id,
  );
  addMinutes(String(item.meeting_id), `"${String(item.title)}": ${result.decision}. ${result.note}`, at);
  applyDecision(playerId, company, { ...item, status: "decided" }, result.decision, result.note, result.recommended, at);
  return result;
}

function requireMeetingAccess(playerId: string, meetingId: string) {
  const meeting = one("SELECT * FROM board_meetings WHERE id = ?", meetingId);
  if (!meeting) throw new RuleError("Meeting not found.", 404);
  const context = companyContext(playerId);
  if (!context || String(context.company.id) !== String(meeting.company_id)) {
    throw new RuleError("You do not work for this organisation.");
  }
  if (!context.isOwner && !isParticipant(meetingId, playerId)) {
    throw new RuleError("You are not on the guest list for this meeting.");
  }
  return meeting;
}

/** Circulate a paper for the meeting. Owners and invited members may file one. */
export function attachBoardDocument(
  playerId: string,
  meetingId: unknown,
  input: { name?: unknown; kind?: unknown; summary?: unknown; body?: unknown; agendaId?: unknown } = {},
) {
  const id = typeof meetingId === "string" ? meetingId : "";
  const meeting = requireMeetingAccess(playerId, id);
  if (String(meeting.status) === "held") throw new RuleError("This meeting is closed. Its papers are archived.");
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 100) : "";
  if (name.length < 3) throw new RuleError("Give the document a name.");
  const kind = typeof input.kind === "string" && input.kind.trim() ? input.kind.trim().slice(0, 30) : "report";
  const summary = typeof input.summary === "string" ? input.summary.trim().slice(0, 300) : "";
  const bodyText = typeof input.body === "string" ? input.body.trim().slice(0, 2000) : "";
  const agendaId = typeof input.agendaId === "string" && input.agendaId ? input.agendaId : null;
  const now = nowFor(playerId);
  const playerName = gameHooks().playerName(playerId);
  const documentId = randomUUID();
  run(
    `INSERT INTO board_documents
      (id, meeting_id, player_id, agenda_id, name, kind, summary, body, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'circulated', ?)`,
    documentId,
    id,
    playerId,
    agendaId,
    name,
    kind,
    summary,
    bodyText,
    now,
  );
  addMinutes(id, `${playerName} circulated "${name}" for review.`, now);
  gameHooks().recordEvent(playerId, "board.document", { meetingId: id, documentId, name, kind }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    `Document circulated - ${name}`,
    `"${name}" is on the BOARDROOM table for review.${summary ? ` ${summary}` : ""}`,
    null,
    {
      sender: playerName,
      action: "/phone/boardportal",
      attachment: { label: name, kind: "document", ref: documentId },
    },
  );
  return { message: `"${name}" was added for review.`, documentId };
}

/** Record that a meeting document was reviewed or flagged. */
export function reviewBoardDocument(
  playerId: string,
  documentId: unknown,
  input: { status?: unknown; note?: unknown } = {},
) {
  const id = typeof documentId === "string" ? documentId : "";
  const document = one("SELECT * FROM board_documents WHERE id = ?", id);
  if (!document) throw new RuleError("Document not found.", 404);
  const meeting = requireMeetingAccess(playerId, String(document.meeting_id));
  if (String(meeting.status) === "held") throw new RuleError("This meeting is closed. Its papers are archived.");
  const status = typeof input.status === "string" ? input.status : "";
  if (!["reviewed", "flagged"].includes(status)) throw new RuleError("Choose reviewed or flagged.");
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 300) : "";
  if (status === "flagged" && note.length < 3) throw new RuleError("Say why the document is flagged.");
  const now = nowFor(playerId);
  const playerName = gameHooks().playerName(playerId);
  run(
    `UPDATE board_documents SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`,
    status,
    note || null,
    playerName,
    now,
    id,
  );
  addMinutes(
    String(meeting.id),
    `Document review: "${String(document.name)}" was ${status} by ${playerName}.${note ? ` ${note}` : ""}`,
    now,
  );
  gameHooks().recordEvent(playerId, "board.document_review", { meetingId: meeting.id, documentId: id, status }, "player_action");
  if (status === "flagged") {
    gameHooks().notify(
      playerId,
      "mail",
      `Document flagged - ${String(document.name)}`,
      `${playerName} flagged this paper. ${note}`,
      null,
      { sender: "Boardroom", action: "/phone/boardportal", priority: "high" },
    );
  }
  return { message: `Document marked ${status}.` };
}

/** File a proposal with real numbers. The board answers at once. */
export function submitBoardProposal(
  playerId: string,
  meetingId: unknown,
  input: { title?: unknown; proposalType?: unknown; amount?: unknown; percent?: unknown; target?: unknown; detail?: unknown },
) {
  const id = typeof meetingId === "string" ? meetingId : "";
  const meeting = one("SELECT * FROM board_meetings WHERE id = ?", id);
  if (!meeting) throw new RuleError("Meeting not found.", 404);
  const context = companyContext(playerId);
  if (!context || String(context.company.id) !== String(meeting.company_id)) throw new RuleError("You do not work for this organisation.");
  if (!context.isOwner && !isParticipant(id, playerId)) throw new RuleError("You are not on the guest list for this meeting.");
  if (String(meeting.status) !== "in_progress") throw new RuleError("Join the meeting before you file a proposal.");
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 80) : "";
  if (title.length < 3) throw new RuleError("Give the proposal a title.");
  const proposalType = typeof input.proposalType === "string" ? input.proposalType : "other";
  if (!["budget", "hiring", "expansion", "investment", "salary", "other"].includes(proposalType)) {
    throw new RuleError("Choose a valid proposal type.");
  }
  const amount = Number(input.amount ?? 0);
  const percent = Number(input.percent ?? 0);
  if (!Number.isFinite(amount) || amount < 0 || amount > 500_000_000) throw new RuleError("Enter an amount from 0 to 500,000,000.");
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new RuleError("Enter a percentage from 0 to 100.");
  const now = nowFor(playerId);
  const itemId = randomUUID();
  const position = Number(one("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM board_agenda_items WHERE meeting_id = ?", id)?.next ?? 0);
  run(
    `INSERT INTO board_agenda_items
      (id, meeting_id, position, title, detail, proposal_type, amount, percent, target, proposed_by, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
    itemId,
    id,
    position,
    title,
    typeof input.detail === "string" ? input.detail.slice(0, 400) : "",
    proposalType,
    Math.round(amount),
    percent,
    typeof input.target === "string" ? input.target.slice(0, 60) : "",
    gameHooks().playerName(playerId),
    now,
  );
  const item = one("SELECT * FROM board_agenda_items WHERE id = ?", itemId)!;
  const participants = participantRows(id);
  const result = settleItem(playerId, context.company, item, participants, "Yes", now);
  return {
    message: result
      ? `The board decided: ${result.decision}. ${result.note}`
      : "Proposal filed.",
  };
}

/** Vote on an existing agenda item. */
export function castBoardVote(playerId: string, agendaId: unknown, voteRaw: unknown) {
  const id = typeof agendaId === "string" ? agendaId : "";
  const vote = typeof voteRaw === "string" ? voteRaw : "";
  if (!["Yes", "No", "Abstain"].includes(vote)) throw new RuleError("Choose Yes, No or Abstain.");
  const item = one("SELECT * FROM board_agenda_items WHERE id = ?", id);
  if (!item) throw new RuleError("Agenda item not found.", 404);
  if (item.status !== "open") throw new RuleError("This item is already decided.");
  const meeting = one("SELECT * FROM board_meetings WHERE id = ?", item.meeting_id);
  if (!meeting) throw new RuleError("Meeting not found.", 404);
  const context = companyContext(playerId);
  if (!context || String(context.company.id) !== String(meeting.company_id)) throw new RuleError("You do not work for this organisation.");
  if (!context.isOwner && !isParticipant(String(meeting.id), playerId)) throw new RuleError("You are not on the guest list for this meeting.");
  if (String(meeting.status) !== "in_progress") throw new RuleError("Join the meeting before you vote.");
  const now = nowFor(playerId);
  run(
    `INSERT OR REPLACE INTO board_votes (id, meeting_id, agenda_id, voter_id, voter_name, vote, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    randomUUID(),
    meeting.id,
    item.id,
    playerId,
    gameHooks().playerName(playerId),
    vote,
    now,
  );
  const participants = participantRows(String(meeting.id));
  const result = settleItem(playerId, context.company, item, participants, vote, now);
  return { message: result ? `Vote recorded. The board decided: ${result.decision}.` : "Vote recorded." };
}

/** Owner schedules a meeting and invites directors. */
export function scheduleBoardMeeting(
  playerId: string,
  input: { title?: unknown; meetingType?: unknown; inHours?: unknown; durationMinutes?: unknown; agenda?: unknown; directorIds?: unknown },
) {
  const context = companyContext(playerId);
  if (!context) throw new RuleError("You need a company or a job to use BOARDROOM.");
  if (!context.isOwner) throw new RuleError("Only the owner or a board member can schedule a board meeting.", 403);
  const company = context.company;
  const title = typeof input.title === "string" ? input.title.trim().slice(0, 100) : "";
  if (title.length < 3) throw new RuleError("Give the meeting a title.");
  const meetingType = typeof input.meetingType === "string" ? input.meetingType : "board";
  if (!MEETING_TYPES.includes(meetingType as (typeof MEETING_TYPES)[number])) throw new RuleError("Choose a meeting type.");
  const inHours = Math.max(1, Math.min(24 * 14, Math.round(Number(input.inHours ?? 24))));
  const duration = Math.max(15, Math.min(240, Math.round(Number(input.durationMinutes ?? 60))));
  const agendaInput = Array.isArray(input.agenda) ? input.agenda : [];
  const agenda = agendaInput
    .map((line) => (typeof line === "string" ? line.trim() : String((line as Row)?.title ?? "").trim()))
    .filter(Boolean)
    .slice(0, 6)
    .map((line) => ({ title: line.slice(0, 100), detail: "" }));
  if (agenda.length === 0) throw new RuleError("Add at least one agenda item.");
  const directors = ensureOwnerDirectors(String(company.id));
  const wanted = Array.isArray(input.directorIds)
    ? new Set(input.directorIds.filter((v): v is string => typeof v === "string"))
    : null;
  const invited = (wanted ? directors.filter((d) => wanted.has(d.person_id)) : directors).slice(0, 5);
  const now = nowFor(playerId);
  const playerName = gameHooks().playerName(playerId);
  const meetingId = createMeeting(playerId, company, {
    title,
    meetingType,
    startTime: new Date(Date.parse(now) + inHours * 3_600_000).toISOString(),
    durationMinutes: duration,
    organizerId: playerId,
    organizerName: playerName,
    agenda,
    participants: [
      { person_id: playerId, name: playerName, role: "Founder and chair", required: true, kind: "player" },
      ...invited.map((d) => ({ person_id: d.person_id, name: d.name, role: d.role, required: true })),
    ],
    accessRoles: ["board", "owner"],
  });
  gameHooks().recordEvent(playerId, "board.scheduled", { meetingId, companyId: company.id, meetingType }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    `Meeting scheduled - ${title}`,
    `${TYPE_LABEL[meetingType]} starts in ${inHours} game hours. ${invited.length} director${invited.length === 1 ? "" : "s"} invited.`,
    null,
    {
      sender: "Boardroom",
      action: "/phone/boardportal",
      attachment: { label: "Meeting invitation", kind: "invitation", ref: meetingId },
      priority: "high",
    },
  );
  return { message: `Meeting scheduled in ${inHours} game hours.`, meetingId };
}

/** The organiser can start an authorised emergency meeting before its time. */
export function startBoardMeetingNow(playerId: string, meetingId: unknown) {
  const id = typeof meetingId === "string" ? meetingId : "";
  const meeting = one("SELECT * FROM board_meetings WHERE id = ?", id);
  if (!meeting) throw new RuleError("Meeting not found.", 404);
  const context = companyContext(playerId);
  if (!context || String(context.company.id) !== String(meeting.company_id)) throw new RuleError("You do not work for this organisation.");
  if (!context.isOwner && String(meeting.organizer_id) !== playerId) {
    throw new RuleError("Only the organiser can start this meeting.", 403);
  }
  if (String(meeting.meeting_type) !== "emergency") {
    throw new RuleError("Only an emergency meeting can start before its scheduled time.");
  }
  if (String(meeting.status) !== "scheduled") throw new RuleError("This meeting already started.");
  const now = nowFor(playerId);
  run("UPDATE board_meetings SET status = 'in_progress', joined_at = ? WHERE id = ?", now, id);
  addMinutes(id, `Emergency meeting started early by ${gameHooks().playerName(playerId)}.`, now);
  gameHooks().notify(
    playerId,
    "mail",
    `Emergency meeting started - ${String(meeting.title)}`,
    "The organiser started the emergency meeting before its scheduled time. Invited participants may join now.",
    null,
    { sender: "Boardroom", action: "/phone/boardportal", priority: "high" },
  );
  return { message: "Emergency meeting started. Invited participants can join now." };
}

/** Close the meeting and file the minutes. */
export function closeBoardMeeting(playerId: string, meetingId: unknown) {
  const id = typeof meetingId === "string" ? meetingId : "";
  const meeting = one("SELECT * FROM board_meetings WHERE id = ?", id);
  if (!meeting) throw new RuleError("Meeting not found.", 404);
  const context = companyContext(playerId);
  if (!context || String(context.company.id) !== String(meeting.company_id)) throw new RuleError("You do not work for this organisation.");
  if (!context.isOwner && !isParticipant(id, playerId)) throw new RuleError("You are not on the guest list for this meeting.");
  if (String(meeting.status) === "held") return { message: "This meeting already has minutes." };
  if (String(meeting.status) !== "in_progress") {
    throw new RuleError("Join the meeting before you close it.");
  }
  const now = nowFor(playerId);
  const items = agendaRows(id);
  const decided = items.filter((i) => String(i.status) === "decided");
  run("UPDATE board_meetings SET status = 'held', ended_at = ? WHERE id = ?", now, id);
  addMinutes(
    id,
    `Meeting closed by ${gameHooks().playerName(playerId)}. ${decided.length} of ${items.length} agenda items decided.`,
    now,
  );
  run("UPDATE companies SET board_minutes_at = ? WHERE id = ?", now, context.company.id);
  gameHooks().recordEvent(playerId, "board.closed", { meetingId: id, decided: decided.length }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    `Minutes filed - ${String(meeting.title)}`,
    `${decided.length} resolution${decided.length === 1 ? "" : "s"} recorded. The minutes and votes are saved in BOARDROOM.`,
    null,
    {
      sender: "Boardroom",
      action: "/phone/boardportal",
      attachment: { label: "Meeting minutes", kind: "minutes", ref: `minutes-${id}` },
    },
  );
  return { message: "Meeting closed. Minutes saved." };
}

export function boardroomOverview(playerId: string) {
  ensureBoardMeetings(playerId);
  const context = companyContext(playerId);
  if (!context) {
    return {
      available: false,
      company: null,
      isOwner: false,
      meetings: [],
      restricted: 0,
      directors: [],
      financials: null,
      meetingTypes: MEETING_TYPES.map((id) => ({ id, label: TYPE_LABEL[id] })),
      reason: "BOARDROOM opens when you own a company or hold a job that receives meeting invitations.",
    };
  }
  const { meetings, restricted } = meetingRows(String(context.company.id), playerId, context.isOwner);
  const fin = financials(context.company);
  return {
    available: true,
    company: { id: context.company.id, name: context.company.name, status: context.company.status },
    isOwner: context.isOwner,
    meetings,
    restricted,
    directors: standingDirectors(String(context.company.id)),
    financials: fin,
    meetingTypes: MEETING_TYPES.map((id) => ({ id, label: TYPE_LABEL[id] })),
    reason: null,
  };
}

export type BoardroomInfo = ReturnType<typeof boardroomOverview>;
