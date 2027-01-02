// Checks the NPC portrait engine: demographic identity, uniqueness, caching,
// stored portrait seeds and age-category changes.
// Run with: npx tsx scripts/portrait-check.ts
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "cu-portrait-check-"));
process.env.DB_PATH = join(dir, "portrait.db");

const { db } = await import("../server/db.ts");
const {
  ageGroupFor,
  traitsFor,
  playerTraitsFor,
  renderPortrait,
  portraitForNpc,
  portraitForPlayer,
  portraitPreview,
  portraitGeometryFor,
  workKindFor,
} = await import("../server/portraits.ts");
const { NPCS, EXTRA_NPCS } = await import("../server/world.ts");
const { genderForNpcName, genderForNpcRecord, isUnisexName } = await import("../server/npcGender.ts");
const { DATE_PLACES, DATE_SCENE, WEDDING_VENUES, HONEYMOONS, datePlaceLabel, storySceneUrl } = await import("../server/romance.ts");
const { inferGender } = await import("../server/portraits.ts");
const { inheritedChildSeed } = await import("../server/portraits.ts");
const { updateCharacterLook } = await import("../server/domain.ts");

function addNpc(id: string, name: string, age: number, gender: string | null, role = "Resident") {
  db.prepare(
    `INSERT INTO npcs (id, name, role, company_id, age, personality, bio, location_id, knowledge_scope, gender, extra)
     VALUES (?, ?, ?, NULL, ?, 'Calm.', 'Test person.', 'unity-community-park', 'local', ?, 0)`,
  ).run(id, name, role, age, gender);
}

try {
  // Every seeded NPC has a clear gender and no first name is shared by both genders.
  const allSeeds = [...NPCS, ...EXTRA_NPCS];
  assert.ok(allSeeds.length >= 100, "the city seeds a full cast");
  const seenFirst = new Set<string>();
  for (const seed of allSeeds) {
    const known = genderForNpcName(seed.name);
    assert.ok(known === "male" || known === "female", `NPC ${seed.id} (${seed.name}) is logged as male or female`);
    const first = seed.name.trim().split(/\s+/)[0].toLowerCase();
    assert.equal(isUnisexName(first), false, `NPC ${seed.id} first name is not unisex`);
    if (known === "female") seenFirst.add(first);
  }
  for (const first of seenFirst) {
    assert.equal(genderForNpcName(first), "female", `female first name ${first} is not also male`);
  }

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
    assert.ok(["tufts", "curls", "afro", "puffs", "pigtails", "braids", "dreads"].includes(toddler.hairStyle), "toddler hairstyle is a child style");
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
  assert.notEqual(teen.outfit.pattern, "ankara", "teen does not wear native print");
  const gTeen = portraitGeometryFor(teen);
  assert.ok(gTeen.eyeH / gTeen.rx > gAdult.eyeH / gAdult.rx, "teen eyes are larger than adult eyes");
  assert.ok(gTeen.irisRatio > gAdult.irisRatio, "teen irises are larger than adult irises");

  // 6. Elderly: grey hair, visible age lines and native print only.
  assert.equal(elder.ageGroup, "elderly");
  assert.equal(elder.hair.grey, true, "elderly hair is grey or white");
  assert.equal(elder.outfit.pattern, "ankara", "elderly wear native print");
  assert.equal(elder.outfitType, "kaftan", "elderly man wears native wear");
  const elderWoman = traitsFor("seed-old-w", "npc-old-w", "Grace Adebayo", 72, "female", "Resident");
  assert.equal(elderWoman.outfit.pattern, "ankara", "elderly woman wears native print");
  assert.ok(["kaftan", "dress"].includes(elderWoman.outfitType));
  const elderSvg = renderPortrait(elder);
  assert.match(elderSvg, /data-age-group="elderly"/);
  assert.match(elderSvg, /data-look="kaftan:ankara:/);

  // 6b. Clothing follows age and work.
  const youngOfficeMan = traitsFor("seed-office-m", "npc-office-m", "David Bello", 29, "male", "Financial Analyst, Metropolitan Finance House");
  const youngOfficeWoman = traitsFor("seed-office-w", "npc-office-w", "Rachel Okafor", 29, "female", "HR Officer, Corporate Square");
  assert.equal(workKindFor("Financial Analyst, Metropolitan Finance House"), "office");
  assert.equal(workKindFor("Hair stylist"), "other");
  assert.equal(youngOfficeMan.outfitType, "suit", "young male office worker wears a suit");
  assert.equal(youngOfficeWoman.outfitType, "suit", "young female office worker wears a suit");
  assert.notEqual(youngOfficeMan.outfit.pattern, "ankara", "young office worker has no native print");
  const youngCasualWoman = traitsFor("seed-casual-w", "npc-casual-w", "Joy Alade", 27, "female", "Hair stylist");
  const youngCasualMan = traitsFor("seed-casual-m", "npc-casual-m", "Emeka Obi", 27, "male", "Barber and lounge regular");
  for (const casual of [youngCasualWoman, youngCasualMan]) {
    assert.notEqual(casual.outfitType, "suit", "young non-office worker wears casual clothes");
    assert.notEqual(casual.outfit.pattern, "ankara", "young casual wear has no native print");
  }
  assert.ok(["tee", "blouse", "dress", "hoodie"].includes(youngCasualWoman.outfitType));
  assert.ok(["tee", "hoodie", "shirt"].includes(youngCasualMan.outfitType));
  const childWoman = traitsFor("seed-child-w", "npc-child-w", "Ada Bello", 8, "female", "Child");
  const childMan = traitsFor("seed-child-m", "npc-child-m", "Samuel Bello", 8, "male", "Child");
  assert.equal(childWoman.outfit.pattern, "plain", "child girl wears plain or pleated clothes");
  assert.equal(childMan.outfit.pattern, "plain", "child boy wears plain clothes");
  assert.ok(["dress", "pinafore", "tee"].includes(childWoman.outfitType));
  assert.ok(["tee", "shirt", "hoodie"].includes(childMan.outfitType));
  const toddlerDressed = traitsFor("seed-toddler-w", "npc-toddler-w", "Mary Bello", 2, "female", "Child");
  assert.equal(toddlerDressed.outfit.pattern, "plain", "toddler wears a simple plain outfit");
  const toddlerSvg = renderPortrait(toddlerDressed);
  assert.equal(/ankara/.test(toddlerSvg), false, "toddler has no native print");
  assert.notEqual(middleWomanPattern(), "ankara");
  function middleWomanPattern() {
    return traitsFor("seed-mid-w", "npc-mid-w", "Kemi Okonkwo", 45, "female", "Teacher, Unity Community Primary").outfit.pattern;
  }
  // 6c. Job uniforms: health, security, trades and kitchen work.
  const nurse = traitsFor("seed-nurse", "npc-nurse", "Grace Bello", 29, "female", "Nurse, Meridian General Hospital");
  const guard = traitsFor("seed-guard", "npc-guard", "Peter Okafor", 29, "male", "Security guard, Summit Centre");
  const mechanic = traitsFor("seed-mech", "npc-mech", "Emeka Obi", 34, "male", "Mechanic, Foundry Belt");
  const cook = traitsFor("seed-cook", "npc-cook", "Bisi Adeyemi", 28, "female", "Cook, Unity Hotel");
  assert.equal(nurse.workKind, "health");
  assert.equal(nurse.outfitType, "scrubs", "health staff wear scrubs");
  assert.equal(guard.workKind, "uniform");
  assert.equal(guard.outfitType, "uniform", "security staff wear a uniform");
  assert.equal(mechanic.workKind, "overalls");
  assert.equal(mechanic.outfitType, "overalls", "trades wear overalls");
  assert.equal(cook.workKind, "apron");
  assert.equal(cook.outfitType, "apron", "kitchen staff wear an apron");
  assert.equal(workKindFor("Patrol Officer, Metropolitan Police Station"), "uniform");
  assert.equal(workKindFor("Office cleaner, Civic Square"), "overalls");
  assert.equal(workKindFor("Teacher, Unity Community Primary"), "other");
  assert.match(renderPortrait(nurse), /data-work="health"/);
  assert.match(renderPortrait(guard), /data-work="uniform"/);
  assert.match(renderPortrait(mechanic), /data-work="overalls"/);
  assert.match(renderPortrait(cook), /data-work="apron"/);
  for (const worker of [nurse, guard, mechanic, cook]) {
    assert.notEqual(worker.outfit.pattern, "ankara", "work uniforms have no native print");
  }
  // The elderly keep native print, even with a job role.
  const oldNurse = traitsFor("seed-old-nurse", "npc-old-nurse", "Helen Okafor", 68, "female", "Nurse, Meridian General Hospital");
  assert.equal(oldNurse.outfit.pattern, "ankara", "elderly workers still wear native print");
  assert.ok(["kaftan", "dress"].includes(oldNurse.outfitType));

  const gElder = portraitGeometryFor(elder);
  assert.ok(gElder.eyeY > 0);
  // Forehead, crow's feet and smile lines add several strokes compared to a young face.
  assert.ok(
    (elderSvg.match(/stroke-width="1\.5"/g) ?? []).length >= 3,
    "elderly portrait contains age lines",
  );

  // 6d. Gender rules: grey hair is off under 50, facial hair is off for men
  // under 20 and for every woman, and every man of 20 and above has facial
  // hair. Head ties stay on women and caps stay on men.
  assert.equal(inferGender("Chief Emeka Obi", "female"), "male", "a known male name beats a stale stored gender");
  assert.equal(inferGender("Kemi Okonkwo", "male"), "female", "a known female name beats a stale stored gender");
  // Labels use the same rule as the portrait. An unnamed baby keeps the gender
  // saved at birth, so the label and the avatar always agree.
  assert.equal(genderForNpcRecord("Baby Bello", "female"), "female", "an unnamed baby girl keeps her stored gender");
  assert.equal(genderForNpcRecord("Baby Bello", "male"), "male", "an unnamed baby boy keeps his stored gender");
  assert.equal(genderForNpcRecord("Baby Bello", null), "male", "an unknown name without a stored gender falls back");
  assert.equal(genderForNpcRecord("Emeka Obi", "female"), "male", "a known male name beats a bad stored gender");
  for (let age = 0; age < 50; age++) {
    for (let i = 0; i < 6; i++) {
      const t = traitsFor(`grey-check-${age}-${i}`, `grey-${age}-${i}`, i % 2 ? "Amara Okafor" : "David Bello", age, i % 2 ? "female" : "male");
      assert.equal(t.hair.grey, false, `age ${age} has no grey hair`);
    }
  }
  for (let age = 50; age <= 100; age += 5) {
    const t = traitsFor(`grey-check-${age}`, `grey-${age}`, "David Bello", age, "male");
    assert.equal(t.hair.grey, true, `age ${age} has grey hair`);
  }
  for (let age = 0; age < 20; age++) {
    for (let i = 0; i < 8; i++) {
      const t = traitsFor(`beard-young-${age}-${i}`, `beard-young-${age}-${i}`, "David Bello", age, "male");
      assert.equal(t.facialHair, "none", `man aged ${age} has no facial hair`);
    }
  }
  for (let age = 20; age <= 100; age += 4) {
    for (let i = 0; i < 5; i++) {
      const t = traitsFor(`beard-grown-${age}-${i}`, `beard-grown-${age}-${i}`, "David Bello", age, "male");
      assert.ok(["moustache", "goatee", "full"].includes(t.facialHair), `man aged ${age} has facial hair`);
    }
  }
  for (let age = 1; age <= 100; age += 3) {
    for (let i = 0; i < 5; i++) {
      const name = i % 3 === 0 ? "Adaeze Okafor" : "Amara Okafor";
      const t = traitsFor(`woman-check-${age}-${i}`, `woman-${age}-${i}`, name, age, "female");
      assert.equal(t.facialHair, "none", `woman aged ${age} never has facial hair`);
      assert.notEqual(t.headwear, "cap", `woman aged ${age} never wears a cap`);
    }
  }
  for (let age = 2; age <= 100; age += 3) {
    const t = traitsFor(`man-headwear-${age}`, `man-headwear-${age}`, "David Bello", age, "male");
    assert.notEqual(t.headwear, "gele", `man aged ${age} never wears a gele`);
  }

  // 6e. Every date place has its own existing scene image.
  const seenScenes = new Set<string>();
  for (const place of DATE_PLACES) {
    const scene = DATE_SCENE[place.id];
    assert.ok(scene, `date place ${place.id} has a scene image`);
    assert.equal(seenScenes.has(scene), false, `date place ${place.id} uses its own scene image`);
    seenScenes.add(scene);
    for (const dir of ["public/story-scenes", "dist/story-scenes"]) {
      if (dir === "dist/story-scenes" && !existsSync(resolve(dir))) continue;
      const file = resolve(dir, scene.replace(/^\/story-scenes\//, "").replace(/\?.*$/, ""));
      assert.ok(existsSync(file), `${scene} exists in ${dir}`);
      const text = readFileSync(file, "utf8");
      const body = text.split("</defs>").pop() ?? "";
      assert.ok(/<(rect|path|circle|ellipse)\b/.test(body), `${scene} has drawing content in ${dir}`);
      assert.equal(/ d="[0-9 ]+"/.test(text), false, `${scene} has no malformed path data in ${dir}`);
    }
  }
  assert.equal(DATE_PLACES.length, 10, "all ten date places are listed");
  assert.equal(seenScenes.size, DATE_PLACES.length, "each date place has a different scene file");
  // Date nights are a type of hangout. Boat ride is a hangout, not a date night.
  for (const place of DATE_PLACES) {
    assert.ok(place.kind === "date" || place.kind === "hangout", `place ${place.id} has a kind`);
    assert.match(DATE_SCENE[place.id], /\?v=[0-9a-f]{10}$/, `place ${place.id} scene URL has a content version`);
  }
  const boat = DATE_PLACES.find((p) => p.id === "boat");
  assert.ok(boat, "the boat ride is listed");
  assert.equal(boat!.kind, "hangout", "the boat ride is a hangout");
  assert.equal(datePlaceLabel(boat!), "Hangout", "the boat ride is labeled Hangout");
  for (const place of DATE_PLACES.filter((p) => p.id !== "boat")) {
    assert.equal(place.kind, "date", `place ${place.id} is a date night`);
    assert.equal(datePlaceLabel(place), "Date night", `place ${place.id} is labeled Date night`);
  }
  assert.match(storySceneUrl("date-boat", "player-x", "npc-kemi"), /&v=[0-9a-f]{10}&npc=npc-kemi$/, "story scene URL carries the art version");

  // 6f. Each wedding venue, honeymoon trip, divorce and closure has its own image.
  const sceneDirs = ["public/story-scenes", "dist/story-scenes"].filter((d) => d === "public/story-scenes" || existsSync(resolve(d)));
  const checkSceneFile = (file: string, label: string) => {
    for (const dir of sceneDirs) {
      const full = resolve(dir, file);
      assert.ok(existsSync(full), `${label} scene ${file} exists in ${dir}`);
      const text = readFileSync(full, "utf8");
      const body = text.split("</defs>").pop() ?? "";
      assert.ok(/<(rect|path|circle|ellipse)\b/.test(body), `${label} scene ${file} has drawing content in ${dir}`);
      assert.equal(/ d="[0-9 ]+"/.test(text), false, `${label} scene ${file} has no malformed path data in ${dir}`);
    }
  };
  const storySceneFiles = new Set<string>();
  for (const venue of WEDDING_VENUES) {
    const file = `wedding-${venue.id}.svg`;
    assert.equal(storySceneFiles.has(file), false, `wedding venue ${venue.id} uses its own scene file`);
    storySceneFiles.add(file);
    checkSceneFile(file, `wedding venue ${venue.id}`);
  }
  for (const trip of HONEYMOONS) {
    const file = `honeymoon-${trip.id}.svg`;
    assert.equal(storySceneFiles.has(file), false, `honeymoon trip ${trip.id} uses its own scene file`);
    storySceneFiles.add(file);
    checkSceneFile(file, `honeymoon trip ${trip.id}`);
  }
  for (const file of ["divorce-talk.svg", "closure-talk.svg"]) {
    assert.equal(storySceneFiles.has(file), false, `${file} is distinct from all other story scenes`);
    storySceneFiles.add(file);
    checkSceneFile(file, file.replace(/\.svg$/, ""));
  }
  assert.equal(WEDDING_VENUES.length, 3, "all three wedding venues are listed");
  assert.equal(HONEYMOONS.length, 3, "all three honeymoon trips are listed");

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
    const t = traitsFor(`sample-seed-${i}`, `sample-${i}`, `Person ${i}`, 20 + (i % 40), i % 2 ? "female" : "male", i % 3 === 0 ? "Officer" : "Trader");
    const svg = renderPortrait(t);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="35 18 170 170"/);
    assert.match(svg, /<\/svg>$/);
    if (t.ageGroup !== "elderly") assert.notEqual(t.outfit.pattern, "ankara", "only the elderly wear native print");
    if (t.ageGroup === "young" && t.workKind === "office") assert.equal(t.outfitType, "suit");
    seen.add(svg);
  }
  assert.equal(seen.size, 500, "500 NPCs produce 500 unique portraits");

  // 8. Persistence: seed saved once, stable across calls, updates and age change.
  addNpc("npc-pa", "Kunlun Adrien", 31, "male", "Head of Human Resources");
  addNpc("npc-pf", "Amara Okafor", 29, "female", "Teacher");
  addNpc("npc-mt", "Tunde Bello", 2, "male");
  addNpc("npc-ft", "Ada Bello", 1, "female");
  addNpc("npc-teen", "Ngozi Agu", 15, "female");
  addNpc("npc-old", "Pa Adebayo", 72, "male");
  addNpc("npc-baby", "Baby Bello", 0, "female");

  const first = portraitForNpc("npc-pa");
  assert.ok(first, "portrait exists for a stored NPC");
  assert.match(first!.svg, /data-npc="npc-pa"/);
  assert.match(first!.svg, /data-look="suit:/, "stored office worker wears a suit");
  assert.match(first!.svg, /data-work="office"/);
  const seedRow = db.prepare("SELECT portrait_seed FROM npcs WHERE id = 'npc-pa'").get() as { portrait_seed: string };
  assert.ok(seedRow.portrait_seed && seedRow.portrait_seed.length > 4, "portrait seed is stored on the NPC row");
  const second = portraitForNpc("npc-pa");
  assert.equal(second!.svg, first!.svg, "same NPC gets the same portrait on every call");
  assert.equal(second!.etag, first!.etag, "same NPC keeps a stable cache tag");

  db.prepare("UPDATE npcs SET name = ?, role = ?, bio = ? WHERE id = 'npc-pa'").run("Kunlun A. Adrien", "Senior Manager, Platforms", "New bio.");
  const afterEdit = portraitForNpc("npc-pa");
  assert.equal(afterEdit!.svg, first!.svg, "updating NPC details inside the same work band does not change the portrait");
  const seedAfterEdit = db.prepare("SELECT portrait_seed FROM npcs WHERE id = 'npc-pa'").get() as { portrait_seed: string };
  assert.equal(seedAfterEdit.portrait_seed, seedRow.portrait_seed, "seed survives NPC updates");
  db.prepare("UPDATE npcs SET role = 'Hair stylist' WHERE id = 'npc-pa'").run();
  const afterRole = portraitForNpc("npc-pa");
  assert.match(afterRole!.svg, /data-work="other"/, "a change to a non-office job changes the work wear");
  assert.notEqual(afterRole!.svg, first!.svg, "work wear follows the job");
  db.prepare("UPDATE npcs SET role = 'Head of Human Resources' WHERE id = 'npc-pa'").run();

  db.prepare("UPDATE npcs SET age = 70 WHERE id = 'npc-pa'").run();
  const afterAge = portraitForNpc("npc-pa");
  assert.match(afterAge!.svg, /data-age-group="elderly"/, "ageing moves the portrait to the elderly group");
  assert.match(afterAge!.svg, /data-gender="male"/, "ageing keeps the same gender");
  assert.notEqual(afterAge!.svg, first!.svg, "portrait changes when the age category changes");

  // Newborn NPCs get toddler portraits.
  const baby = portraitForNpc("npc-baby");
  assert.match(baby!.svg, /data-age-group="toddler"/, "newborn NPC gets a toddler portrait");
  assert.match(baby!.svg, /data-gender="female"/, "an unnamed baby girl gets a girl portrait");
  assert.equal(portraitForNpc("npc-does-not-exist"), null, "unknown NPC has no portrait");

  // 9. Player avatar follows the features picked at character creation.
  db.prepare(
    "INSERT INTO players (id, player_key, display_name, created_at) VALUES ('player-p1', 'player-key-p1-1234', 'P1', '2026-01-01T00:00:00.000Z')",
  ).run();
  db.prepare(
    `INSERT INTO saves (id, player_id, world_id, now, day, objective, settings, save_version)
     VALUES ('save-p1', 'player-p1', 'world-1', '2026-01-05T08:00:00.000Z', 1, 'Grow.', '{}', 1)`,
  ).run();
  db.prepare(
    `INSERT INTO characters (id, player_id, first_name, surname, age, background, personality, start_path, face, skin_tone, hair, attire, gender,
       intelligence, communication, leadership, negotiation, creativity, networking, discipline, professionalism, location_id, xp, birth_year)
     VALUES ('char-p1', 'player-p1', 'Tunde', 'Bello', 29, 'bg', 'pers', 'path', 'Angular', 'light', 'Fade', 'Creative', 'male',
       10, 10, 10, 10, 10, 10, 10, 10, 'ogene-villa', 0, 1997)`,
  ).run();
  const look = { face: "Angular", skinTone: "light", hair: "Fade", attire: "Creative", gender: "male", name: "Tunde Bello", age: 29, seed: "look-seed", id: "char-p1" };
  const lookTraits = playerTraitsFor(look);
  assert.equal(lookTraits.skinIndex, 4, "skin tone pick sets the skin palette");
  assert.equal(lookTraits.faceShape, 1, "face preset sets the face shape");
  assert.equal(lookTraits.hairStyle, "fade", "hair pick sets the hairstyle");
  assert.equal(lookTraits.outfitType, "kaftan", "attire pick sets the clothing");
  assert.equal(lookTraits.outfit.label, "ochre", "attire pick sets the outfit colours");
  assert.equal(lookTraits.headwear, "none", "player avatar has no random headwear");
  assert.ok(["moustache", "goatee", "full"].includes(lookTraits.facialHair), "a male player aged 20 or more has facial hair");
  for (let age = 0; age < 20; age++) {
    const young = playerTraitsFor({ face: "Angular", skinTone: "light", hair: "Fade", attire: "Creative", gender: "male", name: "Tunde Bello", age, seed: "look-young", id: "char-young" });
    assert.equal(young.facialHair, "none", `a male player aged ${age} has no facial hair`);
  }
  for (let age = 20; age <= 90; age += 5) {
    const grown = playerTraitsFor({ face: "Angular", skinTone: "light", hair: "Fade", attire: "Creative", gender: "male", name: "Tunde Bello", age, seed: "look-grown", id: "char-grown" });
    assert.ok(["moustache", "goatee", "full"].includes(grown.facialHair), `a male player aged ${age} has facial hair`);
  }
  const womanPlayer = playerTraitsFor({ face: "Soft", skinTone: "deep", hair: "Braids", attire: "Smart casual", gender: "female", name: "Tola Bello", age: 29, seed: "look-woman", id: "char-woman" });
  assert.equal(womanPlayer.facialHair, "none", "a female player never has facial hair");

  const playerFirst = portraitForPlayer("player-p1");
  assert.ok(playerFirst, "portrait exists for a stored player");
  assert.match(playerFirst!.svg, /data-gender="male"/);
  assert.match(playerFirst!.svg, /data-age-group="young"/);
  const playerSeed = db.prepare("SELECT portrait_seed FROM characters WHERE id = 'char-p1'").get() as { portrait_seed: string };
  assert.ok(playerSeed.portrait_seed && playerSeed.portrait_seed.length > 4, "player portrait seed is stored once");
  assert.equal(portraitForPlayer("player-p1")!.svg, playerFirst!.svg, "same player gets the same portrait on every call");
  db.prepare("UPDATE characters SET surname = 'Bello-Ojo' WHERE id = 'char-p1'").run();
  assert.equal(portraitForPlayer("player-p1")!.svg, playerFirst!.svg, "editing the name field does not change the player portrait");
  db.prepare("UPDATE characters SET hair = 'Braids' WHERE id = 'char-p1'").run();
  const playerNewHair = portraitForPlayer("player-p1")!;
  assert.notEqual(playerNewHair.svg, playerFirst!.svg, "changing a picked feature updates the player portrait");
  assert.equal(
    (db.prepare("SELECT portrait_seed FROM characters WHERE id = 'char-p1'").get() as { portrait_seed: string }).portrait_seed,
    playerSeed.portrait_seed,
    "changing a pick keeps the stored portrait seed",
  );
  db.prepare("UPDATE characters SET hair = 'Fade', birth_year = 1955 WHERE id = 'char-p1'").run();
  const playerOld = portraitForPlayer("player-p1")!;
  assert.match(playerOld.svg, /data-age-group="elderly"/, "player ages into the elderly group");
  assert.match(playerOld.svg, /data-gender="male"/, "player ageing keeps gender");
  assert.equal(portraitForPlayer("player-does-not-exist"), null, "unknown player has no portrait");

  // 9b. Editing picks in Profile changes the saved look and bumps the version.
  const beforeVersion = Number((db.prepare("SELECT portrait_version FROM characters WHERE id = 'char-p1'").get() as { portrait_version: number }).portrait_version);
  const beforeEdit = portraitForPlayer("player-p1")!.svg;
  updateCharacterLook("player-p1", { face: "Soft", skinTone: "deep", hair: "Braids", attire: "Smart casual", gender: "female" });
  const savedLook = db.prepare("SELECT skin_tone, hair, gender FROM characters WHERE player_id = 'player-p1'").get() as { skin_tone: string; hair: string; gender: string };
  assert.equal(savedLook.skin_tone, "deep", "look edit stores the skin tone in the skin tone column");
  assert.equal(savedLook.hair, "Braids", "look edit stores the hair in the hair column");
  assert.equal(savedLook.gender, "female", "look edit stores the selected gender");
  const afterEdit2 = portraitForPlayer("player-p1")!;
  assert.notEqual(afterEdit2.svg, beforeEdit, "saved appearance edit updates the portrait");
  assert.match(afterEdit2.svg, /data-gender="female"/);
  assert.equal(
    Number((db.prepare("SELECT portrait_version FROM characters WHERE id = 'char-p1'").get() as { portrait_version: number }).portrait_version),
    beforeVersion + 1,
    "appearance edit bumps the portrait version for cache refresh",
  );
  assert.throws(() => updateCharacterLook("player-p1", { face: "Triangle", skinTone: "deep", hair: "Braids", attire: "Smart casual", gender: "female" }));

  // 9c. Newborn children inherit skin tone, face shape and hair family from parents.
  addNpc("npc-mum", "Rachel Bello", 30, "female", "Teacher");
  addNpc("npc-dad", "David Bello", 32, "male", "Banker");
  assert.ok(portraitForNpc("npc-mum") && portraitForNpc("npc-dad"));
  const mumTraits = traitsFor(
    (db.prepare("SELECT portrait_seed FROM npcs WHERE id = 'npc-mum'").get() as { portrait_seed: string }).portrait_seed,
    "npc-mum",
    "Rachel Bello",
    30,
    "female",
    "Teacher",
  );
  const dadTraits = traitsFor(
    (db.prepare("SELECT portrait_seed FROM npcs WHERE id = 'npc-dad'").get() as { portrait_seed: string }).portrait_seed,
    "npc-dad",
    "David Bello",
    32,
    "male",
    "Banker",
  );
  const childSeed = inheritedChildSeed(["npc-mum", "npc-dad"], null, "npc-child-test-1");
  assert.ok(childSeed, "newborn gets an inherited look seed");
  const babyTraits = traitsFor(childSeed!, "npc-child-test-1", "Baby Bello", 0, "female", "Baby");
  assert.equal(
    babyTraits.skinIndex,
    Math.round((mumTraits.skinIndex + dadTraits.skinIndex) / 2),
    "baby skin tone comes from the parents",
  );
  assert.ok(
    [mumTraits.faceShape, dadTraits.faceShape].includes(babyTraits.faceShape),
    "baby face shape comes from a parent",
  );
  assert.ok(
    [mumTraits.hair.color, dadTraits.hair.color].includes(babyTraits.hair.color),
    "baby hair colour comes from a parent",
  );
  assert.equal(inheritedChildSeed(["npc-missing"], null, "salt"), null, "unknown parents give no seed");

  // Preview follows the unsaved picks and changes when a pick changes.
  const previewA = portraitPreview({ name: "New Player", age: 27, gender: "female", face: "Soft", skinTone: "deep", hair: "Braids", attire: "Business formal" });
  const previewB = portraitPreview({ name: "New Player", age: 27, gender: "female", face: "Long", skinTone: "fair", hair: "Locs", attire: "Smart casual" });
  assert.match(previewA.svg, /data-gender="female"/);
  assert.notEqual(previewA.svg, previewB.svg, "preview changes when the creation picks change");

  console.log("Portrait checks passed.");
} finally {
  try {
    db.close();
  } catch {
    // already closed
  }
  rmSync(dir, { recursive: true, force: true });
}
