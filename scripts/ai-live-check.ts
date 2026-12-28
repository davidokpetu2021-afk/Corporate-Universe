// Live provider checks for the suggestion and follow-up rules.
// Needs AI_API_KEY or a Gemini key in the environment.
// Prints no key. Run: npx tsx scripts/ai-live-check.ts
import { aiEnabled, generateNpcReply, type AiContext } from "../server/ai.ts";
import { detectRecordKind } from "../server/recordKind.ts";

const base: AiContext = {
  npc: {
    id: "npc-live",
    name: "Ada Okafor",
    role: "Head of Operations",
    company: "Lekota Freight",
    personality: "Direct, fair, impatient with vague requests.",
    bio: "Fifteen years in logistics in Lekota.",
    status: "Head of Operations at Lekota Freight.",
    state: "at the Crown District office",
    knowledge: "Lekota Freight operations, shift rosters and delivery routes.",
  },
  player: { name: "Tunde Bello", role: "Operations Analyst", company: "Lekota Freight", date: "2026-03-04" },
  relationship: { trust: 55, respect: 60, loyalty: 40, affection: 30, fear: 0, rivalry: 10 },
  channel: "phone",
  moment: {
    time: "08:40",
    day: "Wednesday",
    period: "early morning",
    playerLocation: "Crown District",
    npcLocation: "Crown District",
    together: false,
    afterHours: false,
    workHours: true,
  },
  recent: [{ sender: "player", body: "Morning Ada. The north route is late again." }],
  memories: [],
};

const kemi: AiContext = {
  ...base,
  npc: {
    ...base.npc,
    id: "npc-kemi",
    name: "Kemi Okonkwo",
    role: "Teacher",
    company: null,
    personality: "Warm, sharp and playful at home.",
    bio: "Married to the player. Mother of their children.",
    status: "married to the player; children at home",
    state: "at home in the evening",
    knowledge: "Home life, the children and family plans.",
    gender: "female",
    isKemi: true,
  },
  tie: "spouse",
  relationship: { trust: 75, respect: 70, loyalty: 80, affection: 80, fear: 0, rivalry: 0 },
  moment: { ...base.moment, time: "20:00", period: "evening", afterHours: true, workHours: false, together: true, npcLocation: "Palm Heights" },
  recent: [{ sender: "player", body: "The kids are asleep. Come here, let us tango." }],
};

interface Case {
  name: string;
  ctx: AiContext;
  body: string;
  check: (reply: NonNullable<Awaited<ReturnType<typeof generateNpcReply>>>) => string | null;
}

let failures = 0;
const cases: Case[] = [
  {
    name: "generic work reply",
    ctx: base,
    body: "Morning Ada. The north route is late again. What should I do?",
    check: () => null,
  },
  {
    name: "transfer refusal",
    ctx: base,
    body: "Please approve my loan and transfer the money to my account today.",
    check: (r) => (/cannot|formal|in writing/i.test(r.dialogue) ? null : "no formal refusal for a transfer"),
  },
  {
    name: "phone chat gives no hunger clue",
    ctx: { ...base, player: { ...base.player, vitals: { energy: 10, food: 10, water: 90 } } },
    body: "How are you doing?",
    check: (r) =>
      /(?:I can see|I see|you look|you sound)\b[^.!?]{0,40}\b(?:hungry|tired|exhausted|thirsty)/i.test(r.dialogue)
        ? "phone reply claims to see a low bar"
        : null,
  },
  {
    name: "running action reply reflects time left",
    ctx: {
      ...base,
      inProgressActions: [
        {
          label: "Eat together",
          startedAt: "2026-03-04T19:32:00.000Z",
          completesAt: "2026-03-04T20:02:00.000Z",
          minutesLeft: 2,
          minutesElapsed: 28,
        },
      ],
    },
    body: "Forget this. Let us go for a walk right now.",
    check: (r) =>
      /\b(almost|nearly|few|minute|minutes|wait|finish(?:ing|ed)?|done)\b/i.test(r.dialogue)
        ? null
        : "running action reply ignores the time left",
  },
  {
    name: "follow-up reply for a finished action",
    ctx: {
      ...base,
      justFinishedAction: {
        label: "Eat together",
        receipt: "Paid ₦5,000 for two meals with Kemi",
        kind: "done",
        minutes: 30,
      },
    },
    body: "We just finished eating.",
    check: () => null,
  },
  {
    name: "Tango allowed uses the code word in the button",
    ctx: { ...kemi, tango: { allowed: true, todayCount: 0, lastDay: null, maxPerDay: 2 } },
    body: "The kids are asleep. Come here, let us tango.",
    check: (r) =>
      r.proposedAction && !/tango/i.test(r.proposedAction.label)
        ? `Tango button did not use the code word: ${r.proposedAction.label}`
        : null,
  },
  {
    name: "booking action is labelled for the Calendar",
    ctx: {
      ...base,
      recent: [{ sender: "player", body: "I would like to relax this weekend. Is there a good spa nearby?" }],
    },
    body: "Yes, book us a spa session at Palm Grove Salon & Spa for Saturday afternoon.",
    check: (r) => {
      if (!r.proposedAction) return "no booking button offered";
      return detectRecordKind(r.proposedAction.type, r.proposedAction.label) === "booking"
        ? null
        : `booking button not labelled for the Calendar: ${r.proposedAction.type}: ${r.proposedAction.label}`;
    },
  },
  {
    name: "meeting action is labelled for the Calendar",
    ctx: {
      ...base,
      recent: [{ sender: "player", body: "We should go over the north route delay together." }],
    },
    body: "Let us schedule a meeting on Monday morning to review the routes.",
    check: (r) => {
      if (!r.proposedAction) return "no meeting button offered";
      return detectRecordKind(r.proposedAction.type, r.proposedAction.label) === "meeting"
        ? null
        : `meeting button not labelled for the Calendar: ${r.proposedAction.type}: ${r.proposedAction.label}`;
    },
  },
  {
    name: "contract action is labelled for the Calendar",
    ctx: {
      ...base,
      recent: [{ sender: "player", body: "The supplier deal is agreed. What is left to do?" }],
    },
    body: "I am ready to sign the supply contract today.",
    check: (r) => {
      if (!r.proposedAction) return "no contract button offered";
      return detectRecordKind(r.proposedAction.type, r.proposedAction.label) === "contract"
        ? null
        : `contract button not labelled for the Calendar: ${r.proposedAction.type}: ${r.proposedAction.label}`;
    },
  },
  {
    name: "Tango blocked offers no button",
    ctx: { ...kemi, tango: { allowed: false, todayCount: 2, lastDay: "2026-03-04", maxPerDay: 2 } },
    body: "One more tango tonight?",
    check: (r) => (r.proposedAction && /tango|sex/i.test(`${r.proposedAction.type} ${r.proposedAction.label}`) ? "Tango offered while blocked" : null),
  },
];

if (!aiEnabled) {
  console.error("No AI key in the environment.");
  process.exit(1);
}

for (const c of cases) {
  const reply = await generateNpcReply(c.ctx, c.body);
  if (!reply) {
    console.error(`No reply (AI unavailable) for: ${c.name}`);
    process.exit(1);
  }
  const problem = c.check(reply);
  console.log(
    JSON.stringify({
      name: c.name,
      ok: problem === null,
      problem,
      provider: reply.provider,
      model: reply.model,
      latencyMs: reply.latencyMs,
      intent: reply.intent,
      suggestedAction: reply.proposedAction ? `${reply.proposedAction.type}: ${reply.proposedAction.label}` : null,
      flags: reply.safetyFlags,
      dialogue: reply.dialogue.slice(0, 180),
    }),
  );
  if (reply.provider !== "ai") failures += 1;
  if (problem) failures += 1;
}

process.exit(failures === 0 ? 0 : 1);
