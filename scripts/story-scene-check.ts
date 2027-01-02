// End-to-end check for story scenes and composites.
// It starts the real server on a temp database, creates a player, and fetches
// every scene URL the way the app does.
// Run with: npx tsx scripts/story-scene-check.ts
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const KEY = `scene-check-${Date.now()}-aaaa`;

async function waitForHealth(): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error("The test server did not start in time.");
}

const tmp = mkdtempSync(join(tmpdir(), "cu-scene-check-"));
// Keep any imported server module away from the real database.
process.env.DB_PATH = join(tmp, "local.db");
const server = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: join(tmp, "scenes.db"), NODE_ENV: "production" },
  stdio: "ignore",
});

try {
  await waitForHealth();

  const created = await fetch(`${BASE}/api/character`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      playerKey: KEY,
      playerName: "Scene Check",
      password: "scene-check-pass",
      firstName: "Tunde",
      surname: "Bello",
      age: 29,
      gender: "male",
      face: "Angular",
      skinTone: "light",
      hair: "Fade",
      attire: "Smart casual",
      background: "state-university",
      personality: "analytical",
      path: "employed",
      allocation: { intelligence: 4, discipline: 4, professionalism: 3 },
    }),
  });
  const createdBody = await created.text();
  assert.equal(created.status, 201, `the test player is created: ${createdBody}`);
  const state = JSON.parse(createdBody) as any;
  const playerId = String(state.player?.id ?? "");
  assert.ok(playerId, "the state has a player id");
  const npc = (state.relationships ?? []).find((r: any) => !r.extra && typeof r.npc_id === "string");
  assert.ok(npc, "the player has an NPC contact");
  const npcId = String(npc.npc_id);

  // The character's saved gender is shown in the API and the player is a man.
  assert.equal(state.character.gender, "male", "the male player keeps his saved gender");

  const { STORY_SCENE_FILES, sceneVersion } = await import("../server/storyScenes.ts");
  const { DATE_PLACES, DATE_SCENE, storySceneUrl } = await import("../server/romance.ts");

  // Every scene has a file, a content version, and a URL with that version.
  const scenes = Object.keys(STORY_SCENE_FILES);
  assert.equal(scenes.length, 20, "all 20 story scenes are listed");
  for (const scene of scenes) {
    const v = sceneVersion(scene);
    assert.match(v, /^[0-9a-f]{10}$/, `${scene} has a content hash`);
    assert.notEqual(v, "missing", `${scene} file exists`);
    const url = storySceneUrl(scene, playerId, npcId);
    assert.ok(url.includes(`&v=${v}`), `${scene} URL carries its content hash`);
  }
  for (const place of DATE_PLACES) {
    assert.ok(DATE_SCENE[place.id]?.includes(`?v=${sceneVersion(`date-${place.id}`)}`), `${place.id} raw scene URL carries a hash`);
  }
  assert.equal(DATE_PLACES.find((p) => p.id === "boat")?.kind, "hangout", "boat ride is a hangout");
  assert.equal(DATE_PLACES.length, 10, "all 10 hangout places have scenes");
  // Every date place scene key is known to the server map.
  for (const place of DATE_PLACES) assert.ok(STORY_SCENE_FILES[`date-${place.id}`], `date-${place.id} is in the scene map`);

  // Every composite returns the scene plus two avatars: player at x=36 and
  // partner at x=674. Layout stays fixed: player left, partner right.
  for (const scene of scenes) {
    const url = `${BASE}${storySceneUrl(scene, playerId, npcId)}`;
    const res = await fetch(url);
    assert.equal(res.status, 200, `${scene} composite returns 200`);
    assert.match(res.headers.get("content-type") ?? "", /image\/svg\+xml/, `${scene} composite is SVG`);
    const body = await res.text();
    assert.equal((body.match(/<image /g) ?? []).length, 3, `${scene} composite has scene + 2 avatars`);
    assert.ok(body.includes('x="36"'), `${scene} composite puts the player on the left`);
    assert.ok(body.includes('x="674"'), `${scene} composite puts the partner on the right`);
    const embedded = [...body.matchAll(/data:image\/svg\+xml;base64,([^"]+)/g)].map((m) =>
      Buffer.from(m[1], "base64").toString("utf8"),
    );
    assert.equal(embedded.length, 3, `${scene} composite embeds scene and two avatars`);
    assert.ok(embedded[1].includes('data-gender="male"'), `${scene} composite shows the male player avatar`);
    assert.match(embedded[2], /data-gender="(male|female)"/, `${scene} composite shows the partner avatar`);
    const etag = res.headers.get("etag");
    assert.ok(etag, `${scene} composite has an ETag`);
    const revalidate = await fetch(url, { headers: { "If-None-Match": etag! } });
    assert.equal(revalidate.status, 304, `${scene} composite revalidates with 304`);
  }

  // Raw scene files keep the long cache and are served under the versioned URL.
  for (const place of DATE_PLACES) {
    const res = await fetch(`${BASE}${DATE_SCENE[place.id]}`);
    assert.equal(res.status, 200, `${place.id} raw scene returns 200`);
    assert.match(res.headers.get("content-type") ?? "", /image\/svg\+xml/, `${place.id} raw scene is SVG`);
    assert.equal(res.headers.get("cache-control"), "public, max-age=2592000, immutable", `${place.id} raw scene keeps the long cache`);
  }

  // Error cases.
  assert.equal((await fetch(`${BASE}/api/story-scene?scene=nope&player=${playerId}`)).status, 404, "unknown scene is 404");
  assert.equal((await fetch(`${BASE}/api/story-scene?scene=date-dinner`)).status, 404, "missing player is 404");

  console.log("Story scene check passed: 20 scenes, versions in URLs, 3-image composites, fixed avatar sides, raw scene cache, ETags.");
} finally {
  server.kill();
  rmSync(tmp, { recursive: true, force: true });
}
