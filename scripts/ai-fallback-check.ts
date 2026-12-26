// Checks provider fallback without network calls. Run: npx tsx scripts/ai-fallback-check.ts
import assert from "node:assert/strict";

process.env.AI_API_KEY = "test-primary-key";
process.env.AI_FALLBACK_API_KEY = "test-fallback-key";
process.env.AI_BASE_URL = "https://primary.test/v1";
process.env.AI_MODEL = "gemini-3.1-flash-lite";
process.env.AI_FALLBACK_MODEL = "gemini-3.5-flash-lite";
delete process.env.AI_FALLBACK_BASE_URL;

type Reply = { status: number };
let calls: { model: string; key: string }[] = [];
let reply: (model: string, key: string) => Reply = () => ({ status: 200 });

globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
  const auth = String((init?.headers as Record<string, string> | undefined)?.Authorization ?? "");
  const key = auth.replace(/^Bearer /, "");
  const model = body.model ?? "";
  calls.push({ model, key });
  const result = reply(model, key);
  if (result.status !== 200) {
    return { ok: false, status: result.status, json: async () => ({}) } as Response;
  }
  const content = JSON.stringify({
    dialogue: "Good evening, Ada. I am well.",
    intent: "inform",
    proposed_action: null,
    referenced_facts: [],
    memory_candidate: null,
    uncertainty: "knows",
    safety_flags: [],
  });
  return {
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content } }] }),
  } as Response;
}) as typeof fetch;

const ai = await import("../server/ai.ts");
assert.deepEqual(
  ai.aiModelInfo(),
  { primary: "gemini-3.1-flash-lite", fallbacks: ["gemini-3.5-flash-lite"] },
  "config reports the primary and the backup models",
);
const ctx = {
  npc: {
    id: "npc-test",
    name: "Ada Okafor",
    role: "Head of Operations",
    company: "Lekota Freight",
    personality: "Direct.",
    bio: "Operations lead.",
    status: "At work.",
    state: "In a meeting.",
    knowledge: "Operations.",
  },
  player: { name: "Tunde Bello", role: "Analyst", company: "Lekota Freight", date: "2026-03-04" },
  relationship: { trust: 55, respect: 60, loyalty: 40, affection: 50, fear: 5, rivalry: 10 },
  moment: {
    time: "18:00",
    day: "Monday",
    period: "evening",
    playerLocation: "Crown District",
    npcLocation: "Crown District",
    together: true,
    afterHours: false,
    workHours: false,
  },
  recent: [{ sender: "player", body: "Hi Ada." }],
  memories: [],
};

// 1. A rejected fallback key (403) is skipped, and the primary can answer again.
reply = (model, key) =>
  model === "gemini-3.1-flash-lite" && key === "test-primary-key"
    ? { status: calls.filter((c) => c.model === model && c.key === key).length === 1 ? 503 : 200 }
    : { status: 403 };
calls = [];
let result = await ai.generateNpcReply(ctx, "Hi Ada.");
assert.equal(result?.model, "gemini-3.1-flash-lite", "the primary answers after a rejected fallback key");
assert.deepEqual(
  calls.map((c) => `${c.model}:${c.key}`),
  [
    "gemini-3.1-flash-lite:test-primary-key",
    "gemini-3.5-flash-lite:test-fallback-key",
    "gemini-3.1-flash-lite:test-primary-key",
  ],
  "a 403 fallback key must not stall the reply",
);

// 2. A primary 429 uses the fallback model with the primary key.
reply = (model, key) =>
  model === "gemini-3.1-flash-lite" ? { status: 429 } : key === "test-primary-key" ? { status: 200 } : { status: 403 };
calls = [];
result = await ai.generateNpcReply(ctx, "Hi Ada.");
assert.equal(result?.model, "gemini-3.5-flash-lite", "the fallback model answers when the primary is out of quota");
assert.deepEqual(
  calls.map((c) => `${c.model}:${c.key}`),
  ["gemini-3.1-flash-lite:test-primary-key", "gemini-3.5-flash-lite:test-primary-key"],
  "a bad fallback key must not be tried again",
);
assert.equal(ai.aiThrottled(), false, "a 429 on the primary must not block the fallback");

// 3. While the primary cools down, the next call goes straight to the fallback.
reply = () => ({ status: 200 });
calls = [];
result = await ai.generateNpcReply(ctx, "Hello again.");
assert.equal(result?.model, "gemini-3.5-flash-lite");
assert.deepEqual(calls.map((c) => c.model), ["gemini-3.5-flash-lite"], "the primary is skipped during its cooldown");

// 4. When every attempt is throttled, calls pause briefly instead of stalling for minutes.
reply = () => ({ status: 429 });
calls = [];
result = await ai.generateNpcReply(ctx, "One more.");
assert.equal(result, null);
assert.equal(ai.aiThrottled(), true, "all-provider 429 sets a short throttle");
assert.ok(calls.length >= 2, "both the fallback and the primary were tried");

console.log("AI fallback check passed: bad fallback key skipped, 429 uses fallback model, cooldown does not stall chat.");
