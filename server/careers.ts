// Career rules: interview questions, scoring and offer bands.
// All scoring happens on the server. The client receives labels only, never weights.
import type { AttributeKey } from "./world.ts";

export type Attributes = Record<AttributeKey, number>;

export interface QuestionOption {
  id: string;
  label: string;
  quality: number; // 0-10, server-only
}

export interface InterviewQuestion {
  id: string;
  prompt: string;
  options: QuestionOption[];
}

export interface PublicOption {
  id: string;
  label: string;
}

export interface PublicQuestion {
  id: string;
  prompt: string;
  options: PublicOption[];
}

export interface VacancyInfo {
  id: string;
  title: string;
  department: string;
  level: number;
  salary_min: number;
  salary_max: number;
  requirements: string;
  company_name?: string;
  industry?: string;
}

export interface NpcInfo {
  id?: string;
  name: string;
  role: string;
  personality?: string;
}

const WHY_QUESTION: InterviewQuestion = {
  id: "why-role",
  prompt: "Why this role, and why now?",
  options: [
    {
      id: "why-role-evidence",
      label:
        "Name one thing the company does well, one gap you can close, and the evidence from your own work.",
      quality: 10,
    },
    {
      id: "why-role-learn",
      label: "Say you learn fast and want a step up.",
      quality: 6,
    },
    {
      id: "why-role-reputation",
      label: "Say you want to work for a company with this reputation.",
      quality: 5,
    },
    {
      id: "why-role-salary",
      label: "Say you need the salary and the title.",
      quality: 2,
    },
  ],
};

function roleQuestion(vacancy: VacancyInfo): InterviewQuestion {
  const d = `${vacancy.department} ${vacancy.title}`.toLowerCase();
  if (/finance|bank|credit|account|audit/.test(d)) {
    return {
      id: "role-case",
      prompt: "A long-standing client misses a loan covenant by a small margin. What do you do first?",
      options: [
        {
          id: "role-case-escalate",
          label: "Prepare a short file: exposure, cause and options. Escalate for a credit decision.",
          quality: 10,
        },
        {
          id: "role-case-forecast",
          label: "Ask the client for new forecasts and check the numbers before any decision.",
          quality: 8,
        },
        {
          id: "role-case-waive",
          label: "Waive it quietly to protect the relationship.",
          quality: 1,
        },
        { id: "role-case-wait", label: "Wait for the next reporting cycle.", quality: 2 },
      ],
    };
  }
  if (/technology|product|platform|software|data/.test(d)) {
    return {
      id: "role-case",
      prompt: "A release is two days late and the client is watching. What do you do?",
      options: [
        {
          id: "role-case-scope",
          label: "Cut scope to what is stable, publish a new date, and explain what changed.",
          quality: 10,
        },
        {
          id: "role-case-check",
          label: "Check the remaining work with the team, then propose a realistic date.",
          quality: 8,
        },
        { id: "role-case-ship", label: "Ship it anyway and fix it later.", quality: 1 },
        { id: "role-case-people", label: "Add more people to the team.", quality: 4 },
      ],
    };
  }
  if (/operation|logistic|supply|warehouse|dispatch/.test(d)) {
    return {
      id: "role-case",
      prompt: "Two staff call in sick before a busy shift. What do you do?",
      options: [
        {
          id: "role-case-cover",
          label: "Cover the critical posts first, then record the gap and the cost.",
          quality: 10,
        },
        {
          id: "role-case-plan",
          label: "Call the shift lead and agree a short cover plan before the shift starts.",
          quality: 8,
        },
        { id: "role-case-run", label: "Run the shift short and hope it holds.", quality: 2 },
        { id: "role-case-overtime", label: "Offer overtime to anyone who answers.", quality: 5 },
      ],
    };
  }
  if (/commercial|retail|sales|buying|category|market/.test(d)) {
    return {
      id: "role-case",
      prompt: "Your main supplier raises prices by 12% with one week of notice. What do you do?",
      options: [
        {
          id: "role-case-terms",
          label: "Check the contract, price the impact, and negotiate volume or payment terms.",
          quality: 10,
        },
        {
          id: "role-case-alternative",
          label: "Test a second supplier before you answer.",
          quality: 8,
        },
        { id: "role-case-accept", label: "Accept the rise and pass it to customers.", quality: 3 },
        { id: "role-case-stall", label: "Delay the order and hope the price falls.", quality: 2 },
      ],
    };
  }
  return {
    id: "role-case",
    prompt: "Your manager asks for a one-page decision note by noon. What do you do?",
    options: [
      {
        id: "role-case-note",
        label: "State the decision, the cost, the risk and your recommendation on one page.",
        quality: 10,
      },
      {
        id: "role-case-ask",
        label: "Ask what the decision needs, then write the note.",
        quality: 7,
      },
      { id: "role-case-long", label: "Send a full report with every detail.", quality: 4 },
      { id: "role-case-late", label: "Ask for more time.", quality: 2 },
    ],
  };
}

const CONFLICT_QUESTION: InterviewQuestion = {
  id: "conflict",
  prompt: "A colleague presents your work as their own in a meeting. The director is in the room. What do you do?",
  options: [
    {
      id: "conflict-private",
      label: "Add the missing facts in the meeting, then speak to the colleague in private.",
      quality: 10,
    },
    {
      id: "conflict-questions",
      label: "Ask process questions that make the source of the work clear, without a fight.",
      quality: 8,
    },
    { id: "conflict-silent", label: "Say nothing and deal with it later.", quality: 3 },
    {
      id: "conflict-hr",
      label: "Report it to HR before you speak to the colleague.",
      quality: 5,
    },
  ],
};

/** Questions reflect the role, the company and the interviewer. */
export function buildInterviewQuestions(vacancy: VacancyInfo, npc: NpcInfo): InterviewQuestion[] {
  const questions = [WHY_QUESTION, roleQuestion(vacancy), CONFLICT_QUESTION];
  if (npc.personality && /process|rule|compliance/i.test(npc.personality)) {
    questions.push({
      id: "process",
      prompt: "You can close a deal today, but the paperwork will be incomplete until Monday. What do you do?",
      options: [
        {
          id: "process-complete",
          label: "Hold the close, finish the paperwork, and tell the client the real date.",
          quality: 10,
        },
        {
          id: "process-conditional",
          label: "Close with written conditions and a signed checklist of what is missing.",
          quality: 7,
        },
        { id: "process-close", label: "Close today and complete the file later.", quality: 1 },
        { id: "process-ask", label: "Ask the client to waive the paperwork.", quality: 2 },
      ],
    });
  }
  return questions;
}

export function publicQuestions(questions: InterviewQuestion[]): PublicQuestion[] {
  return questions.map((q) => ({
    id: q.id,
    prompt: q.prompt,
    options: q.options.map((o) => ({ id: o.id, label: o.label })),
  }));
}

const RELATED: Record<string, AttributeKey[]> = {
  finance: ["intelligence", "professionalism"],
  bank: ["intelligence", "professionalism"],
  credit: ["intelligence", "professionalism"],
  technology: ["intelligence", "creativity"],
  product: ["creativity", "communication"],
  operation: ["leadership", "discipline"],
  logistic: ["leadership", "discipline"],
  commercial: ["negotiation", "communication"],
  retail: ["negotiation", "communication"],
  sales: ["negotiation", "communication"],
};

function attributeFit(attributes: Attributes, vacancy: VacancyInfo): number {
  const text = `${vacancy.department} ${vacancy.title}`.toLowerCase();
  const key = Object.keys(RELATED).find((k) => text.includes(k));
  const pair = RELATED[key ?? ""] ?? ["professionalism", "communication"];
  const values = pair.map((k) => attributes[k] ?? 0);
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Pre-interview screening. Weak profiles are stopped here, before any panel time is booked.
 * The rule is public in shape (core role skill plus professionalism) and evaluated on the server.
 */
export interface ScreeningResult {
  passed: boolean;
  score: number;
  required: number;
  note: string;
  missing: string;
}

export function screenApplication(attributes: Attributes, vacancy: VacancyInfo): ScreeningResult {
  const core = attributeFit(attributes, vacancy);
  const required = 40 + Math.max(0, vacancy.level - 1);
  const professionalism = attributes.professionalism ?? 0;
  const professionalFloor = 30;
  const score = Math.round(core);

  if (professionalism < professionalFloor) {
    return {
      passed: false,
      score,
      required,
      note: `Screening not passed. This role needs a professionalism score of at least ${professionalFloor}; your profile shows ${professionalism}. Build a record of reliable delivery, then apply again.`,
      missing: "Professionalism",
    };
  }
  if (core < required) {
    return {
      passed: false,
      score,
      required,
      note: `Screening not passed. The role needs a core skill score of at least ${required} in ${vacancy.department} work; your profile scores ${score}. The gap is in ${roleSkillLabel(vacancy)}.`,
      missing: roleSkillLabel(vacancy),
    };
  }
  return {
    passed: true,
    score,
    required,
    note: `Screening passed. Core skill score ${score} against a bar of ${required}.`,
    missing: "",
  };
}

function roleSkillLabel(vacancy: VacancyInfo): string {
  const text = `${vacancy.department} ${vacancy.title}`.toLowerCase();
  const key = Object.keys(RELATED).find((k) => text.includes(k));
  const pair = RELATED[key ?? ""] ?? ["professionalism", "communication"];
  return pair.map((k) => k.charAt(0).toUpperCase() + k.slice(1)).join(" and ");
}

/** Reviewers weigh answers, attributes and the relationship with the interviewer. */
export function scoreInterview(
  answers: string[],
  questions: InterviewQuestion[],
  attributes: Attributes,
  vacancy: VacancyInfo,
  interviewer: { trust: number; respect: number },
): { fit: number; answerScore: number; strength: string; weakness: string } {
  let total = 0;
  let missed = 0;
  questions.forEach((q, i) => {
    const option = q.options.find((o) => o.id === answers[i]);
    if (!option) throw new Error("Invalid interview answer.");
    total += option.quality;
    if (option.quality < 5) missed += 1;
  });
  const answerScore = (total / (questions.length * 10)) * 100;
  const attrs = attributeFit(attributes, vacancy);
  const rel = (interviewer.trust + interviewer.respect) / 2;
  const fit = Math.round(Math.max(0, Math.min(100, answerScore * 0.6 + attrs * 0.3 + rel * 0.1)));

  const strength =
    attrs >= 55
      ? "The panel noted strong role knowledge."
      : answerScore >= 70
        ? "The panel noted clear, structured answers."
        : "The panel noted a reasonable basic fit.";
  const weakness =
    missed > 0
      ? "Evidence and judgement were thin in at least one answer."
      : attrs < 45
        ? "The role needs more depth in the core skill area."
        : "No major gap, but other candidates were closer.";

  return { fit, answerScore: Math.round(answerScore), strength, weakness };
}

/** Salary band: a strong interview moves the offer toward the top of the range. */
export function offerSalary(vacancy: VacancyInfo, fit: number): number {
  const span = vacancy.salary_max - vacancy.salary_min;
  const t = Math.max(0, Math.min(1, (fit - 45) / 40));
  const raw = vacancy.salary_min + span * (0.2 + 0.55 * t);
  return Math.round(raw / 1000) * 1000;
}

export function negotiationSucceeds(attributes: Attributes, fit: number): boolean {
  const chance = Math.max(0.15, Math.min(0.85, 0.15 + attributes.negotiation / 250 + fit / 500));
  return Math.random() < chance;
}
