// Fake crowd at a location: deterministic people who fill the place during its
// opening hours. They change through the day, they are never stored, and they
// cannot be talked to. The player's real contacts always stay in front.
import { locationOpenAt } from "./world.ts";

export interface CrowdPerson {
  id: string;
  name: string;
  role: string;
  activity: string;
}

export interface LocationCrowd {
  location_id: string;
  open: boolean;
  /** Real contacts present plus fake crowd. */
  total: number;
  /** Number of fake crowd people only. */
  crowd: number;
  people: CrowdPerson[];
}

export type CrowdKind =
  | "mall"
  | "market"
  | "park"
  | "church"
  | "mosque"
  | "school"
  | "health"
  | "hotel"
  | "sport"
  | "home"
  | "general";

const PARKS = new Set([
  "cedar-green-park",
  "palm-grove-family-park",
  "unity-community-park",
  "new-market-pocket-gardens",
  "railway-recreation-ground",
  "riverside-community-green",
  "central-civic-gardens",
  "metropolitan-botanical-garden",
  "lagoonfront-promenade",
  "city-recreation-grounds",
]);

const MALLS = new Set(["meridian-galleria", "palm-grove-plaza", "unity-shopping-arcade"]);

const HOMES = new Set([
  "ogene-villa",
  "akinola-court",
  "bode-close",
  "riverside-court",
  "eko-terraces",
  "palm-grove-montessori",
  "neighbours",
]);

export function crowdKindOf(locationId: string): CrowdKind {
  if (MALLS.has(locationId)) return "mall";
  if (PARKS.has(locationId)) return "park";
  if (/mosque/.test(locationId)) return "mosque";
  if (/church|chapel/.test(locationId)) return "church";
  if (/hotel|-suites$/.test(locationId)) return "hotel";
  if (locationId.includes("market") || locationId === "central-arcade") return "market";
  if (/school|nursery|primary|secondary|college|academy|vocational/.test(locationId)) return "school";
  if (/hospital|clinic|health|pharmacy/.test(locationId)) return "health";
  if (/stadium|sports|fitness/.test(locationId)) return "sport";
  if (HOMES.has(locationId)) return "home";
  return "general";
}

/**
 * How many people the place should hold at this hour. Busy places (malls,
 * parks, markets and places of worship) swell at peak times and on weekends.
 */
export function crowdHeadcount(kind: CrowdKind, hour: number, weekend: boolean, day: number): number {
  switch (kind) {
    case "mall": {
      let n = 16;
      if (hour >= 11 && hour < 15) n += 7;
      if (hour >= 17 && hour < 21) n += 9;
      if (weekend) n += 6;
      return n;
    }
    case "park": {
      let n = 12;
      if (hour >= 6 && hour < 9) n += 4;
      if (hour >= 16 && hour < 20) n += 6;
      if (weekend) n += 7;
      return n;
    }
    case "church": {
      // Main service on Sunday morning; quiet during the week.
      if (day === 0 && hour >= 7 && hour < 13) return 34;
      if (hour >= 7 && hour < 9) return 15;
      return 10;
    }
    case "mosque": {
      let n = 10;
      // Friday Jumu'ah is the big gathering; daily prayers add a crowd too.
      if (day === 5 && hour >= 12 && hour < 14) n += 24;
      if ((hour >= 5 && hour < 7) || (hour >= 12 && hour < 14) || (hour >= 16 && hour < 19)) n += 7;
      return n;
    }
    case "market": {
      let n = 14;
      if (hour >= 9 && hour < 16) n += 6;
      if (hour >= 16 && hour < 20) n += 5;
      if (weekend) n += 4;
      return n;
    }
    case "hotel":
      return hour >= 18 || hour < 1 ? 15 : 11;
    case "health":
      return 12;
    case "school":
      return hour >= 9 && hour < 14 ? 16 : 10;
    case "sport":
      return (hour >= 16 && hour < 20) || weekend ? 16 : 10;
    case "home":
      return 10;
    default: {
      let n = 10;
      if (hour >= 10 && hour < 15) n += 3;
      if (weekend) n += 2;
      return n;
    }
  }
}

const FIRST_NAMES = [
  "Abigail", "Adebayo", "Adaeze", "Adanna", "Aisha", "Akpan", "Amaka", "Amina", "Anita",
  "Bashir", "Beatrice", "Bello", "Blessing", "Catherine", "Charles", "Chiamaka", "Chidi",
  "Chinelo", "Chinedu", "Chioma", "Christine", "Daniel", "Dapo", "David", "Doris",
  "Edward", "Emeka", "Emmanuel", "Eric", "Esther", "Fatima", "Femi", "Folake", "Funmi",
  "Grace", "Hadiza", "Halima", "Hauwa", "Henry", "Ibe", "Ibrahim", "Ifeanyi", "Ifeoma",
  "Ify", "Ikechukwu", "Isah", "Joseph", "Kenneth", "Kemi", "Kunle", "Lami", "Lola",
  "Martha", "Mary", "Michael", "Musa", "Ngozi", "Nkechi", "Nnamdi", "Obinna", "Olumide",
  "Patience", "Paul", "Precious", "Rachael", "Rachel", "Ramatu", "Ruth", "Safiya", "Samuel",
  "Segun", "Steven", "Suleiman", "Theresa", "Thomas", "Timothy", "Titilayo", "Tunde",
  "Victor", "Vincent", "Yetunde", "Yusuf", "Zainab",
];

const LAST_NAMES = [
  "Ade", "Adebayo", "Adegoke", "Adeleke", "Adeniyi", "Adeoti", "Adeyemi", "Afolabi",
  "Ajayi", "Akin", "Akintola", "Aliyu", "Anyanwu", "Atse", "Awolowo", "Bakare",
  "Balogun", "Bassey", "Bello", "Bitrus", "Danjuma", "Duru", "Eze", "Fashola",
  "Garba", "Ibrahim", "Ige", "Ikhide", "Iroko", "Ita", "Iyabo", "Ndukwe",
  "Nwachukwu", "Nwankwo", "Nweze", "Nwosu", "Obi", "Ogbonna", "Oghene", "Ogunleye",
  "Ojo", "Okafor", "Okeke", "Okonkwo", "Okoro", "Olawale", "Olurin", "Osei",
  "Otu", "Oyedele", "Sadiq", "Salami", "Sanni", "Sule", "Suleiman", "Uche",
  "Udoh", "Umar", "Umeh", "Yakubu", "Zakari", "Zubairu", "Chukwu", "Lawal",
];

const ROLES: Record<CrowdKind, string[]> = {
  mall: ["Shopper", "Shopper", "Window shopper", "Family outing", "Teenager", "Shopper"],
  market: ["Shopper", "Trader", "Porter", "Shopper", "Vendor", "Delivery rider"],
  park: ["Jogger", "Parent with children", "Couple on a walk", "Elder resting", "Cyclist", "Dog walker", "Visitor"],
  church: ["Worshipper", "Worshipper", "Usher", "Choir member", "Visitor", "Worshipper"],
  mosque: ["Worshipper", "Worshipper", "Worshipper", "Quran student", "Elder", "Visitor"],
  school: ["Parent", "Visitor", "Student", "Teacher", "Guard", "Parent"],
  health: ["Patient", "Patient", "Visitor", "Nurse", "Attendant", "Patient"],
  hotel: ["Guest", "Guest", "Visitor", "Traveller", "Guest", "Waiter"],
  sport: ["Spectator", "Player", "Runner", "Coach", "Fan", "Visitor"],
  home: ["Neighbour", "Child at play", "Resident", "Visitor", "Neighbour", "Resident"],
  general: ["Visitor", "Customer", "Clerk", "Passer-by", "In a meeting", "Attendant"],
};

const ACTIVITIES: Record<CrowdKind, string[]> = {
  mall: ["browsing the shops", "queueing at the food court", "trying on shoes", "buying groceries", "looking at phones"],
  market: ["haggling over prices", "buying foodstuffs", "loading a cart", "calling for customers", "carrying a bag"],
  park: ["walking the path", "sitting on a bench", "playing with a ball", "jogging past", "resting in the shade", "taking photos"],
  church: ["waiting for service", "singing in the choir", "finding a seat", "praying quietly", "greeting friends"],
  mosque: ["praying", "waiting for prayer", "reading the Quran", "washing for prayer", "greeting neighbours"],
  school: ["waiting at the gate", "walking to class", "meeting a teacher", "collecting a child", "standing near the office"],
  health: ["waiting to be seen", "sitting in the queue", "collecting medicine", "visiting a patient", "talking to a nurse"],
  hotel: ["checking in", "waiting in the lobby", "collecting a key", "sitting at the bar", "arriving with luggage"],
  sport: ["watching a match", "warming up", "stretching on the field", "cheering on a team", "waiting to play"],
  home: ["chatting outside", "walking home", "playing outside", "visiting a neighbour", "sitting on the step"],
  general: ["waiting in the queue", "handling paperwork", "talking to staff", "passing through", "waiting for a turn"],
};

function hash32(text: string): number {
  let hash = 2166136261;
  for (const ch of text) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Fake crowd for one location at this moment. The number and names change
 * through the day. When real contacts are present, fake crowd is always at
 * least 55% of everyone shown.
 */
export function locationCrowdAt(
  locationId: string,
  now: string,
  realPresent: number,
  holiday = false,
): LocationCrowd {
  const open = locationOpenAt(locationId, now, holiday);
  const real = Math.max(0, Math.floor(realPresent));
  if (!open) {
    return { location_id: locationId, open: false, total: real, crowd: 0, people: [] };
  }
  const date = new Date(now);
  const hour = date.getUTCHours();
  const minute = date.getUTCMinutes();
  const day = date.getUTCDay();
  const weekend = day === 0 || day === 6;
  const kind = crowdKindOf(locationId);
  const base = Math.max(10, crowdHeadcount(kind, hour, weekend, day));
  // A gentle wave shifts the crowd size through the day.
  const wave = Math.round(Math.sin(((hour + minute / 60) * Math.PI) / 6 + (hash32(locationId) % 7)) * 2);
  const target = Math.max(10, base + wave);
  // Fake crowd must be at least 55% of everyone shown. 0.55 / 0.45 = 11 / 9.
  const fakeMin = Math.ceil((real * 11) / 9);
  const crowd = Math.max(target - real, fakeMin, 0);
  const bucket = Math.floor(minute / 20);
  const dayKey = now.slice(0, 10);
  const roles = ROLES[kind];
  const activities = ACTIVITIES[kind];
  const used = new Set<string>();
  const people: CrowdPerson[] = [];
  for (let i = 0; i < crowd; i += 1) {
    let salt = 0;
    let name = "";
    do {
      const seed = hash32(`${locationId}|${dayKey}|${bucket}|${i}|${salt}`);
      const first = FIRST_NAMES[seed % FIRST_NAMES.length];
      const last = LAST_NAMES[Math.floor(seed / 97) % LAST_NAMES.length];
      name = `${first} ${last}`;
      salt += 1;
    } while (used.has(name) && salt < 12);
    used.add(name);
    const seed = hash32(`${locationId}|${dayKey}|${bucket}|${i}`);
    const role = roles[seed % roles.length];
    const activity = activities[Math.floor(seed / 131) % activities.length];
    people.push({
      id: `crowd-${hash32(`${locationId}|${dayKey}|${bucket}|${i}`).toString(16)}`,
      name,
      role,
      activity,
    });
  }
  return { location_id: locationId, open: true, total: real + people.length, crowd: people.length, people };
}
