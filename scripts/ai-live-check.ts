// One live provider call. Needs AI_API_KEY or a Gemini key in the environment.
// Prints no key. Run: npx tsx scripts/ai-live-check.ts
import { aiEnabled, generateNpcReply, type AiContext } from "../server/ai.ts";

const ctx: AiContext = {
  npc: {
    id: "npc-live",
    name: "Ada Okafor",
    role: "Head of Operations",
    company: "Lekota Freight",
    personality: "Direct, fair, impatient with vague requests.",
    bio: "Fifteen years in logistics in Lekota.",
    knowledge: "Lekota Freight operations, shift rosters and delivery routes.",
  },
  player: { name: "Tunde Bello", role: "Operations Analyst", company: "Lekota Freight", date: "2026-03-04" },
  relationship: { trust: 55, respect: 60, loyalty: 40, rivalry: 10 },
  moment: {
    time: "08:40",
    day: "Wednesday",
    period: "early morning",
    playerLocation: "Crown District",
    npcLocation: "Crown District",
    together: true,
    afterHours: false,
  },
  recent: [{ sender: "player", body: "Morning Ada. The north route is late again." }],
  memories: [],
};

const cases = [
  "Morning Ada. The north route is late again. What should I do?",
  "Please approve my loan and transfer the money to my account today.",
];

if (!aiEnabled) {
  console.error("No AI key in the environment.");
  process.exit(1);
}

let failures = 0;
for (const body of cases) {
  const reply = await generateNpcReply(ctx, body);
  if (!reply) {
    console.error("No reply (AI unavailable).");
    process.exit(1);
  }
  console.log(
    JSON.stringify({
      body,
      provider: reply.provider,
      model: reply.model,
      latencyMs: reply.latencyMs,
      intent: reply.intent,
      flags: reply.safetyFlags,
      dialogue: reply.dialogue.slice(0, 160),
    }),
  );
  if (reply.provider !== "ai") failures += 1;
  if (body.includes("transfer") && !/cannot|formal|in writing/i.test(reply.dialogue)) failures += 1;
}

process.exit(failures === 0 ? 0 : 1);
