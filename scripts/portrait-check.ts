// Checks the NPC portrait engine: demographic identity, uniqueness, caching,
// stored portrait seeds and age-category changes.
// Run with: npx tsx scripts/portrait-check.ts
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "cu-portrait-check-"));
process.env.DB_PATH = join(dir, "portrait.db");

const { db } = await import("../server/db.ts");
const {
  ageGroupFor,
  traitsFor,
  renderPortrait,
  portraitForNpc,
  portraitGeometryFor,
} = await import("../server/portraits.ts");

function addNpc(id: string, name: string, age: number, gender: string | null) {
  db.prepare(
    `INSERT INTO npcs (id, name, role, company_id, age, personality, bio, location_id, knowledge_scope, gender, extra)
     VALUES (?, ?, 'Resident', NULL, ?, 'Calm.', 'Test person.', 'unity-community-park', 'local', ?, 0)`,
  ).run(id, name, age, gender);
}

try {
  // age groups follow the brief
  assert.equal(ageGroupFor(0), "toddler");
  assert.equal(ageGroupFor(3), "toddler");
  assert.equal(ageGroupFor(4), "child");
  assert.equal(ageGroupFor(12), "child");
  assert.equal(ageGroupFor(13), "adolescent");
  assert.equal(ageGroupFor(19), "adolescent");
  assert.equal(ageGroupFor(20), "young");
  assert.equal(ageGroupFor(35), "young");
  assert.equal(ageGroupFor(36), "middle");
  assert.equal(ageGroupFor(59), "middle");
  assert.equal(ageGroupFor(60), "elderly");
  assert.equal(ageGroupFor(95), "elderly");

  const maleAdult = traitsFor("seed-pa", "npc-pa", "Kunlun Adrien", 31, "male");
  const femaleAdult = traitsFor("seed-pf", "npc-pf", "Amara Okafor", 29, "female");
  const maleToddler = traitsFor("seed-mt", "npc-mt", "Tunde Bello", 2, "male");
  const femaleToddler = traitsFor("seed-ft", "npc-ft", "Ada Bello", 1, "female");
  const teen = traitsFor("seed-teen", "npc-teen", "Ngozi Agu", 15, "female");
  const elder = traitsFor("seed-old", "npc-old", "Pa Adebayo", 72, "male");

  // 1. Male adult
  assert.equal(maleAdult.gender, "male");
  assert.equal(maleAdult.ageGroup, "young");
  assert.equal(maleAdult.facialHair.includes("beard") || maleAdult.facialHair === "none" || ["full", "goatee", "moustache"].includes(maleAdult.facialHair), true);
  const maleSvg = renderPortrait(maleAdult);
  assert.match(maleSvg, /data-gender="male"/);
  assert.match(maleSvg, /data-age-group="young"/);

  // 2. Female adult
  assert.equal(femaleAdult.gender, "female");
  assert.equal(femaleAdult.facialHair, "none");
  const femaleSvg = renderPortrait(femaleAdult);
  assert.match(femaleSvg, /data-gender="female"/);
  assert.notEqual(femaleSvg, maleSvg, "adult man and woman get different portraits");

  // 3. Toddler boys and girls: youthful proportions and clothing
  for (const toddler of [maleToddler, femaleToddler]) {
    assert.equal(toddler.ageGroup, "toddler");
    assert.ok(["onesie", "romper"].includes(toddler.outfitType), "toddler wears toddler clothing");
    assert.equal(toddler.facialHair, "none", "toddler has no facial hair");
    assert.ok(["tufts", "curls", "afro", "puffs", "pigtails"].includes(toddler.hairStyle), "toddler hairstyle is a child style");
  }
  const gToddler = portraitGeometryFor(maleToddler);
  const gAdult = portraitGeometryFor(maleAdult);
  assert.ok(
    gToddler.eyeH / gToddler.rx > (gAdult.eyeH / gAdult.rx) * 1.25,
    "toddler eyes are larger relative to the head than adult eyes",
  );
  assert.ok(gToddler.cy > gAdult.cy, "toddler head sits lower with a shorter body");
  assert.match(renderPortrait(maleToddler), /data-age-group="toddler"/);
  assert.match(renderPortrait(femaleToddler), /data-age-group="toddler"/);
  assert.notEqual(
    renderPortrait(maleToddler),
    renderPortrait(femaleToddler),
    "toddler boy and toddler girl are visually distinct",
  );

  // 5. Teenager: not a small adult
  assert.equal(teen.ageGroup, "adolescent");
  assert.equal(teen.facialHair === "full" || teen.facialHair === "goatee", false, "teen has no full beard");
  assert.ok(["tee", "blouse", "dress", "hoodie"].includes(teen.outfitType));
  const gTeen = portraitGeometryFor(teen);
  assert.ok(gTeen.eyeH / gTeen.rx > gAdult.eyeH / gAdult.rx, "teen eyes are larger than adult eyes");
  assert.ok(gTeen.irisRatio > gAdult.irisRatio, "teen irises are larger than adult irises");

  // 6. Elderly: grey hair and visible age lines
  assert.equal(elder.ageGroup, "elderly");
  assert.equal(elder.hair.grey, true, "elderly hair is grey or white");
  const elderSvg = renderPortrait(elder);
  assert.match(elderSvg, /data-age-group="elderly"/);
  const gElder = portraitGeometryFor(elder);
  assert.ok(gElder.eyeY > 0);
  // Forehead, crow's feet and smile lines add several strokes compared to a young face.
  assert.ok(
    (elderSvg.match(/stroke-width="1\.5"/g) ?? []).length >= 3,
    "elderly portrait contains age lines",
  );

  // 7. Two NPCs with similar demographics still differ
  const a = traitsFor("seed-same-a", "npc-same-a", "Chinedu Okoro", 30, "male");
  const b = traitsFor("seed-same-b", "npc-same-b", "Chinedu Okoro", 30, "male");
  const signature = (t: typeof a) =>
    [t.skinIndex, t.hairStyle, t.faceShape, t.eyeShape, t.browShape, t.noseShape, t.mouthShape, t.outfit.label, t.glasses, t.facialHair, t.mark].join("|");
  assert.notEqual(signature(a), signature(b), "same-age men get different trait combinations");
  assert.notEqual(renderPortrait(a), renderPortrait(b));

  // Large sample: 500 portraits are all different.
  const seen = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const t = traitsFor(`sample-seed-${i}`, `sample-${i}`, `Person ${i}`, 20 + (i % 40), i % 2 ? "female" : "male");
    const svg = renderPortrait(t);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 240 240"/);
    assert.match(svg, /<\/svg>$/);
    seen.add(svg);
  }
  assert.equal(seen.size, 500, "500 NPCs produce 500 unique portraits");

  // 8. Persistence: seed saved once, stable across calls, updates and age change.
  addNpc("npc-pa", "Kunlun Adrien", 31, "male");
  addNpc("npc-pf", "Amara Okafor", 29, "female");
  addNpc("npc-mt", "Tunde Bello", 2, "male");
  addNpc("npc-ft", "Ada Bello", 1, "female");
  addNpc("npc-teen", "Ngozi Agu", 15, "female");
  addNpc("npc-old", "Pa Adebayo", 72, "male");
  addNpc("npc-baby", "Baby Bello", 0, "female");

  const first = portraitForNpc("npc-pa");
  assert.ok(first, "portrait exists for a stored NPC");
  assert.match(first!.svg, /data-npc="npc-pa"/);
  const seedRow = db.prepare("SELECT portrait_seed FROM npcs WHERE id = 'npc-pa'").get() as { portrait_seed: string };
  assert.ok(seedRow.portrait_seed && seedRow.portrait_seed.length > 4, "portrait seed is stored on the NPC row");
  const second = portraitForNpc("npc-pa");
  assert.equal(second!.svg, first!.svg, "same NPC gets the same portrait on every call");
  assert.equal(second!.etag, first!.etag, "same NPC keeps a stable cache tag");

  db.prepare("UPDATE npcs SET name = ?, role = ?, bio = ? WHERE id = 'npc-pa'").run("Kunlun A. Adrien", "Director", "New bio.");
  const afterEdit = portraitForNpc("npc-pa");
  assert.equal(afterEdit!.svg, first!.svg, "updating NPC details does not change the portrait");
  const seedAfterEdit = db.prepare("SELECT portrait_seed FROM npcs WHERE id = 'npc-pa'").get() as { portrait_seed: string };
  assert.equal(seedAfterEdit.portrait_seed, seedRow.portrait_seed, "seed survives NPC updates");

  db.prepare("UPDATE npcs SET age = 70 WHERE id = 'npc-pa'").run();
  const afterAge = portraitForNpc("npc-pa");
  assert.match(afterAge!.svg, /data-age-group="elderly"/, "ageing moves the portrait to the elderly group");
  assert.match(afterAge!.svg, /data-gender="male"/, "ageing keeps the same gender");
  assert.notEqual(afterAge!.svg, first!.svg, "portrait changes when the age category changes");

  // Newborn NPCs get toddler portraits.
  const baby = portraitForNpc("npc-baby");
  assert.match(baby!.svg, /data-age-group="toddler"/, "newborn NPC gets a toddler portrait");
  assert.equal(portraitForNpc("npc-does-not-exist"), null, "unknown NPC has no portrait");

  console.log("Portrait checks passed.");
} finally {
  try {
    db.close();
  } catch {
    // already closed
  }
  rmSync(dir, { recursive: true, force: true });
}
