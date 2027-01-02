// Illustrated NPC portrait engine.
// Every portrait is a deterministic vector illustration drawn from the NPC's
// saved identity seed plus their current age and gender. The same NPC always
// gets the same face, hair and clothing. No external image service is called.
import { db } from "./db.ts";
import { genderForNpcName } from "./npcGender.ts";

/** Bump when the illustration style or crop changes so cache tags refresh. */
const PORTRAIT_STYLE = 6;

export type PortraitAgeGroup = "toddler" | "child" | "adolescent" | "young" | "middle" | "elderly";
export type PortraitGender = "male" | "female";

const OUT = "#2a1c15";

export function ageGroupFor(age: number): PortraitAgeGroup {
  const a = Number.isFinite(age) && age >= 0 ? age : 25;
  if (a <= 3) return "toddler";
  if (a <= 12) return "child";
  if (a <= 19) return "adolescent";
  if (a <= 35) return "young";
  if (a <= 59) return "middle";
  return "elderly";
}

export function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function inferGender(name: string, stored?: string | null, preferStored = false): PortraitGender {
  const s = String(stored ?? "").trim().toLowerCase();
  const storedGender = s === "female" || s === "f" ? "female" : s === "male" || s === "m" ? "male" : null;
  // A player's own gender pick always wins. For an NPC, the explicit name
  // table wins over a stale stored value: a man named Emeka stays a man and a
  // woman never turns into a man through old data.
  if (preferStored && storedGender) return storedGender;
  const known = genderForNpcName(name);
  if (known) return known;
  if (storedGender) return storedGender;
  const first = String(name ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (first.endsWith("a") && first.length > 3) return "female";
  return "male";
}

const SKINS = [
  { base: "#593724", shade: "#3f2518", light: "#7a4f36", cheek: "#8c4a3a" },
  { base: "#6c432d", shade: "#4e2e1e", light: "#8b5c3f", cheek: "#9d5b47" },
  { base: "#7f5136", shade: "#5d3925", light: "#9e6c4b", cheek: "#af6b52" },
  { base: "#925f3e", shade: "#6e442b", light: "#b07e5a", cheek: "#bd7d62" },
  { base: "#a46e4a", shade: "#7f5236", light: "#c28f69", cheek: "#c98e70" },
  { base: "#b57d57", shade: "#8d5d3e", light: "#d09c76", cheek: "#d49c7e" },
];

const HAIR_DARK = [
  { color: "#1b1411", shade: "#120d0b", hi: "#3b2c24" },
  { color: "#251a14", shade: "#180f0c", hi: "#473226" },
  { color: "#30201a", shade: "#20140f", hi: "#523a2b" },
  { color: "#211712", shade: "#150e0b", hi: "#3f2e24" },
];

const HAIR_GREY = [
  { color: "#d7d2c8", shade: "#b3ada3", hi: "#f2eee7" },
  { color: "#c2bbb0", shade: "#9c958a", hi: "#e2ddd4" },
  { color: "#eae6de", shade: "#c8c2b8", hi: "#ffffff" },
];

const EYE_COLORS = ["#3a2416", "#2e1c11", "#4a2c17", "#24150d"];

const OUTFITS = [
  { label: "teal", primary: "#1f6f78", secondary: "#134b52", accent: "#e8c170", pattern: "plain" },
  { label: "mustard", primary: "#c98a2b", secondary: "#96631a", accent: "#4a2f14", pattern: "plain" },
  { label: "terracotta", primary: "#b5533c", secondary: "#863b2a", accent: "#f0c9a4", pattern: "dots" },
  { label: "cobalt", primary: "#2d4f8f", secondary: "#1e3868", accent: "#e9e2d0", pattern: "stripes" },
  { label: "forest", primary: "#3e6b4a", secondary: "#2a4d35", accent: "#ead9b5", pattern: "plain" },
  { label: "plum", primary: "#6d3d63", secondary: "#4d2a46", accent: "#f0c9d6", pattern: "dots" },
  { label: "coral", primary: "#d76a5a", secondary: "#a84a3d", accent: "#fdf0e2", pattern: "plain" },
  { label: "ochre", primary: "#b77a35", secondary: "#8a5822", accent: "#3a2414", pattern: "ankara" },
  { label: "sage", primary: "#7b9470", secondary: "#5a7151", accent: "#f1ead8", pattern: "plain" },
  { label: "wine", primary: "#7a2e40", secondary: "#571f2d", accent: "#e9cfa9", pattern: "stripes" },
  { label: "navy", primary: "#27364f", secondary: "#1a2538", accent: "#d9c08c", pattern: "plain" },
  { label: "cream", primary: "#e6d9c0", secondary: "#c7b592", accent: "#5b4632", pattern: "ankara" },
  { label: "sky", primary: "#4f83a8", secondary: "#376484", accent: "#eef3f5", pattern: "stripes" },
  { label: "rust", primary: "#9c4d2b", secondary: "#74371d", accent: "#f0d2a8", pattern: "dots" },
  // Native print for the elderly only.
  { label: "indigo", primary: "#3b3f8f", secondary: "#282c68", accent: "#e8c170", pattern: "ankara" },
  { label: "emerald", primary: "#1f6f4a", secondary: "#145036", accent: "#f0c9a4", pattern: "ankara" },
  // Office suits for young office workers.
  { label: "charcoal", primary: "#3a3d45", secondary: "#26282e", accent: "#d9c08c", pattern: "plain" },
  // Work uniforms.
  { label: "scrub", primary: "#2f8f83", secondary: "#1f675e", accent: "#f4f8f6", pattern: "plain" },
  { label: "scrub", primary: "#4a7fa8", secondary: "#335f82", accent: "#f4f8f6", pattern: "plain" },
  { label: "khaki", primary: "#8c7a4b", secondary: "#665838", accent: "#2a1c15", pattern: "plain" },
  { label: "khaki", primary: "#3d4f66", secondary: "#283549", accent: "#e8c170", pattern: "plain" },
  { label: "denim", primary: "#3f5e86", secondary: "#2a415f", accent: "#e8c170", pattern: "plain" },
  { label: "denim", primary: "#5b6f83", secondary: "#3d4e60", accent: "#e8c170", pattern: "plain" },
  { label: "apron", primary: "#4a6a86", secondary: "#2f4a63", accent: "#f4efe4", pattern: "plain" },
  { label: "apron", primary: "#3e6b4a", secondary: "#2a4d35", accent: "#f4efe4", pattern: "plain" },
];

const NATIVE_OUTFITS = OUTFITS.filter((o) => o.pattern === "ankara");
const SUIT_OUTFITS = OUTFITS.filter((o) => o.label === "navy" || o.label === "charcoal");
const SOFT_OUTFITS = OUTFITS.filter((o) => ["coral", "mustard", "sage", "teal"].includes(o.label));
const CHILD_OUTFITS = OUTFITS.filter((o) => ["teal", "mustard", "forest", "coral", "sage"].includes(o.label));
const DAY_OUTFITS = OUTFITS.filter(
  (o) => o.pattern !== "ankara" && !["charcoal", "scrub", "khaki", "denim", "apron"].includes(o.label),
);
const SCRUB_OUTFITS = OUTFITS.filter((o) => o.label === "scrub");
const UNIFORM_OUTFITS = OUTFITS.filter((o) => o.label === "khaki");
const OVERALL_OUTFITS = OUTFITS.filter((o) => o.label === "denim");
const APRON_OUTFITS = OUTFITS.filter((o) => o.label === "apron");

export type WorkKind = "office" | "health" | "uniform" | "overalls" | "apron" | "other";

const WORK_WEAR: [WorkKind, RegExp][] = [
  ["health", /(nurse|midwife|matron|doctor|physician|pharmac|dentist|surgeon|paramedic|therapist|counsellor|caregiver|veterinar|lab technician)/i],
  ["uniform", /(security|guard|police|patrol|sergeant|soldier|military|driver|pilot|firefighter|messenger|courier)/i],
  ["overalls", /(mechanic|welder|sanitation|cleaner|laundry|warehouse|loader|labour|laborer|porter|maintenance|tailor|seamstress|print shop|factory|workshop|artisan|carpenter|plumber|electrician|gardener|farmer|worker)/i],
  ["apron", /(chef|cook|baker|butcher|cafeteria|kitchen|waiter|waitress|barista|restaurant|food vendor|kiosk vendor|water seller|caterer)/i],
];

/** Job wear: office suits, health scrubs, uniforms, overalls, aprons or casual clothes. */
export function workKindFor(role?: string | null): WorkKind {
  const text = String(role ?? "");
  for (const [kind, pattern] of WORK_WEAR) {
    if (pattern.test(text)) return kind;
  }
  return /(officer|manager|analyst|banker|consultant|chairman|director|head|human resources|\bhr\b|finance|accountant|compliance|administrator|\badmin\b|lawyer|lecturer|software|developer|engineer|executive|clerk|registrar|secretary|receptionist|supervisor|coordinator|auditor|treasurer)/i.test(text)
    ? "office"
    : "other";
}

const BACKDROPS = [
  ["#e8ddcc", "#c9bba4"],
  ["#d9e4dc", "#b4c7ba"],
  ["#e3dced", "#c2b6d4"],
  ["#f0dcd2", "#dab3a3"],
  ["#d6e1ec", "#afc3d7"],
  ["#ede6cf", "#d1c49b"],
  ["#e8d8dc", "#cdadb5"],
  ["#d9e8e4", "#b0cec6"],
  ["#e4e0d2", "#c6c0a5"],
  ["#f1e2c8", "#d9be90"],
];

const HEADWRAP_COLORS = ["#c98a2b", "#2d7a85", "#b5533c", "#6d3d63", "#3e6b4a", "#d9c08c"];

export interface PortraitTraits {
  id: string;
  seed: string;
  name: string;
  age: number;
  ageGroup: PortraitAgeGroup;
  gender: PortraitGender;
  skin: (typeof SKINS)[number];
  skinIndex: number;
  hair: { color: string; shade: string; hi: string; grey: boolean };
  hairStyle: string;
  headwrapColor: string;
  faceShape: number;
  eyeShape: number;
  eyeColor: string;
  browShape: number;
  noseShape: number;
  mouthShape: number;
  gaze: number;
  outfit: (typeof OUTFITS)[number];
  outfitType: string;
  workKind: WorkKind;
  glasses: "none" | "round" | "rect";
  facialHair: "none" | "moustache" | "goatee" | "full";
  headwear: "none" | "cap" | "gele";
  earrings: boolean;
  necklace: boolean;
  mark: "none" | "mole" | "freckles";
  bg: string[];
  bgRoll: number;
}

const MALE_HAIR: Record<PortraitAgeGroup, string[]> = {
  toddler: ["tufts", "curls", "afro"],
  child: ["curls", "fade", "afro", "lowCut"],
  adolescent: ["curls", "fade", "afro", "sidePart", "lowCut"],
  young: ["fade", "curls", "afro", "sidePart", "lowCut", "dreads"],
  middle: ["fade", "curls", "afro", "sidePart", "lowCut", "bald"],
  elderly: ["bald", "lowCut", "afro", "sidePart", "shortCurls"],
};

const FEMALE_HAIR: Record<PortraitAgeGroup, string[]> = {
  toddler: ["puffs", "braids"],
  child: ["puffs", "braids", "dreads"],
  adolescent: ["braids", "dreads", "puffs"],
  young: ["braids", "dreads", "puffs"],
  middle: ["braids", "dreads", "puffs"],
  elderly: ["braids", "dreads", "puffs"],
};

function outfitTypeFor(group: PortraitAgeGroup, gender: PortraitGender, workKind: WorkKind, roll: number): string {
  const pick = (list: string[]) => list[roll % list.length];
  if (group === "toddler") return pick(["onesie", "romper"]);
  if (group === "child") return gender === "female" ? pick(["dress", "pinafore", "tee"]) : pick(["tee", "shirt", "hoodie"]);
  if (group === "adolescent") return gender === "female" ? pick(["tee", "blouse", "dress", "hoodie"]) : pick(["tee", "hoodie", "shirt"]);
  // The elderly wear native print only, whatever their job.
  if (group === "elderly") return gender === "female" ? pick(["kaftan", "dress"]) : "kaftan";
  // Work wear for working adults.
  if (workKind === "health") return "scrubs";
  if (workKind === "uniform") return "uniform";
  if (workKind === "overalls") return "overalls";
  if (workKind === "apron") return "apron";
  if (group === "young") {
    if (workKind === "office") return "suit";
    return gender === "female" ? pick(["tee", "blouse", "dress", "hoodie"]) : pick(["tee", "hoodie", "shirt"]);
  }
  if (group === "middle") {
    if (workKind === "office") return gender === "female" ? pick(["suit", "blouse", "dress"]) : pick(["suit", "shirt"]);
    return gender === "female" ? pick(["blouse", "dress", "tee"]) : pick(["shirt", "cardigan", "tee"]);
  }
  return gender === "female" ? pick(["blouse", "dress", "tee"]) : pick(["shirt", "cardigan", "tee"]);
}

function outfitFor(group: PortraitAgeGroup, workKind: WorkKind, roll: number) {
  if (group === "elderly") return NATIVE_OUTFITS[roll % NATIVE_OUTFITS.length];
  if (group === "toddler") return SOFT_OUTFITS[roll % SOFT_OUTFITS.length];
  if (group === "child") return CHILD_OUTFITS[roll % CHILD_OUTFITS.length];
  if (workKind === "health") return SCRUB_OUTFITS[roll % SCRUB_OUTFITS.length];
  if (workKind === "uniform") return UNIFORM_OUTFITS[roll % UNIFORM_OUTFITS.length];
  if (workKind === "overalls") return OVERALL_OUTFITS[roll % OVERALL_OUTFITS.length];
  if (workKind === "apron") return APRON_OUTFITS[roll % APRON_OUTFITS.length];
  if (group === "young" && workKind === "office") return SUIT_OUTFITS[roll % SUIT_OUTFITS.length];
  return DAY_OUTFITS[roll % DAY_OUTFITS.length];
}

export function traitsFor(
  seed: string,
  id: string,
  name: string,
  rawAge: number,
  rawGender?: string | null,
  role?: string | null,
  preferStoredGender = false,
): PortraitTraits {
  const age = Math.max(0, Math.min(110, Number.isFinite(rawAge) && rawAge >= 0 ? Math.round(rawAge) : 25));
  const ageGroup = ageGroupFor(age);
  const gender = inferGender(name, rawGender, preferStoredGender);
  const workKind = workKindFor(role);
  const rng = mulberry32(hashText(seed || id || name));
  const rolls = Array.from({ length: 20 }, () => rng());
  let skinIndex = Math.floor(rolls[0] * SKINS.length);
  const faceShape = Math.floor(rolls[1] * 4);
  const eyeShape = Math.floor(rolls[2] * 3);
  const browShape = Math.floor(rolls[3] * 3);
  const noseShape = Math.floor(rolls[4] * 4);
  const mouthShape = Math.floor(rolls[5] * 4);
  const gaze = (rolls[6] * 2 - 1) * 0.8;
  const hairRoll = Math.floor(rolls[7] * 1000);
  const outfitRoll = Math.floor(rolls[8] * 1000);
  const bgRoll = Math.floor(rolls[9] * BACKDROPS.length);
  const styleRoll = Math.floor(rolls[10] * 1000);
  const glassesRoll = rolls[11];
  const beardRoll = rolls[12];
  const extraRoll = rolls[13];
  const markRoll = rolls[14];
  const colourRoll = Math.floor(rolls[15] * HAIR_DARK.length);
  const eyeColour = EYE_COLORS[Math.floor(rolls[16] * EYE_COLORS.length)];
  const wrapColour = HEADWRAP_COLORS[Math.floor(rolls[17] * HEADWRAP_COLORS.length)];

  // Hair. Grey hair only from age 50 and above. Never below 50.
  let grey = false;
  let hair = HAIR_DARK[colourRoll];
  if (age >= 50) {
    grey = true;
    if (ageGroup === "elderly") {
      hair = HAIR_GREY[hairRoll % HAIR_GREY.length];
    } else {
      hair = HAIR_GREY[(hairRoll + 1) % HAIR_GREY.length];
    }
  }

  const styles = gender === "female" ? FEMALE_HAIR[ageGroup] : MALE_HAIR[ageGroup];
  let hairStyle = styles[styleRoll % styles.length];

  // Named close friends: gorgeous and mostly light skinned, each a different tone.
  const lowerName = String(name ?? "").toLowerCase();
  const lowerId = String(id ?? "").toLowerCase();
  if (lowerId.includes("kemi") || lowerName.includes("kemi")) {
    skinIndex = 5;
    hairStyle = "braids";
  } else if (lowerId.includes("bisi") || lowerName.includes("bisi")) {
    skinIndex = 4;
    hairStyle = "dreads";
  } else if (lowerId.includes("yetunde") || lowerName.includes("yetunde")) {
    skinIndex = 3;
    hairStyle = "puffs";
  }

  const outfit = outfitFor(ageGroup, workKind, outfitRoll);
  const outfitType = outfitTypeFor(ageGroup, gender, workKind, outfitRoll);

  // Facial hair: every man from age 20 has at least a moustache, goatee or
  // full beard. No man under 20 and no woman ever has facial hair.
  let facialHair: PortraitTraits["facialHair"] = "none";
  if (gender === "male" && age >= 20) {
    const order: PortraitTraits["facialHair"][] = ["full", "goatee", "moustache"];
    facialHair = order[Math.floor(beardRoll * order.length) % order.length];
  }

  let glasses: PortraitTraits["glasses"] = "none";
  const glassesChance = ageGroup === "elderly" ? 0.5 : ageGroup === "child" ? 0.14 : ageGroup === "toddler" ? 0 : 0.24;
  if (glassesRoll < glassesChance) glasses = glassesRoll < glassesChance * 0.55 ? "round" : "rect";

  // Headwear: a gele (head tie) for women only, and a traditional cap for men
  // only. Some portraits stay bare-headed. The two never cross over.
  let headwear: PortraitTraits["headwear"] = "none";
  if (ageGroup !== "toddler" && ageGroup !== "child") {
    if (gender === "female") {
      if (extraRoll < (ageGroup === "elderly" ? 0.4 : 0.22)) headwear = "gele";
    } else if (extraRoll < (ageGroup === "elderly" ? 0.45 : 0.22)) {
      headwear = "cap";
    }
  }

  let mark: PortraitTraits["mark"] = "none";
  if (markRoll < 0.2) mark = "mole";
  else if (markRoll < 0.38 && ageGroup !== "toddler") mark = "freckles";

  return {
    id,
    seed,
    name,
    age,
    ageGroup,
    gender,
    skin: SKINS[skinIndex],
    skinIndex,
    hair: { ...hair, grey },
    hairStyle,
    headwrapColor: wrapColour,
    faceShape,
    eyeShape,
    eyeColor: eyeColour,
    browShape,
    noseShape,
    mouthShape,
    gaze,
    outfit,
    outfitType,
    workKind,
    glasses,
    facialHair,
    headwear,
    earrings: gender === "female" && ageGroup !== "toddler" && extraRoll > 0.35,
    necklace: gender === "female" && ageGroup !== "toddler" && ageGroup !== "child" && extraRoll > 0.55,
    mark,
    bg: BACKDROPS[bgRoll],
    bgRoll,
  };
}

interface SeedLook {
  skinIndex: number;
  faceShape: number;
  colourRoll: number;
}

/** The traits that come from the same seed rolls as traitsFor. */
function seedLook(seed: string): SeedLook {
  const rng = mulberry32(hashText(seed));
  const rolls = Array.from({ length: 16 }, () => rng());
  return {
    skinIndex: Math.floor(rolls[0] * SKINS.length),
    faceShape: Math.floor(rolls[1] * 4),
    colourRoll: Math.floor(rolls[15] * HAIR_DARK.length),
  };
}

/** The seed saved for an NPC, created on first use. */
function storedNpcSeed(npcId: string): string | null {
  const row = db
    .prepare("SELECT id, name, portrait_seed FROM npcs WHERE id = ?")
    .get(npcId) as { id: string; name: string; portrait_seed: string | null } | undefined;
  if (!row) return null;
  if (row.portrait_seed) return String(row.portrait_seed);
  const seed = `${hashText(`${row.id}|${row.name}`).toString(36)}${hashText(`portrait-v1|${row.id}`).toString(36)}`;
  db.prepare("UPDATE npcs SET portrait_seed = ? WHERE id = ? AND portrait_seed IS NULL").run(seed, row.id);
  return seed;
}

/** The seed saved for a player character, created on first use. */
function storedPlayerSeed(playerId: string): string | null {
  const row = db
    .prepare("SELECT id, first_name, surname, portrait_seed FROM characters WHERE player_id = ?")
    .get(playerId) as { id: string; first_name: string; surname: string; portrait_seed: string | null } | undefined;
  if (!row) return null;
  if (row.portrait_seed) return String(row.portrait_seed);
  const seed = `${hashText(`${row.id}|${row.first_name} ${row.surname}`).toString(36)}${hashText(`portrait-player-v1|${row.id}`).toString(36)}`;
  db.prepare("UPDATE characters SET portrait_seed = ? WHERE id = ? AND portrait_seed IS NULL").run(seed, row.id);
  return seed;
}

/**
 * Pick a portrait seed for a newborn child. The child takes the average skin
 * tone of the parents, plus one parent's face shape and hair colour family.
 * Returns null when neither parent is known.
 */
export function inheritedChildSeed(
  npcIds: (string | null | undefined)[],
  playerId: string | null | undefined,
  salt: string,
): string | null {
  const parents: SeedLook[] = [];
  for (const npcId of npcIds) {
    if (!npcId) continue;
    const seed = storedNpcSeed(npcId);
    if (seed) parents.push(seedLook(seed));
  }
  if (playerId) {
    const seed = storedPlayerSeed(playerId);
    if (seed) parents.push(seedLook(seed));
  }
  if (parents.length === 0) return null;
  const skin = Math.round(parents.reduce((sum, p) => sum + p.skinIndex, 0) / parents.length);
  const face = parents[hashText(`${salt}:face`) % parents.length].faceShape;
  const colour = parents[hashText(`${salt}:hair`) % parents.length].colourRoll;
  let fallback: string | null = null;
  for (let i = 0; i < 4000; i++) {
    const seed = `${salt}|child|${i}`;
    const look = seedLook(seed);
    if (look.skinIndex !== skin || look.faceShape !== face) continue;
    if (look.colourRoll === colour) return seed;
    if (!fallback) fallback = seed;
  }
  return fallback;
}

const SKIN_BY_TONE: Record<string, number> = { deep: 0, dark: 1, brown: 2, tan: 3, light: 4, fair: 5 };
const FACE_BY_PRESET: Record<string, number> = { round: 2, angular: 1, soft: 3, long: 0 };
const ATTIRE_LOOK: Record<string, { outfit: string; male: string; female: string }> = {
  "business formal": { outfit: "navy", male: "suit", female: "suit" },
  "smart casual": { outfit: "teal", male: "shirt", female: "blouse" },
  "corporate minimal": { outfit: "sky", male: "shirt", female: "blouse" },
  creative: { outfit: "ochre", male: "kaftan", female: "kaftan" },
};

export interface PlayerLook {
  id: string;
  seed: string;
  name: string;
  age: number;
  gender: PortraitGender;
  face: string;
  skinTone: string;
  hair: string;
  attire: string;
}

/** Build player traits from the features picked at character creation. */
export function playerTraitsFor(look: PlayerLook): PortraitTraits {
  const t: PortraitTraits = { ...traitsFor(look.seed, look.id, look.name, look.age, look.gender, undefined, true) };
  const female = t.gender === "female";
  const tone = SKIN_BY_TONE[String(look.skinTone ?? "").trim().toLowerCase()];
  if (tone !== undefined) {
    t.skinIndex = tone;
    t.skin = SKINS[tone];
  }
  const face = FACE_BY_PRESET[String(look.face ?? "").trim().toLowerCase()];
  if (face !== undefined) t.faceShape = face;
  const hairPick = String(look.hair ?? "").trim().toLowerCase();
  const style =
    hairPick === "short" ? (female ? "shortCurls" : "lowCut")
      : hairPick === "fade" ? "fade"
        : hairPick === "braids" ? "braids"
          : hairPick === "locs" ? "dreads"
            : hairPick === "bald" ? "bald"
              : null;
  if (style) t.hairStyle = style;
  const attire = ATTIRE_LOOK[String(look.attire ?? "").trim().toLowerCase()] ?? ATTIRE_LOOK["smart casual"];
  t.outfit = OUTFITS.find((o) => o.label === attire.outfit) ?? t.outfit;
  t.outfitType = female ? attire.female : attire.male;
  // The player avatar shows only the chosen look. No random extras.
  // Facial hair still follows the gender rule: men 20 and above keep the
  // beard that traitsFor picked, and women and younger men have none.
  t.headwear = "none";
  t.glasses = "none";
  t.earrings = false;
  t.necklace = false;
  t.mark = "none";
  return t;
}

interface Geo {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  jaw: number;
  neckHalf: number;
  shoulder: number;
  torsoTop: number;
  neckDip: number;
  eyeY: number;
  eyeSep: number;
  eyeW: number;
  eyeH: number;
  browY: number;
  noseY: number;
  mouthY: number;
  irisRatio: number;
}

export function portraitGeometryFor(t: PortraitTraits): Geo {
  const female = t.gender === "female";
  const g = t.ageGroup;
  if (g === "toddler") {
    return {
      cx: 120, cy: 106, rx: 39.5, ry: 35, jaw: 1.04,
      neckHalf: 7.5, shoulder: female ? 44 : 46, torsoTop: 160, neckDip: 9,
      eyeY: 111, eyeSep: 15.6, eyeW: 11.2, eyeH: 9.6, browY: 97, noseY: 121, mouthY: 131, irisRatio: 0.86,
    };
  }
  if (g === "child") {
    return {
      cx: 120, cy: 101, rx: 36, ry: 37, jaw: [0.98, 1.02, 1.06, 1.0][t.faceShape],
      neckHalf: 7.5, shoulder: female ? 39 : 41, torsoTop: 155, neckDip: 11,
      eyeY: 104, eyeSep: 14.2, eyeW: 10.2, eyeH: 8.4, browY: 91, noseY: 115, mouthY: 126, irisRatio: 0.82,
    };
  }
  if (g === "adolescent") {
    return {
      cx: 120, cy: 96, rx: 33, ry: 38, jaw: [0.84, 0.9, 0.96, 1.0][t.faceShape],
      neckHalf: female ? 7.5 : 8.5, shoulder: female ? 40 : 46, torsoTop: 152, neckDip: 15,
      eyeY: 97, eyeSep: 13.5, eyeW: 9.4, eyeH: 7.4, browY: 85, noseY: 107, mouthY: 119, irisRatio: 0.78,
    };
  }
  const elderly = g === "elderly";
  return {
    cx: 120, cy: elderly ? 97 : 96, rx: elderly ? 35.5 : 36, ry: 40,
    jaw: [0.82, 0.9, 0.98, 1.04][t.faceShape],
    neckHalf: female ? 8 : 10, shoulder: female ? (elderly ? 45 : 46) : elderly ? 54 : 56,
    torsoTop: elderly ? 153 : 152, neckDip: 19,
    eyeY: 95, eyeSep: 15, eyeW: 9.6, eyeH: 6.6, browY: 82, noseY: 106, mouthY: 119, irisRatio: 0.72,
  };
}

function esc(value: string): string {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch);
}

const f = (n: number) => n.toFixed(1);

function headPath(g: Geo): string {
  const { cx, cy, rx, ry, jaw } = g;
  const top = cy - ry;
  const bottom = cy + ry;
  const jw = rx * jaw;
  return `M ${f(cx - rx)} ${f(cy)}
    C ${f(cx - rx)} ${f(top + ry * 0.12)}, ${f(cx - rx * 0.66)} ${f(top)}, ${f(cx)} ${f(top)}
    C ${f(cx + rx * 0.66)} ${f(top)}, ${f(cx + rx)} ${f(top + ry * 0.12)}, ${f(cx + rx)} ${f(cy)}
    C ${f(cx + rx)} ${f(cy + ry * 0.44)}, ${f(cx + jw)} ${f(bottom - ry * 0.16)}, ${f(cx + jw * 0.54)} ${f(bottom)}
    Q ${f(cx)} ${f(bottom + ry * 0.06)}, ${f(cx - jw * 0.54)} ${f(bottom)}
    C ${f(cx - jw)} ${f(bottom - ry * 0.16)}, ${f(cx - rx)} ${f(cy + ry * 0.44)}, ${f(cx - rx)} ${f(cy)} Z`;
}

function torsoPath(g: Geo): string {
  const { cx, shoulder: s, torsoTop: sy, neckHalf, neckDip } = g;
  const bottom = 240;
  return `M ${f(cx - s - 2)} ${bottom}
    C ${f(cx - s - 2)} ${f(sy + 30)}, ${f(cx - s * 0.82)} ${f(sy + 2)}, ${f(cx - neckHalf - 6)} ${f(sy + 2)}
    Q ${f(cx)} ${f(sy + neckDip)}, ${f(cx + neckHalf + 6)} ${f(sy + 2)}
    C ${f(cx + s * 0.82)} ${f(sy + 2)}, ${f(cx + s + 2)} ${f(sy + 30)}, ${f(cx + s + 2)} ${bottom} Z`;
}

function capPath(g: Geo, dip = 0): string {
  const { cx, cy, rx, ry } = g;
  const top = cy - ry * 1.12;
  const lx = cx - rx * 1.03;
  const ly = cy - ry * 0.12;
  const rxx = cx + rx * 1.03;
  const hairMid = cy - ry * (0.64 - 0.09 * dip);
  const hairSide = cy - ry * (0.5 - 0.14 * dip);
  return `M ${f(lx)} ${f(ly)}
    C ${f(cx - rx * 1.12)} ${f(cy - ry * 0.86)}, ${f(cx - rx * 0.62)} ${f(top)}, ${f(cx)} ${f(top)}
    C ${f(cx + rx * 0.62)} ${f(top)}, ${f(cx + rx * 1.12)} ${f(cy - ry * 0.86)}, ${f(rxx)} ${f(ly)}
    C ${f(cx + rx * 0.92)} ${f(hairSide)}, ${f(cx + rx * 0.55)} ${f(hairMid)}, ${f(cx + rx * 0.1)} ${f(cy - ry * (0.6 - 0.13 * dip))}
    C ${f(cx - rx * 0.32)} ${f(cy - ry * (0.54 - 0.08 * dip))}, ${f(cx - rx * 0.76)} ${f(hairSide)}, ${f(lx)} ${f(ly)} Z`;
}

function cloud(cx: number, cy: number, radius: number, fill: string, bumps = 10): string {
  let out = "";
  for (let i = 0; i < bumps; i++) {
    const a = (i / bumps) * Math.PI * 2;
    const bx = cx + Math.cos(a) * radius * 0.86;
    const by = cy + Math.sin(a) * radius * 0.86;
    out += `<circle cx="${f(bx)}" cy="${f(by)}" r="${f(radius * 0.36)}" fill="${fill}" stroke="${OUT}" stroke-width="2.1"/>`;
  }
  out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(radius * 0.9)}" fill="${fill}"/>`;
  return out;
}

function hairBack(t: PortraitTraits, g: Geo): string {
  const { cx, cy, rx, ry } = g;
  const hc = t.hair.color;
  const hi = t.hair.hi;
  const style = t.hairStyle;
  const female = t.gender === "female";

  if (style === "afro") {
    const radius = rx * (female ? 1.22 : 1.04);
    const by = cy - ry * 0.28;
    return `${cloud(cx, by, radius, hc, female ? 12 : 9)}
      <path d="M ${f(cx - radius * 0.5)} ${f(by - radius * 0.45)} Q ${f(cx)} ${f(by - radius * 0.72)} ${f(cx + radius * 0.5)} ${f(by - radius * 0.42)}" fill="none" stroke="${hi}" stroke-width="2.4" stroke-linecap="round" opacity="0.65"/>`;
  }
  if (style === "bob") {
    return `<path d="M ${f(cx - rx * 1.2)} ${f(cy - ry * 0.35)}
      C ${f(cx - rx * 1.34)} ${f(cy + ry * 0.35)}, ${f(cx - rx * 1.2)} ${f(cy + ry * 0.86)}, ${f(cx - rx * 0.68)} ${f(cy + ry * 0.95)}
      L ${f(cx + rx * 0.68)} ${f(cy + ry * 0.95)}
      C ${f(cx + rx * 1.2)} ${f(cy + ry * 0.86)}, ${f(cx + rx * 1.34)} ${f(cy + ry * 0.35)}, ${f(cx + rx * 1.2)} ${f(cy - ry * 0.35)}
      C ${f(cx + rx * 0.7)} ${f(cy - ry * 1.05)}, ${f(cx - rx * 0.7)} ${f(cy - ry * 1.05)}, ${f(cx - rx * 1.2)} ${f(cy - ry * 0.35)} Z"
      fill="${hc}" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/>`;
  }
  if (style === "longCurls" || style === "braids" || style === "dreads") {
    const long = cy + ry + (style === "braids" ? 46 : style === "dreads" ? 38 : 44);
    let out = `<ellipse cx="${f(cx)}" cy="${f(cy + ry * 0.18)}" rx="${f(rx * 1.14)}" ry="${f(ry * 1.14)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2"/>`;
    for (const side of [-1, 1]) {
      const sx = cx + side * rx * 0.98;
      if (style === "braids") {
        for (let i = 0; i < 3; i++) {
          const x1 = sx + side * i * 5.2;
          const x2 = cx + side * (rx * (0.9 + i * 0.14));
          out += `<path d="M ${f(x1)} ${f(cy - ry * 0.1)} C ${f(x1 + side * 10)} ${f(cy + ry * 0.6)}, ${f(x2 + side * 2)} ${f(cy + ry * 0.9)}, ${f(x2)} ${f(long - i * 5)}" fill="none" stroke="${OUT}" stroke-width="${f(8.2 - i * 0.6)}" stroke-linecap="round"/>
            <path d="M ${f(x1)} ${f(cy - ry * 0.1)} C ${f(x1 + side * 10)} ${f(cy + ry * 0.6)}, ${f(x2 + side * 2)} ${f(cy + ry * 0.9)}, ${f(x2)} ${f(long - i * 5)}" fill="none" stroke="${hc}" stroke-width="5.4" stroke-linecap="round"/>
            <circle cx="${f(x2)}" cy="${f(long - i * 5 + 3.5)}" r="3.4" fill="${t.outfit.accent}" stroke="${OUT}" stroke-width="1.4"/>`;
        }
      } else if (style === "dreads") {
        for (let i = 0; i < 4; i++) {
          const x1 = sx + side * i * 4.4;
          const x2 = cx + side * (rx * (0.92 + i * 0.12));
          out += `<path d="M ${f(x1)} ${f(cy - ry * 0.15)} C ${f(x1 + side * 8)} ${f(cy + ry * 0.5)}, ${f(x2 + side * 2)} ${f(cy + ry * 0.85)}, ${f(x2)} ${f(long - i * 4)}" fill="none" stroke="${OUT}" stroke-width="7.6" stroke-linecap="round"/>
            <path d="M ${f(x1)} ${f(cy - ry * 0.15)} C ${f(x1 + side * 8)} ${f(cy + ry * 0.5)}, ${f(x2 + side * 2)} ${f(cy + ry * 0.85)}, ${f(x2)} ${f(long - i * 4)}" fill="none" stroke="${hc}" stroke-width="5" stroke-linecap="round"/>`;
        }
      } else {
        out += `<path d="M ${f(cx + side * rx * 0.7)} ${f(cy - ry * 0.45)}
          C ${f(cx + side * rx * 1.5)} ${f(cy + ry * 0.25)}, ${f(cx + side * rx * 1.42)} ${f(cy + ry * 1.1)}, ${f(cx + side * rx * 1.02)} ${f(long)}
          L ${f(cx + side * rx * 0.54)} ${f(long - 4)}
          C ${f(cx + side * rx * 0.86)} ${f(cy + ry * 0.9)}, ${f(cx + side * rx * 0.82)} ${f(cy + ry * 0.2)}, ${f(cx + side * rx * 0.9)} ${f(cy - ry * 0.2)} Z"
          fill="${hc}" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M ${f(cx + side * rx * 1.02)} ${f(cy + ry * 0.1)} Q ${f(cx + side * rx * 1.2)} ${f(cy + ry * 0.7)} ${f(cx + side * rx * 0.92)} ${f(cy + ry * 1.25)}" fill="none" stroke="${hi}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>`;
      }
    }
    return out;
  }
  if (style === "bun") {
    return `<ellipse cx="${f(cx)}" cy="${f(cy - ry * 0.2)}" rx="${f(rx * 1.08)}" ry="${f(ry * 1.04)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2"/>
      <circle cx="${f(cx + rx * 0.14)}" cy="${f(cy - ry * 1.14)}" r="${f(rx * 0.42)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2"/>
      <path d="M ${f(cx + rx * 0.02)} ${f(cy - ry * 1.24)} Q ${f(cx + rx * 0.22)} ${f(cy - ry * 1.3)} ${f(cx + rx * 0.36)} ${f(cy - ry * 1.12)}" fill="none" stroke="${hi}" stroke-width="2" stroke-linecap="round" opacity="0.7"/>`;
  }
  if (style === "puffs") {
    return `<circle cx="${f(cx - rx * 0.78)}" cy="${f(cy - ry * 0.96)}" r="${f(rx * 0.43)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2"/>
      <circle cx="${f(cx + rx * 0.78)}" cy="${f(cy - ry * 0.96)}" r="${f(rx * 0.43)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2"/>
      <circle cx="${f(cx - rx * 0.78)}" cy="${f(cy - ry * 0.62)}" r="3.2" fill="${t.outfit.accent}" stroke="${OUT}" stroke-width="1.3"/>
      <circle cx="${f(cx + rx * 0.78)}" cy="${f(cy - ry * 0.62)}" r="3.2" fill="${t.outfit.accent}" stroke="${OUT}" stroke-width="1.3"/>
      <path d="M ${f(cx - rx * 0.94)} ${f(cy - ry * 1.06)} Q ${f(cx - rx * 0.8)} ${f(cy - ry * 1.2)} ${f(cx - rx * 0.64)} ${f(cy - ry * 1.08)}" fill="none" stroke="${hi}" stroke-width="1.8" stroke-linecap="round" opacity="0.6"/>`;
  }
  if (style === "pigtails") {
    return `<ellipse cx="${f(cx - rx * 1.1)}" cy="${f(cy + ry * 0.3)}" rx="${f(rx * 0.36)}" ry="${f(ry * 0.58)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2" transform="rotate(14 ${f(cx - rx * 1.1)} ${f(cy + ry * 0.3)})"/>
      <ellipse cx="${f(cx + rx * 1.1)}" cy="${f(cy + ry * 0.3)}" rx="${f(rx * 0.36)}" ry="${f(ry * 0.58)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2" transform="rotate(-14 ${f(cx + rx * 1.1)} ${f(cy + ry * 0.3)})"/>
      <circle cx="${f(cx - rx * 0.96)}" cy="${f(cy - ry * 0.02)}" r="3.4" fill="${t.outfit.accent}" stroke="${OUT}" stroke-width="1.3"/>
      <circle cx="${f(cx + rx * 0.96)}" cy="${f(cy - ry * 0.02)}" r="3.4" fill="${t.outfit.accent}" stroke="${OUT}" stroke-width="1.3"/>`;
  }
  if (style === "shortCurls" || style === "twists") {
    const r = rx * (style === "shortCurls" ? 0.32 : 0.28);
    let out = "";
    const spots: [number, number][] = [
      [-0.95, -0.55], [-0.72, -0.9], [-0.3, -1.06], [0.15, -1.08], [0.58, -0.94], [0.92, -0.6], [1.0, -0.2],
    ];
    for (const [mx, my] of spots) {
      out += `<circle cx="${f(cx + rx * mx)}" cy="${f(cy + ry * my)}" r="${f(r)}" fill="${hc}" stroke="${OUT}" stroke-width="2"/>`;
    }
    out += `<circle cx="${f(cx)}" cy="${f(cy - ry * 0.45)}" r="${f(rx * 0.92)}" fill="${hc}"/>`;
    return out;
  }
  return "";
}

/** A gele (head tie) worn on the head. Women only. */
function geleSvg(t: PortraitTraits, g: Geo): string {
  const { cx, cy, rx, ry } = g;
  const c = t.headwrapColor;
  return `<path d="M ${f(cx - rx * 1.14)} ${f(cy - ry * 0.22)}
    C ${f(cx - rx * 1.24)} ${f(cy - ry * 0.95)}, ${f(cx - rx * 0.62)} ${f(cy - ry * 1.44)}, ${f(cx + rx * 0.05)} ${f(cy - ry * 1.4)}
    C ${f(cx + rx * 0.72)} ${f(cy - ry * 1.36)}, ${f(cx + rx * 1.26)} ${f(cy - ry * 0.95)}, ${f(cx + rx * 1.14)} ${f(cy - ry * 0.22)}
    C ${f(cx + rx * 0.8)} ${f(cy - ry * 0.58)}, ${f(cx + rx * 0.25)} ${f(cy - ry * 0.66)}, ${f(cx - rx * 0.2)} ${f(cy - ry * 0.58)}
    C ${f(cx - rx * 0.62)} ${f(cy - ry * 0.52)}, ${f(cx - rx * 0.98)} ${f(cy - ry * 0.4)}, ${f(cx - rx * 1.14)} ${f(cy - ry * 0.22)} Z"
    fill="${c}" stroke="${OUT}" stroke-width="2.3" stroke-linejoin="round"/>
    <path d="M ${f(cx - rx * 0.62)} ${f(cy - ry * 1.02)} Q ${f(cx)} ${f(cy - ry * 1.32)} ${f(cx + rx * 0.62)} ${f(cy - ry * 1.0)}" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.35"/>
    <path d="M ${f(cx - rx * 0.88)} ${f(cy - ry * 0.62)} Q ${f(cx - rx * 0.15)} ${f(cy - ry * 0.86)} ${f(cx + rx * 0.62)} ${f(cy - ry * 0.62)}" fill="none" stroke="${OUT}" stroke-width="1.5" stroke-linecap="round" opacity="0.35"/>
    <path d="M ${f(cx + rx * 0.86)} ${f(cy - ry * 1.05)} Q ${f(cx + rx * 1.32)} ${f(cy - ry * 1.36)} ${f(cx + rx * 1.5)} ${f(cy - ry * 1.12)} Q ${f(cx + rx * 1.26)} ${f(cy - ry * 1.04)} ${f(cx + rx * 1.06)} ${f(cy - ry * 0.86)} Z" fill="${c}" stroke="${OUT}" stroke-width="2.1"/>`;
}

function hairFront(t: PortraitTraits, g: Geo): string {
  const { cx, cy, rx, ry } = g;
  const hc = t.hair.color;
  const hi = t.hair.hi;
  const style = t.hairStyle;
  const female = t.gender === "female";

  if (style === "bald") {
    const sidePatch = t.ageGroup === "elderly"
      ? `<path d="M ${f(cx - rx * 1.02)} ${f(cy - ry * 0.2)} Q ${f(cx - rx * 1.1)} ${f(cy - ry * 0.55)} ${f(cx - rx * 0.86)} ${f(cy - ry * 0.5)}" fill="none" stroke="${hc}" stroke-width="5" stroke-linecap="round"/>
        <path d="M ${f(cx + rx * 1.02)} ${f(cy - ry * 0.2)} Q ${f(cx + rx * 1.1)} ${f(cy - ry * 0.55)} ${f(cx + rx * 0.86)} ${f(cy - ry * 0.5)}" fill="none" stroke="${hc}" stroke-width="5" stroke-linecap="round"/>`
      : "";
    return `${sidePatch}<ellipse cx="${f(cx - rx * 0.25)}" cy="${f(cy - ry * 0.78)}" rx="${f(rx * 0.42)}" ry="${f(ry * 0.18)}" fill="${t.skin.light}" opacity="0.35"/>`;
  }
  if (style === "gele") {
    return geleSvg(t, g);
  }
  if (style === "tufts") {
    return `<path d="${capPath(g, 0.12)}" fill="${hc}" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="${f(cx - rx * 0.32)}" cy="${f(cy - ry * 1.08)}" r="${f(rx * 0.2)}" fill="${hc}" stroke="${OUT}" stroke-width="2"/>
      <circle cx="${f(cx + rx * 0.08)}" cy="${f(cy - ry * 1.16)}" r="${f(rx * 0.24)}" fill="${hc}" stroke="${OUT}" stroke-width="2"/>
      <circle cx="${f(cx + rx * 0.42)}" cy="${f(cy - ry * 1.05)}" r="${f(rx * 0.18)}" fill="${hc}" stroke="${OUT}" stroke-width="2"/>
      <circle cx="${f(cx - rx * 0.62)}" cy="${f(cy - ry * 0.86)}" r="${f(rx * 0.16)}" fill="${hc}" stroke="${OUT}" stroke-width="2"/>`;
  }
  if (style === "curls") {
    return `<path d="${capPath(g, 0.1)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/>
      ${[0, 1, 2, 3, 4].map((i) => {
        const a = -Math.PI * 0.86 + (i / 4) * Math.PI * 0.72;
        return `<circle cx="${f(cx + Math.cos(a) * rx * 0.82)}" cy="${f(cy - ry * 0.1 + Math.sin(a) * ry * 0.94)}" r="${f(rx * 0.27)}" fill="${hc}" stroke="${OUT}" stroke-width="2"/>`;
      }).join("")}
      <circle cx="${f(cx)}" cy="${f(cy - ry * 0.98)}" r="${f(rx * 0.42)}" fill="${hc}"/>
      <path d="M ${f(cx - rx * 0.35)} ${f(cy - ry * 0.82)} Q ${f(cx)} ${f(cy - ry * 1.0)} ${f(cx + rx * 0.38)} ${f(cy - ry * 0.78)}" fill="none" stroke="${hi}" stroke-width="2.2" stroke-linecap="round" opacity="0.6"/>`;
  }
  if (style === "afro") {
    return `<path d="${capPath(g, female ? 0.45 : 0.2)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M ${f(cx - rx * 0.42)} ${f(cy - ry * 0.84)} Q ${f(cx)} ${f(cy - ry * 1.0)} ${f(cx + rx * 0.42)} ${f(cy - ry * 0.8)}" fill="none" stroke="${hi}" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>`;
  }
  if (style === "fade" || style === "lowCut" || style === "sidePart") {
    const dip = style === "sidePart" ? 0.85 : style === "fade" ? 0.2 : 0.05;
    const sweep = style === "sidePart"
      ? `<path d="M ${f(cx - rx * 0.55)} ${f(cy - ry * 0.72)} Q ${f(cx + rx * 0.1)} ${f(cy - ry * 0.98)} ${f(cx + rx * 0.72)} ${f(cy - ry * 0.52)}" fill="none" stroke="${OUT}" stroke-width="1.6" stroke-linecap="round" opacity="0.5"/>`
      : "";
    const sideburn = `<path d="M ${f(cx - rx * 0.98)} ${f(cy - ry * 0.16)} L ${f(cx - rx * 0.94)} ${f(cy + ry * 0.06)} M ${f(cx + rx * 0.98)} ${f(cy - ry * 0.16)} L ${f(cx + rx * 0.94)} ${f(cy + ry * 0.06)}" stroke="${hc}" stroke-width="4" stroke-linecap="round"/>`;
    return `${sideburn}<path d="${capPath(g, dip)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M ${f(cx - rx * 0.4)} ${f(cy - ry * 0.82)} Q ${f(cx)} ${f(cy - ry * 0.98)} ${f(cx + rx * 0.45)} ${f(cy - ry * 0.8)}" fill="none" stroke="${hi}" stroke-width="2" stroke-linecap="round" opacity="0.55"/>${sweep}`;
  }
  if (style === "bob" || style === "bun" || style === "longCurls" || style === "puffs" || style === "pigtails" || style === "braids" || style === "twists" || style === "shortCurls" || style === "dreads") {
    const dip = style === "bob" ? 0.9 : style === "bun" || style === "longCurls" ? 0.5 : style === "puffs" || style === "pigtails" ? 0.35 : 0.25;
    let out = `<path d="${capPath(g, dip)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M ${f(cx - rx * 0.4)} ${f(cy - ry * 0.82)} Q ${f(cx)} ${f(cy - ry * 0.98)} ${f(cx + rx * 0.45)} ${f(cy - ry * 0.8)}" fill="none" stroke="${hi}" stroke-width="2" stroke-linecap="round" opacity="0.55"/>`;
    if (style === "twists" || style === "shortCurls") {
      for (let i = -2; i <= 2; i++) {
        out += `<path d="M ${f(cx + i * rx * 0.3)} ${f(cy - ry * 0.98)} Q ${f(cx + i * rx * 0.34 + rx * 0.1)} ${f(cy - ry * 0.78)} ${f(cx + i * rx * 0.3)} ${f(cy - ry * 0.62)}" fill="none" stroke="${OUT}" stroke-width="1.5" stroke-linecap="round" opacity="0.4"/>`;
      }
    }
    if (style === "braids") {
      for (const side of [-1, 1]) {
        out += `<path d="M ${f(cx + side * rx * 0.98)} ${f(cy - ry * 0.3)} Q ${f(cx + side * rx * 0.88)} ${f(cy - ry * 0.02)} ${f(cx + side * rx * 0.92)} ${f(cy + ry * 0.2)}" fill="none" stroke="${hc}" stroke-width="6.4" stroke-linecap="round"/>
          <circle cx="${f(cx + side * rx * 0.92)}" cy="${f(cy + ry * 0.24)}" r="3" fill="${t.outfit.accent}" stroke="${OUT}" stroke-width="1.2"/>`;
      }
    }
    return out;
  }
  return `<path d="${capPath(g, 0.2)}" fill="${hc}" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/>`;
}

function eyeSvg(x: number, y: number, t: PortraitTraits, g: Geo, side: -1 | 1): string {
  const ew = g.eyeW;
  const eh = g.eyeH;
  let d: string;
  if (t.eyeShape === 0) {
    d = `M ${f(x - ew)} ${f(y + 0.5)} C ${f(x - ew * 0.6)} ${f(y - eh * 1.25)}, ${f(x + ew * 0.6)} ${f(y - eh * 1.25)}, ${f(x + ew)} ${f(y + 0.5)} C ${f(x + ew * 0.55)} ${f(y + eh * 1.08)}, ${f(x - ew * 0.55)} ${f(y + eh * 1.08)}, ${f(x - ew)} ${f(y + 0.5)} Z`;
  } else if (t.eyeShape === 1) {
    d = `M ${f(x - ew)} ${f(y)} C ${f(x - ew * 0.6)} ${f(y - eh * 1.5)}, ${f(x + ew * 0.6)} ${f(y - eh * 1.5)}, ${f(x + ew)} ${f(y)} C ${f(x + ew * 0.6)} ${f(y + eh * 1.4)}, ${f(x - ew * 0.6)} ${f(y + eh * 1.4)}, ${f(x - ew)} ${f(y)} Z`;
  } else {
    d = `M ${f(x - ew)} ${f(y - 0.5)} C ${f(x - ew * 0.5)} ${f(y - eh * 1.0)}, ${f(x + ew * 0.5)} ${f(y - eh * 1.0)}, ${f(x + ew)} ${f(y - 0.5)} C ${f(x + ew * 0.55)} ${f(y + eh * 0.95)}, ${f(x - ew * 0.55)} ${f(y + eh * 0.95)}, ${f(x - ew)} ${f(y - 0.5)} Z`;
  }
  const irisR = eh * (g.irisRatio || 0.72);
  const ix = x + t.gaze * ew * 0.2;
  const iy = y + 0.4;
  const lashes = t.gender === "female"
    ? `<path d="M ${f(x + side * ew * 0.95)} ${f(y - eh * 0.15)} l ${side * 2.8} ${-2.4} M ${f(x + side * ew * 0.8)} ${f(y - eh * 0.55)} l ${side * 2.2} ${-2.8}" stroke="${OUT}" stroke-width="1.5" stroke-linecap="round" fill="none"/>`
    : "";
  return `<path d="${d}" fill="#fff9f2" stroke="${OUT}" stroke-width="1.9" stroke-linejoin="round"/>
    <circle cx="${f(ix)}" cy="${f(iy)}" r="${f(irisR)}" fill="${t.eyeColor}"/>
    <circle cx="${f(ix)}" cy="${f(iy)}" r="${f(irisR * 0.56)}" fill="#160d09"/>
    <circle cx="${f(ix - irisR * 0.34)}" cy="${f(iy - irisR * 0.38)}" r="${f(irisR * 0.24)}" fill="#ffffff"/>
    <path d="M ${f(x - ew * 0.96)} ${f(y - eh * 0.25)} C ${f(x - ew * 0.4)} ${f(y - eh * 1.3)}, ${f(x + ew * 0.5)} ${f(y - eh * 1.3)}, ${f(x + ew * 0.98)} ${f(y - eh * 0.2)}" fill="none" stroke="${OUT}" stroke-width="2" stroke-linecap="round"/>
    ${lashes}`;
}

function browSvg(x: number, y: number, t: PortraitTraits, g: Geo, side: -1 | 1): string {
  const ew = g.eyeW;
  const color = t.hair.grey ? t.hair.shade : t.hair.color;
  const width = t.gender === "male" ? 2.8 : t.ageGroup === "child" || t.ageGroup === "toddler" ? 2.2 : 2;
  const lift = t.browShape === 1 ? -2.6 : t.browShape === 2 ? 0.6 : -1;
  return `<path d="M ${f(x - ew * 1.05)} ${f(y + 1)} Q ${f(x)} ${f(y + lift)} ${f(x + ew * 1.05)} ${f(y + 0.4)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" opacity="0.92"/>`;
}

function noseSvg(t: PortraitTraits, g: Geo): string {
  const { cx, noseY: y, rx } = g;
  const w = rx * (t.ageGroup === "toddler" ? 0.1 : t.ageGroup === "child" ? 0.13 : 0.16);
  const style = t.ageGroup === "toddler" || t.ageGroup === "child" ? 0 : t.noseShape;
  const stroke = `fill="none" stroke="${OUT}" stroke-width="1.8" stroke-linecap="round"`;
  if (style === 1) {
    return `<path d="M ${f(cx - w * 1.25)} ${f(y + 1)} Q ${f(cx)} ${f(y + 5)} ${f(cx + w * 1.25)} ${f(y + 1)}" ${stroke}/>
      <circle cx="${f(cx - w * 0.8)}" cy="${f(y + 2.2)}" r="1.1" fill="${OUT}" opacity="0.6"/>
      <circle cx="${f(cx + w * 0.8)}" cy="${f(y + 2.2)}" r="1.1" fill="${OUT}" opacity="0.6"/>`;
  }
  if (style === 2) {
    return `<path d="M ${f(cx - w * 0.4)} ${f(y - 7)} Q ${f(cx - w * 0.8)} ${f(y + 1)} ${f(cx - w)} ${f(y + 3)} Q ${f(cx)} ${f(y + 5.4)} ${f(cx + w)} ${f(y + 3)}" ${stroke}/>`;
  }
  if (style === 3) {
    return `<path d="M ${f(cx - w)} ${f(y + 2)} Q ${f(cx - w * 0.9)} ${f(y - 2)} ${f(cx)} ${f(y - 2.4)} Q ${f(cx + w * 0.9)} ${f(y - 2)} ${f(cx + w)} ${f(y + 2)} Q ${f(cx)} ${f(y + 5.2)} ${f(cx - w)} ${f(y + 2)} Z" fill="${t.skin.light}" fill-opacity="0.35" stroke="${OUT}" stroke-width="1.8"/>
      <circle cx="${f(cx - w * 0.55)}" cy="${f(y + 2.6)}" r="1.1" fill="${OUT}" opacity="0.65"/>
      <circle cx="${f(cx + w * 0.55)}" cy="${f(y + 2.6)}" r="1.1" fill="${OUT}" opacity="0.65"/>`;
  }
  return `<path d="M ${f(cx - w)} ${f(y + 1)} Q ${f(cx)} ${f(y + 4.6)} ${f(cx + w)} ${f(y + 1)}" ${stroke}/>`;
}

function mouthSvg(t: PortraitTraits, g: Geo): string {
  const { cx, mouthY: y, rx } = g;
  const w = rx * (t.ageGroup === "toddler" || t.ageGroup === "child" ? 0.25 : 0.31);
  const lip = ["#9c4f4b", "#8a4038", "#a65a55", "#7a3a36"][t.skinIndex % 4];
  const female = t.gender === "female";
  if (t.mouthShape === 2) {
    return `<path d="M ${f(cx - w)} ${f(y - 1)} Q ${f(cx)} ${f(y + 1.5)} ${f(cx + w)} ${f(y - 1)} Q ${f(cx + w * 0.6)} ${f(y + 10)} ${f(cx)} ${f(y + 10.5)} Q ${f(cx - w * 0.6)} ${f(y + 10)} ${f(cx - w)} ${f(y - 1)} Z" fill="#4a2420" stroke="${OUT}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M ${f(cx - w * 0.72)} ${f(y + 1.2)} Q ${f(cx)} ${f(y + 3.4)} ${f(cx + w * 0.72)} ${f(y + 1.2)} L ${f(cx + w * 0.66)} ${f(y + 4)} Q ${f(cx)} ${f(y + 5.8)} ${f(cx - w * 0.66)} ${f(y + 4)} Z" fill="#fff8f0"/>
      ${female ? `<path d="M ${f(cx - w * 0.5)} ${f(y + 8.4)} Q ${f(cx)} ${f(y + 11)} ${f(cx + w * 0.5)} ${f(y + 8.4)}" fill="none" stroke="${lip}" stroke-width="2.2" stroke-linecap="round"/>` : ""}`;
  }
  if (t.mouthShape === 3) {
    return `<path d="M ${f(cx - w)} ${f(y + 2)} Q ${f(cx - w * 0.1)} ${f(y + 4.6)} ${f(cx + w)} ${f(y - 1.4)}" fill="none" stroke="${OUT}" stroke-width="2.1" stroke-linecap="round"/>
      ${female ? `<path d="M ${f(cx - w * 0.6)} ${f(y + 4.6)} Q ${f(cx)} ${f(y + 7.4)} ${f(cx + w * 0.6)} ${f(y + 2)}" fill="none" stroke="${lip}" stroke-width="2.6" stroke-linecap="round"/>` : ""}`;
  }
  if (t.mouthShape === 1) {
    return `<path d="M ${f(cx - w * 0.85)} ${f(y + 1)} Q ${f(cx)} ${f(y + 2.6)} ${f(cx + w * 0.85)} ${f(y + 1)}" fill="none" stroke="${OUT}" stroke-width="2.1" stroke-linecap="round"/>
      ${female ? `<path d="M ${f(cx - w * 0.55)} ${f(y + 4)} Q ${f(cx)} ${f(y + 6)} ${f(cx + w * 0.55)} ${f(y + 4)}" fill="none" stroke="${lip}" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>` : ""}`;
  }
  return `<path d="M ${f(cx - w)} ${f(y)} Q ${f(cx)} ${f(y + 6)} ${f(cx + w)} ${f(y)}" fill="none" stroke="${OUT}" stroke-width="2.1" stroke-linecap="round"/>
    ${female ? `<path d="M ${f(cx - w * 0.6)} ${f(y + 3.6)} Q ${f(cx)} ${f(y + 7.2)} ${f(cx + w * 0.6)} ${f(y + 3.6)}" fill="none" stroke="${lip}" stroke-width="2.6" stroke-linecap="round"/>` : ""}`;
}

function facialHairSvg(t: PortraitTraits, g: Geo): string {
  if (t.facialHair === "none") return "";
  const { cx, cy, rx, ry, mouthY } = g;
  const hc = t.hair.color;
  const hi = t.hair.hi;
  const chinTop = mouthY + 5;
  const bottom = cy + ry;
  const chin = `<path d="M ${f(cx - rx * 0.52)} ${f(chinTop)} C ${f(cx - rx * 0.55)} ${f(bottom - ry * 0.1)}, ${f(cx - rx * 0.25)} ${f(bottom + 1)}, ${f(cx)} ${f(bottom + 2)} C ${f(cx + rx * 0.25)} ${f(bottom + 1)}, ${f(cx + rx * 0.55)} ${f(bottom - ry * 0.1)}, ${f(cx + rx * 0.52)} ${f(chinTop)} C ${f(cx + rx * 0.3)} ${f(chinTop + 3)}, ${f(cx - rx * 0.3)} ${f(chinTop + 3)}, ${f(cx - rx * 0.52)} ${f(chinTop)} Z" fill="${hc}" stroke="${OUT}" stroke-width="2"/>`;
  const moustache = `<path d="M ${f(cx - rx * 0.3)} ${f(mouthY - 4)} Q ${f(cx - rx * 0.12)} ${f(mouthY - 8)} ${f(cx)} ${f(mouthY - 4.6)} Q ${f(cx + rx * 0.12)} ${f(mouthY - 8)} ${f(cx + rx * 0.3)} ${f(mouthY - 4)} Q ${f(cx)} ${f(mouthY - 1.2)} ${f(cx - rx * 0.3)} ${f(mouthY - 4)} Z" fill="${hc}" stroke="${OUT}" stroke-width="1.6"/>`;
  if (t.facialHair === "moustache") return moustache;
  if (t.facialHair === "goatee") return `${moustache}${chin}`;
  const jawBand = `<path d="M ${f(cx - rx * 0.94)} ${f(cy + ry * 0.02)} C ${f(cx - rx * 0.98)} ${f(cy + ry * 0.55)}, ${f(cx - rx * 0.6)} ${f(bottom - 4)}, ${f(cx - rx * 0.36)} ${f(bottom)} L ${f(cx - rx * 0.42)} ${f(mouthY + 6)} C ${f(cx - rx * 0.68)} ${f(mouthY + 2)}, ${f(cx - rx * 0.82)} ${f(cy + ry * 0.5)}, ${f(cx - rx * 0.8)} ${f(cy + ry * 0.04)} Z" fill="${hc}" stroke="${OUT}" stroke-width="1.9"/>
    <path d="M ${f(cx + rx * 0.94)} ${f(cy + ry * 0.02)} C ${f(cx + rx * 0.98)} ${f(cy + ry * 0.55)}, ${f(cx + rx * 0.6)} ${f(bottom - 4)}, ${f(cx + rx * 0.36)} ${f(bottom)} L ${f(cx + rx * 0.42)} ${f(mouthY + 6)} C ${f(cx + rx * 0.68)} ${f(mouthY + 2)}, ${f(cx + rx * 0.82)} ${f(cy + ry * 0.5)}, ${f(cx + rx * 0.8)} ${f(cy + ry * 0.04)} Z" fill="${hc}" stroke="${OUT}" stroke-width="1.9"/>`;
  return `${jawBand}${moustache}${chin}
    <path d="M ${f(cx - rx * 0.2)} ${f(bottom - 6)} Q ${f(cx)} ${f(bottom - 2)} ${f(cx + rx * 0.2)} ${f(bottom - 6)}" fill="none" stroke="${hi}" stroke-width="1.8" stroke-linecap="round" opacity="0.6"/>`;
}

function wrinklesSvg(t: PortraitTraits, g: Geo): string {
  if (t.ageGroup !== "middle" && t.ageGroup !== "elderly") return "";
  const { cx, cy, rx, ry, browY, eyeY, eyeW, noseY, mouthY, eyeSep } = g;
  const old = t.ageGroup === "elderly";
  const c = t.skin.shade;
  const sw = old ? 1.5 : 1.2;
  const op = old ? 0.75 : 0.5;
  let out = `<path d="M ${f(cx - rx * 0.36)} ${f(browY - 5.5)} Q ${f(cx)} ${f(browY - 8)} ${f(cx + rx * 0.36)} ${f(browY - 5.5)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}"/>`;
  if (old) {
    out += `<path d="M ${f(cx - rx * 0.28)} ${f(browY - 9.5)} Q ${f(cx)} ${f(browY - 12)} ${f(cx + rx * 0.28)} ${f(browY - 9.5)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}"/>`;
    for (const side of [-1, 1]) {
      out += `<path d="M ${f(cx + side * (eyeSep + eyeW + 2.5))} ${f(eyeY - 1)} l ${side * 4} ${-2.4} M ${f(cx + side * (eyeSep + eyeW + 2.5))} ${f(eyeY + 1)} l ${side * 4.4} ${0.4}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}"/>
        <path d="M ${f(cx + side * (eyeSep + eyeW * 0.2))} ${f(eyeY + g.eyeH + 2.6)} Q ${f(cx + side * eyeSep)} ${f(eyeY + g.eyeH + 4.4)} ${f(cx + side * (eyeSep - eyeW * 0.5))} ${f(eyeY + g.eyeH + 2.4)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}"/>`;
    }
  }
  for (const side of [-1, 1]) {
    out += `<path d="M ${f(cx + side * rx * 0.34)} ${f(noseY + 3)} Q ${f(cx + side * rx * 0.46)} ${f(mouthY - 3)} ${f(cx + side * rx * 0.4)} ${f(mouthY + 4)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}"/>`;
  }
  if (old) {
    out += `<path d="M ${f(cx - rx * 0.22)} ${f(mouthY + 8)} Q ${f(cx)} ${f(mouthY + 10)} ${f(cx + rx * 0.22)} ${f(mouthY + 8)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" opacity="${op * 0.8}"/>`;
  }
  return out;
}

function garmentDetails(t: PortraitTraits, g: Geo): string {
  const { cx, torsoTop: sy, shoulder: s, neckHalf } = g;
  const scoopY = sy + g.neckDip + 8;
  const col = t.outfit.secondary;
  const acc = t.outfit.accent;
  const dark = OUT;
  const type = t.outfitType;
  const seam = (side: -1 | 1) =>
    `<path d="M ${f(cx + side * s * 0.62)} ${f(sy + 46)} Q ${f(cx + side * s * 0.56)} ${f(sy + 22)} ${f(cx + side * s * 0.42)} ${f(sy + 6)}" fill="none" stroke="${col}" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>`;
  const scoop = `<path d="M ${f(cx - neckHalf - 6)} ${f(sy + 6)} Q ${f(cx)} ${f(scoopY)} ${f(cx + neckHalf + 6)} ${f(sy + 6)}" fill="none" stroke="${dark}" stroke-width="1.8" stroke-linecap="round"/>`;
  const buttons = [0, 1, 2].map((i) => `<circle cx="${f(cx)}" cy="${f(sy + 24 + i * 13)}" r="1.9" fill="${acc}" stroke="${dark}" stroke-width="1"/>`).join("");

  if (type === "onesie" || type === "romper") {
    // Toddler clothing is simple: a plain neckline and one small snap.
    return `${scoop}<circle cx="${f(cx)}" cy="${f(sy + 16)}" r="2" fill="${acc}" stroke="${dark}" stroke-width="1"/>`;
  }
  if (type === "hoodie") {
    return `<path d="M ${f(cx - neckHalf - 18)} ${f(sy + 16)} Q ${f(cx - neckHalf - 12)} ${f(sy - 2)} ${f(cx - neckHalf - 2)} ${f(sy + 6)} M ${f(cx + neckHalf + 18)} ${f(sy + 16)} Q ${f(cx + neckHalf + 12)} ${f(sy - 2)} ${f(cx + neckHalf + 2)} ${f(sy + 6)}" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round"/>
      <path d="M ${f(cx - 6)} ${f(sy + 16)} L ${f(cx - 7)} ${f(sy + 42)} M ${f(cx + 6)} ${f(sy + 16)} L ${f(cx + 7)} ${f(sy + 42)}" stroke="${acc}" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="${f(cx - 7)}" cy="${f(sy + 44)}" r="2" fill="${acc}"/><circle cx="${f(cx + 7)}" cy="${f(sy + 44)}" r="2" fill="${acc}"/>
      <path d="M ${f(cx - 24)} ${f(sy + 64)} L ${f(cx - 18)} ${f(sy + 84)} L ${f(cx + 18)} ${f(sy + 84)} L ${f(cx + 24)} ${f(sy + 64)}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity="0.7"/>`;
  }
  if (type === "shirt") {
    return `${scoop}<path d="M ${f(cx - neckHalf - 9)} ${f(sy + 3)} L ${f(cx - 5)} ${f(sy + 19)} L ${f(cx - 1)} ${f(sy + 9)} Z" fill="${acc}" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M ${f(cx + neckHalf + 9)} ${f(sy + 3)} L ${f(cx + 5)} ${f(sy + 19)} L ${f(cx + 1)} ${f(sy + 9)} Z" fill="${acc}" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M ${f(cx)} ${f(sy + 12)} L ${f(cx)} ${f(sy + 72)}" stroke="${col}" stroke-width="1.6" opacity="0.7"/>${buttons}${seam(-1)}${seam(1)}`;
  }
  if (type === "blouse") {
    return `${scoop}<path d="M ${f(cx - 12)} ${f(sy + 10)} Q ${f(cx)} ${f(sy + 25)} ${f(cx + 12)} ${f(sy + 10)}" fill="none" stroke="${acc}" stroke-width="2.2" stroke-linecap="round" opacity="0.9"/>${buttons}${seam(-1)}${seam(1)}`;
  }
  if (type === "dress" || type === "pinafore") {
    const pleats = t.ageGroup === "child"
      ? [-0.34, -0.17, 0, 0.17, 0.34].map((fx) => `<path d="M ${f(cx + fx * s * 0.78)} ${f(sy + 18)} L ${f(cx + fx * s)} ${f(sy + 44)}" fill="none" stroke="${col}" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/>`).join("")
      : "";
    return `${scoop}<path d="M ${f(cx - neckHalf - 10)} ${f(sy + 8)} Q ${f(cx)} ${f(sy + 30)} ${f(cx + neckHalf + 10)} ${f(sy + 8)}" fill="none" stroke="${acc}" stroke-width="2" stroke-linecap="round" opacity="0.85"/>${pleats}${seam(-1)}${seam(1)}`;
  }
  if (type === "kaftan") {
    return `<path d="M ${f(cx - neckHalf - 12)} ${f(sy + 8)} Q ${f(cx)} ${f(sy + 30)} ${f(cx + neckHalf + 12)} ${f(sy + 8)}" fill="none" stroke="${acc}" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M ${f(cx - neckHalf - 12)} ${f(sy + 8)} Q ${f(cx)} ${f(sy + 30)} ${f(cx + neckHalf + 12)} ${f(sy + 8)}" fill="none" stroke="${dark}" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="1 6"/>
      <path d="M ${f(cx)} ${f(sy + 26)} L ${f(cx)} ${f(sy + 82)}" stroke="${acc}" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>
      <path d="M ${f(cx - 12)} ${f(sy + 34)} L ${f(cx - 12)} ${f(sy + 48)} M ${f(cx + 12)} ${f(sy + 34)} L ${f(cx + 12)} ${f(sy + 48)}" stroke="${acc}" stroke-width="1.8" stroke-linecap="round" opacity="0.75"/>`;
  }
  if (type === "cardigan") {
    return `<path d="M ${f(cx - neckHalf - 12)} ${f(sy + 4)} L ${f(cx)} ${f(sy + 40)} L ${f(cx + neckHalf + 12)} ${f(sy + 4)} L ${f(cx + 8)} ${f(sy + 6)} L ${f(cx)} ${f(sy + 24)} L ${f(cx - 8)} ${f(sy + 6)} Z" fill="${acc}" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round"/>${buttons}${seam(-1)}${seam(1)}`;
  }
  if (type === "suit") {
    return `<path d="M ${f(cx - neckHalf - 12)} ${f(sy + 4)} L ${f(cx - 4)} ${f(sy + 34)} L ${f(cx)} ${f(sy + 20)} L ${f(cx - 12)} ${f(sy + 4)} Z" fill="${acc}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M ${f(cx + neckHalf + 12)} ${f(sy + 4)} L ${f(cx + 4)} ${f(sy + 34)} L ${f(cx)} ${f(sy + 20)} L ${f(cx + 12)} ${f(sy + 4)} Z" fill="${acc}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M ${f(cx)} ${f(sy + 18)} L ${f(cx - 5)} ${f(sy + 25)} L ${f(cx)} ${f(sy + 50)} L ${f(cx + 5)} ${f(sy + 25)} Z" fill="${t.outfit.pattern === "plain" ? "#7a2e40" : acc}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round"/>${seam(-1)}${seam(1)}`;
  }
  if (type === "scrubs") {
    // Health staff: a V-neck scrub top with contrast piping and a chest pocket.
    return `<path d="M ${f(cx - neckHalf - 6)} ${f(sy + 3)} L ${f(cx)} ${f(sy + 24)} L ${f(cx + neckHalf + 6)} ${f(sy + 3)}" fill="none" stroke="${acc}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M ${f(cx - neckHalf - 6)} ${f(sy + 3)} L ${f(cx)} ${f(sy + 24)} L ${f(cx + neckHalf + 6)} ${f(sy + 3)}" fill="none" stroke="${dark}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M ${f(cx + s * 0.34)} ${f(sy + 14)} L ${f(cx + s * 0.64)} ${f(sy + 14)} L ${f(cx + s * 0.64)} ${f(sy + 28)} L ${f(cx + s * 0.34)} ${f(sy + 28)} Z" fill="none" stroke="${col}" stroke-width="1.6" stroke-linejoin="round" opacity="0.75"/>
      <path d="M ${f(cx)} ${f(sy + 26)} L ${f(cx)} ${f(sy + 62)}" stroke="${col}" stroke-width="1.4" opacity="0.5"/>`;
  }
  if (type === "uniform") {
    // Service uniform: shirt collar, shoulder tabs and a badge.
    return `${scoop}<path d="M ${f(cx - neckHalf - 9)} ${f(sy + 3)} L ${f(cx - 5)} ${f(sy + 19)} L ${f(cx - 1)} ${f(sy + 9)} Z" fill="${acc}" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M ${f(cx + neckHalf + 9)} ${f(sy + 3)} L ${f(cx + 5)} ${f(sy + 19)} L ${f(cx + 1)} ${f(sy + 9)} Z" fill="${acc}" stroke="${dark}" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M ${f(cx)} ${f(sy + 12)} L ${f(cx)} ${f(sy + 56)}" stroke="${col}" stroke-width="1.6" opacity="0.7"/>${buttons}
      <path d="M ${f(cx - s * 0.88)} ${f(sy + 15)} L ${f(cx - s * 0.52)} ${f(sy + 9)}" stroke="${acc}" stroke-width="5" stroke-linecap="round"/>
      <path d="M ${f(cx + s * 0.88)} ${f(sy + 15)} L ${f(cx + s * 0.52)} ${f(sy + 9)}" stroke="${acc}" stroke-width="5" stroke-linecap="round"/>
      <circle cx="${f(cx - s * 0.42)}" cy="${f(sy + 36)}" r="4.4" fill="${acc}" stroke="${dark}" stroke-width="1.2"/>
      <path d="M ${f(cx - s * 0.42)} ${f(sy + 33)} l 0 5 M ${f(cx - s * 0.42 - 2)} ${f(sy + 36)} l 4 0" stroke="${dark}" stroke-width="1.1"/>`;
  }
  if (type === "overalls") {
    // Trade overalls: shoulder straps, a bib and a pocket.
    return `${scoop}<path d="M ${f(cx - neckHalf - 9)} ${f(sy + 4)} L ${f(cx - 14)} ${f(sy + 28)} M ${f(cx + neckHalf + 9)} ${f(sy + 4)} L ${f(cx + 14)} ${f(sy + 28)}" stroke="${acc}" stroke-width="5" stroke-linecap="round"/>
      <path d="M ${f(cx - 17)} ${f(sy + 26)} L ${f(cx + 17)} ${f(sy + 26)} L ${f(cx + 20)} ${f(sy + 62)} L ${f(cx - 20)} ${f(sy + 62)} Z" fill="${col}" fill-opacity="0.55" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M ${f(cx - 9)} ${f(sy + 38)} L ${f(cx + 9)} ${f(sy + 38)} L ${f(cx + 9)} ${f(sy + 52)} L ${f(cx - 9)} ${f(sy + 52)} Z" fill="none" stroke="${acc}" stroke-width="1.5" opacity="0.8"/>
      <circle cx="${f(cx - 15)}" cy="${f(sy + 28)}" r="2.5" fill="${acc}" stroke="${dark}" stroke-width="1"/>
      <circle cx="${f(cx + 15)}" cy="${f(sy + 28)}" r="2.5" fill="${acc}" stroke="${dark}" stroke-width="1"/>
      ${seam(-1)}${seam(1)}`;
  }
  if (type === "apron") {
    // Kitchen and shop apron: neck loop and a pale bib.
    return `<path d="M ${f(cx - neckHalf - 8)} ${f(sy + 6)} Q ${f(cx)} ${f(sy + 22)} ${f(cx + neckHalf + 8)} ${f(sy + 6)}" fill="none" stroke="${col}" stroke-width="4.6" stroke-linecap="round"/>
      <path d="M ${f(cx - 22)} ${f(sy + 24)} L ${f(cx + 22)} ${f(sy + 24)} L ${f(cx + 28)} ${f(sy + 70)} L ${f(cx - 28)} ${f(sy + 70)} Z" fill="${acc}" stroke="${dark}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M ${f(cx - 10)} ${f(sy + 38)} L ${f(cx + 10)} ${f(sy + 38)}" stroke="${col}" stroke-width="1.6" opacity="0.6" stroke-linecap="round"/>`;
  }
  if (type === "tee") {
    return `${scoop}<path d="M ${f(cx - 12)} ${f(sy + 30)} l 8 0 l 0 7 l -8 0 Z M ${f(cx + 4)} ${f(sy + 30)} l 8 0 l 0 7 l -8 0 Z" fill="${acc}" opacity="0.85"/>${seam(-1)}${seam(1)}`;
  }
  return `${scoop}${buttons}${seam(-1)}${seam(1)}`;
}

function accessoriesSvg(t: PortraitTraits, g: Geo): string {
  const { cx, cy, rx, ry, eyeY, eyeSep, eyeW, neckHalf, torsoTop: sy } = g;
  let out = "";
  if (t.glasses !== "none") {
    const r = eyeW + 3.4;
    if (t.glasses === "round") {
      out += `<circle cx="${f(cx - eyeSep)}" cy="${f(eyeY)}" r="${f(r)}" fill="#ffffff" fill-opacity="0.14" stroke="#2b2019" stroke-width="2.3"/>
        <circle cx="${f(cx + eyeSep)}" cy="${f(eyeY)}" r="${f(r)}" fill="#ffffff" fill-opacity="0.14" stroke="#2b2019" stroke-width="2.3"/>
        <path d="M ${f(cx - eyeSep + r)} ${f(eyeY - 1)} Q ${f(cx)} ${f(eyeY - 4)} ${f(cx + eyeSep - r)} ${f(eyeY - 1)}" fill="none" stroke="#2b2019" stroke-width="2.1"/>`;
    } else {
      out += `<rect x="${f(cx - eyeSep - r)}" y="${f(eyeY - r * 0.82)}" width="${f(r * 2)}" height="${f(r * 1.64)}" rx="4" fill="#ffffff" fill-opacity="0.14" stroke="#2b2019" stroke-width="2.3"/>
        <rect x="${f(cx + eyeSep - r)}" y="${f(eyeY - r * 0.82)}" width="${f(r * 2)}" height="${f(r * 1.64)}" rx="4" fill="#ffffff" fill-opacity="0.14" stroke="#2b2019" stroke-width="2.3"/>
        <path d="M ${f(cx - eyeSep + r)} ${f(eyeY - 1)} L ${f(cx + eyeSep - r)} ${f(eyeY - 1)}" stroke="#2b2019" stroke-width="2.1"/>`;
    }
    out += `<path d="M ${f(cx - eyeSep - r)} ${f(eyeY - 1)} L ${f(cx - rx * 0.98)} ${f(eyeY - 3)} M ${f(cx + eyeSep + r)} ${f(eyeY - 1)} L ${f(cx + rx * 0.98)} ${f(eyeY - 3)}" stroke="#2b2019" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (t.earrings) {
    const earX = cx + rx * 0.99;
    const earY = cy + ry * 0.3;
    out += `<circle cx="${f(cx - earX + cx)}" cy="${f(earY + 5)}" r="3" fill="none" stroke="#e2b04a" stroke-width="2"/>
      <circle cx="${f(earX)}" cy="${f(earY + 5)}" r="3" fill="none" stroke="#e2b04a" stroke-width="2"/>`;
  }
  if (t.necklace) {
    const ny = sy + 11;
    out += `<path d="M ${f(cx - neckHalf - 8)} ${f(ny - 2)} Q ${f(cx)} ${f(ny + 16)} ${f(cx + neckHalf + 8)} ${f(ny - 2)}" fill="none" stroke="#e2b04a" stroke-width="1.9" stroke-linecap="round"/>
      <circle cx="${f(cx)}" cy="${f(ny + 6)}" r="2.6" fill="#e2b04a" stroke="${OUT}" stroke-width="1"/>`;
  }
  return out;
}

function markSvg(t: PortraitTraits, g: Geo): string {
  if (t.mark === "none") return "";
  const { cx, cy, rx, ry, noseY } = g;
  if (t.mark === "mole") {
    const side = t.faceShape % 2 === 0 ? 1 : -1;
    return `<circle cx="${f(cx + side * rx * 0.45)}" cy="${f(cy + ry * 0.2)}" r="1.8" fill="${t.skin.shade}" opacity="0.85"/>`;
  }
  const dots: string[] = [];
  for (let i = -1; i <= 1; i++) {
    dots.push(`<circle cx="${f(cx + i * rx * 0.16)}" cy="${f(noseY + 1 + (i === 0 ? -1.6 : 0))}" r="1.05" fill="${t.skin.shade}" opacity="0.75"/>`);
    dots.push(`<circle cx="${f(cx - rx * 0.44 + i * 3.4)}" cy="${f(noseY + 5)}" r="1" fill="${t.skin.shade}" opacity="0.65"/>`);
    dots.push(`<circle cx="${f(cx + rx * 0.44 + i * 3.4)}" cy="${f(noseY + 5)}" r="1" fill="${t.skin.shade}" opacity="0.65"/>`);
  }
  return dots.join("");
}

export function renderPortrait(t: PortraitTraits, options?: { bare?: boolean }): string {
  const bare = Boolean(options?.bare);
  const g = portraitGeometryFor(t);
  const { cx, cy, rx, ry, eyeY, eyeSep, browY, torsoTop } = g;
  const skin = t.skin;
  const uid = hashText(`${t.seed}|${t.id}`).toString(36);
  const head = headPath(g);
  const torso = torsoPath(g);
  const bgId = `bg-${uid}`;
  const haloId = `halo-${uid}`;
  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="35 18 170 170" width="240" height="240" data-npc="${esc(t.id)}" data-age-group="${t.ageGroup}" data-gender="${t.gender}" data-work="${t.workKind}" data-look="${t.outfitType}:${t.outfit.pattern}:${t.outfit.label}" data-seed="${esc(t.seed)}">`,
    `<defs>
      <linearGradient id="${bgId}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bg[0]}"/><stop offset="1" stop-color="${t.bg[1]}"/></linearGradient>
      <linearGradient id="${haloId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.55"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.05"/></linearGradient>
      <clipPath id="tc-${uid}"><path d="${torso}"/></clipPath>
      <clipPath id="hc-${uid}"><path d="${head}"/></clipPath>
    </defs>`,
  );

  // Backdrop. A bare cut-out has a transparent background so it can sit
  // inside a story scene.
  if (!bare) {
    parts.push(`<rect width="240" height="240" fill="url(#${bgId})"/>`);
    parts.push(`<circle cx="${f(cx)}" cy="${f(cy + 8)}" r="98" fill="url(#${haloId})"/>`);
    parts.push(`<circle cx="${f(cx)}" cy="${f(cy + 8)}" r="88" fill="#ffffff" opacity="0.2"/>`);
    if (t.bgRoll % 3 === 0) {
      parts.push(`<circle cx="34" cy="206" r="26" fill="${t.outfit.primary}" opacity="0.16"/><circle cx="212" cy="40" r="20" fill="${t.outfit.secondary}" opacity="0.14"/>`);
    } else if (t.bgRoll % 3 === 1) {
      parts.push(`<path d="M0 188 Q60 168 120 186 T240 182 L240 240 L0 240 Z" fill="${t.outfit.primary}" opacity="0.12"/>`);
    } else {
      parts.push(`<path d="M24 24 h26 M24 32 h16" stroke="${t.outfit.secondary}" stroke-width="3" stroke-linecap="round" opacity="0.15"/><circle cx="210" cy="206" r="22" fill="none" stroke="${t.outfit.primary}" stroke-width="5" opacity="0.14"/>`);
    }
  }

  // Clothing base, pattern and shading.
  parts.push(`<path d="${torso}" fill="${t.outfit.primary}" stroke="${OUT}" stroke-width="2.5" stroke-linejoin="round"/>`);
  parts.push(`<g clip-path="url(#tc-${uid})">`);
  if (t.outfit.pattern === "stripes") {
    for (let y = torsoTop + 10; y < 244; y += 13) {
      parts.push(`<rect x="58" y="${y}" width="124" height="5" fill="${t.outfit.accent}" opacity="0.2"/>`);
    }
  } else if (t.outfit.pattern === "dots") {
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 7; col++) {
        const x = 72 + col * 16 + (row % 2) * 8;
        const y = torsoTop + 14 + row * 16;
        parts.push(`<circle cx="${x}" cy="${y}" r="2.3" fill="${t.outfit.accent}" opacity="0.32"/>`);
      }
    }
  } else if (t.outfit.pattern === "ankara") {
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) {
        const x = 74 + col * 23 + (row % 2) * 10;
        const y = torsoTop + 16 + row * 20;
        parts.push(`<circle cx="${x}" cy="${y}" r="5.4" fill="none" stroke="${t.outfit.accent}" stroke-width="2" opacity="0.34"/><circle cx="${x}" cy="${y}" r="1.8" fill="${t.outfit.secondary}" opacity="0.5"/>`);
      }
    }
  }
  parts.push(`<path d="M ${f(cx - g.shoulder)} 240 C ${f(cx - g.shoulder * 0.9)} 208, ${f(cx - g.shoulder * 0.5)} 178, ${f(cx - 12)} 166 L ${f(cx - 20)} 240 Z" fill="${t.outfit.secondary}" opacity="0.3"/>`);
  parts.push(`<ellipse cx="${f(cx)}" cy="${f(torsoTop + 6)}" rx="${f(g.neckHalf + 16)}" ry="9" fill="#000000" opacity="0.12"/>`);
  parts.push(`</g>`);

  // Hair behind the head.
  parts.push(hairBack(t, g));

  // Neck.
  const neckTop = cy + ry - 7;
  const neckBottom = torsoTop + g.neckDip - 2;
  parts.push(
    `<path d="M ${f(cx - g.neckHalf)} ${f(neckTop)} L ${f(cx - g.neckHalf)} ${f(neckBottom - 3)} Q ${f(cx)} ${f(neckBottom + 5)} ${f(cx + g.neckHalf)} ${f(neckBottom - 3)} L ${f(cx + g.neckHalf)} ${f(neckTop)} Z" fill="${skin.base}" stroke="${OUT}" stroke-width="2.1" stroke-linejoin="round"/>`,
    `<path d="M ${f(cx + g.neckHalf * 0.15)} ${f(neckTop)} L ${f(cx + g.neckHalf * 0.15)} ${f(neckBottom)} Q ${f(cx + g.neckHalf)} ${f(neckBottom - 4)} ${f(cx + g.neckHalf)} ${f(neckBottom - 8)} L ${f(cx + g.neckHalf)} ${f(neckTop)} Z" fill="${skin.shade}" opacity="0.35"/>`,
  );

  // Ears.
  const earX = cx + rx * 0.99;
  const earY = cy + ry * 0.14;
  const earRx = rx * 0.16;
  const earRy = ry * 0.24;
  parts.push(
    `<ellipse cx="${f(cx - earX + cx)}" cy="${f(earY)}" rx="${f(earRx)}" ry="${f(earRy)}" fill="${skin.base}" stroke="${OUT}" stroke-width="2"/>`,
    `<ellipse cx="${f(earX)}" cy="${f(earY)}" rx="${f(earRx)}" ry="${f(earRy)}" fill="${skin.base}" stroke="${OUT}" stroke-width="2"/>`,
    `<path d="M ${f(cx - earX + cx + 1)} ${f(earY - 3)} Q ${f(cx - earX + cx - 2)} ${f(earY + 3)} ${f(cx - earX + cx + 1)} ${f(earY + 6)} M ${f(earX - 1)} ${f(earY - 3)} Q ${f(earX + 2)} ${f(earY + 3)} ${f(earX - 1)} ${f(earY + 6)}" fill="none" stroke="${skin.shade}" stroke-width="1.4" stroke-linecap="round" opacity="0.8"/>`,
  );

  // Head and controlled shading.
  parts.push(`<path d="${head}" fill="${skin.base}" stroke="${OUT}" stroke-width="2.6" stroke-linejoin="round"/>`);
  parts.push(`<g clip-path="url(#hc-${uid})">`);
  parts.push(`<ellipse cx="${f(cx + rx * 0.66)}" cy="${f(cy + ry * 0.24)}" rx="${f(rx * 0.5)}" ry="${f(ry * 0.78)}" fill="${skin.shade}" opacity="0.3"/>`);
  parts.push(`<ellipse cx="${f(cx - rx * 0.36)}" cy="${f(cy - ry * 0.42)}" rx="${f(rx * 0.44)}" ry="${f(ry * 0.3)}" fill="${skin.light}" opacity="0.28"/>`);
  if (t.ageGroup === "toddler" || t.ageGroup === "child") {
    parts.push(`<ellipse cx="${f(cx - rx * 0.56)}" cy="${f(cy + ry * 0.34)}" rx="${f(rx * 0.27)}" ry="${f(ry * 0.14)}" fill="${skin.cheek}" opacity="0.32"/>`);
    parts.push(`<ellipse cx="${f(cx + rx * 0.56)}" cy="${f(cy + ry * 0.34)}" rx="${f(rx * 0.27)}" ry="${f(ry * 0.14)}" fill="${skin.cheek}" opacity="0.32"/>`);
  }
  parts.push(`</g>`);

  // Face features.
  parts.push(wrinklesSvg(t, g));
  parts.push(browSvg(cx - eyeSep, browY, t, g, -1));
  parts.push(browSvg(cx + eyeSep, browY, t, g, 1));
  parts.push(eyeSvg(cx - eyeSep, eyeY, t, g, -1));
  parts.push(eyeSvg(cx + eyeSep, eyeY, t, g, 1));
  parts.push(noseSvg(t, g));
  parts.push(facialHairSvg(t, g));
  parts.push(mouthSvg(t, g));
  parts.push(markSvg(t, g));

  // Front hair and headwear.
  parts.push(hairFront(t, g));
  if (t.headwear === "gele" && t.gender === "female") {
    parts.push(geleSvg(t, g));
  }
  if (t.headwear === "cap" && t.gender === "male" && t.hairStyle !== "gele") {
    const capColor = t.outfit.secondary;
    const bandColor = t.outfit.accent;
    // A flat-topped traditional cap with a band and small tassel. It sits on
    // the crown so it reads as a cap, not a head tie.
    parts.push(`<path d="M ${f(cx - rx * 0.82)} ${f(cy - ry * 0.66)} L ${f(cx - rx * 0.68)} ${f(cy - ry * 1.24)} Q ${f(cx)} ${f(cy - ry * 1.38)} ${f(cx + rx * 0.68)} ${f(cy - ry * 1.24)} L ${f(cx + rx * 0.82)} ${f(cy - ry * 0.66)} Q ${f(cx)} ${f(cy - ry * 0.52)} ${f(cx - rx * 0.82)} ${f(cy - ry * 0.66)} Z" fill="${capColor}" stroke="${OUT}" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M ${f(cx - rx * 0.86)} ${f(cy - ry * 0.66)} Q ${f(cx)} ${f(cy - ry * 0.5)} ${f(cx + rx * 0.86)} ${f(cy - ry * 0.66)} L ${f(cx + rx * 0.9)} ${f(cy - ry * 0.54)} Q ${f(cx)} ${f(cy - ry * 0.38)} ${f(cx - rx * 0.9)} ${f(cy - ry * 0.54)} Z" fill="${bandColor}" stroke="${OUT}" stroke-width="2"/>
      <path d="M ${f(cx - rx * 0.5)} ${f(cy - ry * 1.24)} Q ${f(cx)} ${f(cy - ry * 1.36)} ${f(cx + rx * 0.5)} ${f(cy - ry * 1.24)}" fill="none" stroke="${bandColor}" stroke-width="3"/>
      <path d="M ${f(cx)} ${f(cy - ry * 1.32)} q ${f(rx * 0.06)} ${f(-ry * 0.1)} ${f(rx * 0.12)} ${f(-ry * 0.16)}" fill="none" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="${f(cx + rx * 0.13)}" cy="${f(cy - ry * 1.5)}" r="3.2" fill="${bandColor}" stroke="${OUT}" stroke-width="1.4"/>`);
  }

  // Accessories and garment trim.
  parts.push(accessoriesSvg(t, g));
  parts.push(garmentDetails(t, g));

  parts.push(`</svg>`);
  return parts.join("");
}

interface PortraitResult {
  svg: string;
  etag: string;
}

const CACHE_LIMIT = 700;
const cache = new Map<string, PortraitResult>();

/** Get or build the cached portrait for one player character. The seed is saved once. */
export function portraitForPlayer(playerId: string, bare = false): PortraitResult | null {
  const id = String(playerId ?? "").trim();
  if (!id) return null;
  const row = db
    .prepare(
      `SELECT c.id AS character_id, c.first_name, c.surname, c.age, c.birth_year, c.gender, c.face, c.skin_tone, c.hair, c.attire,
              c.portrait_seed, c.portrait_version, s.now AS save_now
       FROM characters c JOIN players p ON p.id = c.player_id
       LEFT JOIN saves s ON s.player_id = p.id
       WHERE p.id = ?`,
    )
    .get(id) as
    | {
        character_id: string;
        first_name: string;
        surname: string;
        age: number | null;
        birth_year: number | null;
        gender: string | null;
        face: string | null;
        skin_tone: string | null;
        hair: string | null;
        attire: string | null;
        portrait_seed: string | null;
        portrait_version: number | null;
        save_now: string | null;
      }
    | undefined;
  if (!row) return null;
  const name = `${row.first_name ?? ""} ${row.surname ?? ""}`.trim();
  let seed = row.portrait_seed ? String(row.portrait_seed) : "";
  if (!seed) {
    const a = hashText(`${row.character_id}|${name}`).toString(36);
    const b = hashText(`portrait-player-v1|${row.character_id}`).toString(36);
    seed = `${a}${b}`;
    db.prepare("UPDATE characters SET portrait_seed = ? WHERE id = ? AND portrait_seed IS NULL").run(seed, row.character_id);
  }
  // The character ages with the game year, using the same rule as the state.
  const storedAge = Number(row.age);
  let age = Number.isFinite(storedAge) && storedAge >= 0 ? storedAge : 25;
  const birth = Number(row.birth_year);
  if (Number.isFinite(birth) && row.save_now) {
    const year = new Date(String(row.save_now)).getUTCFullYear();
    if (Number.isFinite(year)) age = Math.max(0, year - birth);
  }
  const gender = inferGender(String(row.first_name ?? ""), row.gender, true);
  const version = Number(row.portrait_version ?? 1);
  const face = String(row.face ?? "");
  const skinTone = String(row.skin_tone ?? "");
  const hair = String(row.hair ?? "");
  const attire = String(row.attire ?? "");
  const group = ageGroupFor(age);
  const key = `${row.character_id}|${seed}|${version}|s${PORTRAIT_STYLE}|${group}|${gender}|${face}|${skinTone}|${hair}|${attire}${bare ? "|bare" : ""}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const traits = playerTraitsFor({
    id: String(row.character_id),
    seed,
    name,
    age,
    gender,
    face,
    skinTone,
    hair,
    attire,
  });
  const svg = renderPortrait(traits, { bare });
  const result: PortraitResult = { svg, etag: `"${hashText(key).toString(36)}-${version}-s${PORTRAIT_STYLE}"` };
  cache.set(key, result);
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return result;
}

/** Render a portrait from unsaved character-creation picks. Not stored or cached. */
export function portraitPreview(input: {
  name: string;
  age: number;
  gender: string;
  face: string;
  skinTone: string;
  hair: string;
  attire: string;
}): PortraitResult {
  const name = String(input.name ?? "New Player").slice(0, 60) || "New Player";
  const gender: PortraitGender = input.gender === "female" ? "female" : "male";
  const seed = `${hashText(`player-preview|${name}|${input.face}|${input.skinTone}|${input.hair}|${input.attire}`).toString(36)}`;
  const traits = playerTraitsFor({
    id: "player-preview",
    seed,
    name,
    age: Number(input.age) || 25,
    gender,
    face: input.face,
    skinTone: input.skinTone,
    hair: input.hair,
    attire: input.attire,
  });
  const svg = renderPortrait(traits);
  const key = JSON.stringify([PORTRAIT_STYLE, name, traits.ageGroup, gender, input.face, input.skinTone, input.hair, input.attire]);
  return { svg, etag: `"${hashText(key).toString(36)}-preview-s${PORTRAIT_STYLE}"` };
}

/** Get or build the cached portrait for one NPC. The seed is saved once. */
export function portraitForNpc(npcId: string, bare = false): PortraitResult | null {
  const id = String(npcId ?? "").trim();
  if (!id) return null;
  const row = db
    .prepare("SELECT id, name, role, age, gender, portrait_seed, portrait_version FROM npcs WHERE id = ?")
    .get(id) as
    | { id: string; name: string; role: string | null; age: number | null; gender: string | null; portrait_seed: string | null; portrait_version: number | null }
    | undefined;
  if (!row) return null;
  let seed = row.portrait_seed ? String(row.portrait_seed) : "";
  if (!seed) {
    const a = hashText(`${row.id}|${row.name}`).toString(36);
    const b = hashText(`portrait-v1|${row.id}`).toString(36);
    seed = `${a}${b}`;
    db.prepare("UPDATE npcs SET portrait_seed = ? WHERE id = ? AND portrait_seed IS NULL").run(seed, row.id);
  }
  const rawAge = Number(row.age);
  const age = Number.isFinite(rawAge) && rawAge >= 0 ? rawAge : 25;
  const group = ageGroupFor(age);
  const gender = inferGender(String(row.name), row.gender);
  const version = Number(row.portrait_version ?? 1);
  const workKind = workKindFor(row.role);
  const key = `${row.id}|${seed}|${version}|s${PORTRAIT_STYLE}|${group}|${gender}|${workKind}${bare ? "|bare" : ""}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const traits = traitsFor(seed, String(row.id), String(row.name), age, gender, row.role ?? "");
  const svg = renderPortrait(traits, { bare });
  const result: PortraitResult = { svg, etag: `"${hashText(key).toString(36)}-${version}-s${PORTRAIT_STYLE}"` };
  cache.set(key, result);
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return result;
}
