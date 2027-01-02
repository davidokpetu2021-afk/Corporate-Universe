// Explicit gender for every first name used by the city's NPCs and name pools.
// Names are kept unambiguous: each first name belongs to one gender only.
// English names are included where a local name was unisex.

export type NpcGender = "male" | "female";

const FEMALE = new Set([
  "abigail", "ada", "adaeze", "adanna", "aisha", "amaka", "amara", "amina", "amber", "bola", "rita",
  "beatrice", "bimpe", "bisi", "blessing", "catherine", "chiamaka", "chika", "chinasa", "chinelo",
  "chinwe", "chioma", "crystal", "cynthia", "doris", "ebere", "esther", "evelyn", "fatima",
  "folake", "funmi", "gloria", "grace", "hadiza", "halima", "hauwa", "helen", "ifeoma",
  "ify", "joy", "juliet", "kemi", "lami", "mary", "mmena", "nkechi", "nneka", "ngozi",
  "patience", "precious", "rachel", "ramatu", "rebecca", "rosemary", "ruth", "safiya",
  "sapphire", "sarah", "temilade", "titilayo", "yewande", "yetunde", "zainab", "zara",
]);

const MALE = new Set([
  "abdul", "abdulrahman", "ade", "adebayo", "akpan", "babatunde", "bashir", "bello", "tobi",
  "charles", "chidi", "chinedu", "chuka", "dapo", "daniel", "david", "edward", "emeka", "emmanuel",
  "eric", "femi", "godwin", "henry", "ibe", "ibrahim", "ifeanyi", "ike", "isah", "izu", "joseph",
  "kenneth", "kola", "kunle", "matthew", "michael", "musa", "nnamdi", "obinna", "olumide",
  "patrick", "paul", "peter", "richard", "samuel", "sani", "segun", "stephen", "suleiman",
  "thomas", "tobias", "tunde", "victor", "yakubu", "yemi", "yusuf",
]);

const TITLES = new Set(["chief", "dr", "mr", "mrs", "ms", "miss", "pastor", "imam", "prof", "sir", "alhaji", "hajia", "engr", "pa"]);

function firstOf(name: string): string {
  const words = String(name ?? "").trim().split(/\s+/);
  const first = words.find((w) => w && !TITLES.has(w.toLowerCase().replace(/\.$/, "")));
  return first?.toLowerCase() ?? "";
}

/** Return the known gender for an NPC first name, or null if the name is unknown. */
export function genderForNpcName(name: string): NpcGender | null {
  const first = firstOf(name);
  if (FEMALE.has(first)) return "female";
  if (MALE.has(first)) return "male";
  return null;
}

/** Gender for any NPC name. Unknown names fall back to a simple name ending. */
export function genderForNpc(name: string): NpcGender {
  const known = genderForNpcName(name);
  if (known) return known;
  const first = firstOf(name);
  if (first.endsWith("a") && first.length > 3) return "female";
  return "male";
}

/** Gender for an NPC record. A known first name wins, then a valid stored
 *  gender, then the simple name-end fallback. The portrait uses the same rule. */
export function genderForNpcRecord(name: string, stored?: unknown): NpcGender {
  const known = genderForNpcName(name);
  if (known) return known;
  const s = String(stored ?? "").trim().toLowerCase();
  if (s === "female" || s === "f") return "female";
  if (s === "male" || s === "m") return "male";
  return genderForNpc(name);
}

/** List of every gendered first name and its gender. */
export function npcNameGenderTable(): Record<string, NpcGender> {
  const table: Record<string, NpcGender> = {};
  for (const name of FEMALE) table[name] = "female";
  for (const name of MALE) table[name] = "male";
  return table;
}

/** True when a first name is only used for one gender. */
export function isUnisexName(first: string): boolean {
  const key = String(first ?? "").trim().toLowerCase();
  return FEMALE.has(key) && MALE.has(key);
}
