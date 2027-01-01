// Static world definition. Shared by the server (seeding + rules) and served to
// the client through /api/config so both sides agree on ids and labels.

export type AttributeKey =
  | "intelligence"
  | "communication"
  | "leadership"
  | "negotiation"
  | "creativity"
  | "networking"
  | "discipline"
  | "professionalism";

export const ATTRIBUTE_KEYS: AttributeKey[] = [
  "intelligence",
  "communication",
  "leadership",
  "negotiation",
  "creativity",
  "networking",
  "discipline",
  "professionalism",
];

export const WORLD_ID = "world.lekota.1";
export const CITY_NAME = "Lekota";
export const CURRENCY = "NGN";
export const START_TIME = "2026-01-05T08:00:00.000Z";
export const BASE_ATTRIBUTE = 38;
export const ALLOCATION_POINTS = 14;

export interface PersonalityDef {
  id: string;
  name: string;
  blurb: string;
  bonuses: Partial<Record<AttributeKey, number>>;
}

export const PERSONALITIES: PersonalityDef[] = [
  {
    id: "ambitious",
    name: "Ambitious",
    blurb: "You chase the next rung. Titles and targets drive you.",
    bonuses: { leadership: 3, negotiation: 2, discipline: 1 },
  },
  {
    id: "diplomatic",
    name: "Diplomatic",
    blurb: "You keep rooms calm and doors open.",
    bonuses: { communication: 3, professionalism: 2, networking: 1 },
  },
  {
    id: "analytical",
    name: "Analytical",
    blurb: "You trust the numbers before the room.",
    bonuses: { intelligence: 3, discipline: 2, professionalism: 1 },
  },
  {
    id: "bold",
    name: "Bold",
    blurb: "You move first and argue later.",
    bonuses: { negotiation: 3, leadership: 2, creativity: 1 },
  },
  {
    id: "cautious",
    name: "Cautious",
    blurb: "You protect the downside before the upside.",
    bonuses: { discipline: 3, intelligence: 2, professionalism: 1 },
  },
  {
    id: "charismatic",
    name: "Charismatic",
    blurb: "People remember you after one meeting.",
    bonuses: { networking: 3, communication: 2, creativity: 1 },
  },
  {
    id: "disciplined",
    name: "Disciplined",
    blurb: "You deliver, on time, every time.",
    bonuses: { professionalism: 3, discipline: 2, intelligence: 1 },
  },
];

export interface BackgroundDef {
  id: string;
  name: string;
  blurb: string;
  bonuses: Partial<Record<AttributeKey, number>>;
  network: number;
}

export const BACKGROUNDS: BackgroundDef[] = [
  {
    id: "state-university",
    name: "State university graduate",
    blurb: "Solid degree, no family connections, high drive.",
    bonuses: { intelligence: 4, discipline: 2 },
    network: 1,
  },
  {
    id: "polytechnic",
    name: "Polytechnic technician",
    blurb: "Hands-on training and a trade network.",
    bonuses: { professionalism: 4, discipline: 2 },
    network: 2,
  },
  {
    id: "overseas-mba",
    name: "Overseas MBA",
    blurb: "Expensive education, wide professional circle.",
    bonuses: { intelligence: 3, networking: 4, communication: 2 },
    network: 4,
  },
  {
    id: "family-business",
    name: "Family business heir",
    blurb: "You grew up in a trading house and know the market.",
    bonuses: { negotiation: 4, networking: 3, leadership: 1 },
    network: 3,
  },
  {
    id: "self-taught",
    name: "Self-taught technologist",
    blurb: "You learned by shipping, not by lectures.",
    bonuses: { creativity: 4, intelligence: 3 },
    network: 1,
  },
];

export interface PathDef {
  id: string;
  name: string;
  blurb: string;
  cash: number;
  objective: string;
}

export const START_PATHS: PathDef[] = [
  {
    id: "graduate",
    name: "Graduate / job seeker",
    blurb: "No role yet. ₦45,000 in savings and a LinkedWork profile.",
    cash: 45000,
    objective: "Get your first corporate role in Lekota.",
  },
  {
    id: "employed",
    name: "Employed junior professional",
    blurb: "Junior Officer at Meridian Capital Bank. Salary, rent, pressure.",
    cash: 120000,
    objective: "Survive probation and get your first performance review.",
  },
  {
    id: "founder",
    name: "Small-business founder",
    blurb: "A registered company, one employee and a thin runway.",
    cash: 60000,
    objective: "Win your first client contract and reach positive cash flow.",
  },
];

export interface DistrictDef {
  id: string;
  name: string;
  identity: string;
  primaryDestinations: string[];
}

export interface CommunityDef {
  id: string;
  name: string;
  districtId: string;
  character: string;
  residential: boolean;
}

export interface NeighbourhoodDef {
  id: string;
  name: string;
  districtId: string;
  character: string;
  capacity: number;
  occupiedResidents: number;
  rentBand: "premium" | "high" | "mid" | "low";
}

export interface PublicSpaceDef {
  id: string;
  name: string;
  type: "neighbourhood" | "district" | "citywide";
  districtId: string | null;
  neighbourhoodId: string | null;
  character: string;
  facilities: string[];
  openingHours: string;
  weekendHours: string;
  fee: number;
  condition: "good" | "fair" | "neglected" | "closed";
}

export interface BusinessInventoryItem {
  category: string;
  quantity: number;
  price: number;
  minThreshold: number;
}

export interface BusinessDef {
  id: string;
  name: string;
  type: string;
  centreId: string;
  ownerNpcId: string | null;
  employeeNpcIds: string[];
  openingHours: string;
  restDay: number | null;
  holidayOpen: boolean;
  inventory: BusinessInventoryItem[];
  condition: "healthy" | "struggling" | "suspended" | "closed";
  reputation: number;
}

export interface SchoolDef {
  id: string;
  name: string;
  level: "nursery" | "primary" | "secondary" | "vocational" | "tertiary";
  locationId: string;
  districtId: string | null;
  neighbourhoodId: string | null;
  type: "public" | "private";
  capacity: number;
  openingHours: string;
  closingHours: string;
  facilities: string[];
  fee: number;
  condition: "good" | "fair" | "neglected" | "closed";
}

export interface CorporateLocationDef {
  id: string;
  name: string;
  type: "tower" | "square" | "finance_house" | "innovation_hub" | "industrial_estate" | "trade_centre" | "professional_centre";
  locationId: string;
  districtId: string | null;
  neighbourhoodId: string | null;
  capacity: number;
  openingHours: string;
  closingHours: string;
  facilities: string[];
  condition: "good" | "fair" | "neglected" | "closed";
}

export interface CivicInstitutionDef {
  id: string;
  name: string;
  type: "city_hall" | "police" | "fire" | "registry" | "public_works" | "environmental" | "emergency_coordination" | "licensing";
  locationId: string;
  districtId: string | null;
  neighbourhoodId: string | null;
  openingHours: string;
  closingHours: string;
  emergency: boolean;
  services: string[];
  condition: "good" | "fair" | "neglected" | "closed";
}

export interface SportFacilityDef {
  id: string;
  name: string;
  type: "stadium" | "complex" | "ground" | "indoor" | "private_club" | "fitness";
  locationId: string;
  districtId: string | null;
  neighbourhoodId: string | null;
  capacity: number;
  openingHours: string;
  closingHours: string;
  facilities: string[];
  fee: number;
  condition: "good" | "fair" | "neglected" | "closed";
}

export interface ReligiousInstitutionDef {
  id: string;
  name: string;
  faith: "christian" | "muslim";
  type: "church" | "mosque";
  size: "small" | "medium" | "large";
  locationId: string;
  districtId: string | null;
  neighbourhoodId: string | null;
  capacity: number;
  openingHours: string;
  closingHours: string;
  facilities: string[];
  fee: number;
  condition: "good" | "fair" | "neglected" | "closed";
}

export interface HealthFacilityDef {
  id: string;
  name: string;
  type: "hospital" | "clinic" | "primary_care" | "maternity" | "pharmacy";
  locationId: string;
  districtId: string | null;
  neighbourhoodId: string | null;
  emergency: boolean;
  openingHours: string;
  closingHours: string;
  services: string[];
  fee: number;
  condition: "good" | "fair" | "neglected" | "closed";
}

export interface GatewayDef {
  id: string;
  name: string;
  type: string;
  connectedLocationId: string;
}

export interface TransportRouteDef {
  id: string;
  name: string;
  stops: string[];
  serviceType: string;
  operatingHours: string;
}

export interface LocationDef {
  id: string;
  name: string;
  district: string;
  districtId: string | null;
  communityId?: string | null;
  blurb: string;
  actions: { id: string; name: string; detail: string }[];
}

/** The player's home building. Palm Heights is the community around it. */
export const HOME_LOCATION = "ogene-villa";
export const RESIDENTIAL_LOCATION_IDS = ["ogene-villa", "akinola-court", "bode-close", "eko-terraces"];

export const DISTRICTS: DistrictDef[] = [
  { id: "cbd", name: "Swellview", identity: "High-rise corporate and professional core.", primaryDestinations: ["Corporate headquarters", "offices", "banks", "business hotels", "restaurants", "plazas"] },
  { id: "old-town", name: "Barbados", identity: "Older, dense, mixed-use urban centre.", primaryDestinations: ["Traditional markets", "shops", "workshops", "food vendors", "older apartments", "transport stops"] },
  { id: "retail-entertainment", name: "Welluxe", identity: "Modern shopping and leisure destination.", primaryDestinations: ["Shopping mall", "cinema", "restaurants", "retail stores", "public square"] },
  { id: "high-income-residential", name: "County side", identity: "Planned estates and premium housing.", primaryDestinations: ["Gated estates", "detached homes", "apartments", "parks", "private services"] },
  { id: "middle-income-residential", name: "Forest view", identity: "Mixed family housing and everyday services.", primaryDestinations: ["Apartments", "terraces", "local shops", "schools", "clinics", "neighbourhood parks"] },
  { id: "industrial-logistics", name: "Industrial", identity: "Warehousing, production and distribution.", primaryDestinations: ["Factories", "depots", "warehouses", "logistics yards", "workshops", "freight access"] },
  { id: "high-density-residential", name: "Cullenia", identity: "Compact, busy, lower-cost urban neighbourhoods.", primaryDestinations: ["Rooming houses", "walk-up apartments", "markets", "workshops", "bus stops", "community spaces"] },
  { id: "civic-institutional", name: "Zion", identity: "Public administration and essential institutions.", primaryDestinations: ["Government offices", "public service centres", "courts", "schools", "civic buildings"] },
  { id: "waterfront-sports", name: "Tennesse", identity: "Leisure, events and visitor activity.", primaryDestinations: ["City stadium", "parks", "hotels", "conference venue", "waterfront promenade", "event spaces"] },
];

// CITY -> DISTRICT -> COMMUNITY -> FACILITY. A district opens its communities,
// and a community opens its facilities. Palm Heights is a community, not a
// building.
export const COMMUNITIES: CommunityDef[] = [
  { id: "crown-core", name: "Crown Business Core", districtId: "cbd", character: "Towers, boardrooms, banks and the offices that run the city's week.", residential: false },
  { id: "vault-row", name: "Vault & Finance Row", districtId: "cbd", character: "Lenders, credit desks, pharmacies and quiet service arcades.", residential: false },
  { id: "market-row-quarter", name: "Market Row Quarter", districtId: "old-town", character: "Traditional stalls, food vendors, repairs and busy trade streets.", residential: false },
  { id: "old-town-lanes", name: "Old Town Lanes", districtId: "old-town", character: "Older shops, workshops and narrow mixed-use streets.", residential: true },
  { id: "galleria-leisure", name: "Galleria Leisure Park", districtId: "retail-entertainment", character: "The regional mall, food court, cinema and fitness club.", residential: false },
  { id: "innovation-crescent", name: "Innovation Crescent", districtId: "retail-entertainment", character: "Start-up offices, co-working space and creative businesses.", residential: false },
  { id: "cedar-heights", name: "Cedar Heights", districtId: "high-income-residential", character: "Gated estates, detached houses, premium duplexes and private services.", residential: true },
  { id: "palm-grove-estate", name: "Palm Grove Estate", districtId: "high-income-residential", character: "Planned family estate with terraces, semi-detached homes and apartment blocks.", residential: true },
  { id: "palm-heights", name: "Palm Heights", districtId: "middle-income-residential", character: "Mixed family housing, local shops and walkable streets. Your community.", residential: true },
  { id: "unity-park", name: "Unity Park", districtId: "middle-income-residential", character: "Older and newer apartment blocks, schools, clinics and a community park.", residential: true },
  { id: "railway-quarters", name: "Railway Quarters", districtId: "high-density-residential", character: "Compact walk-up flats, shared compounds and room rentals near the line.", residential: true },
  { id: "riverside-community", name: "Riverside Community", districtId: "high-density-residential", character: "Dense mixed housing, subdivided properties and low-cost rentals.", residential: true },
  { id: "foundry-belt", name: "Foundry Belt", districtId: "industrial-logistics", character: "Factories, warehouses and heavy production lines.", residential: false },
  { id: "logistics-park", name: "Logistics Park", districtId: "industrial-logistics", character: "Depots, freight yards, vocational training and public works.", residential: false },
  { id: "civic-square", name: "Civic Square", districtId: "civic-institutional", character: "City hall, police, fire service, registry and public gardens.", residential: false },
  { id: "institutional-hill", name: "Institutional Hill", districtId: "civic-institutional", character: "The general hospital, college and professional offices.", residential: false },
  { id: "summit-waterfront", name: "Summit Waterfront", districtId: "waterfront-sports", character: "Conference centre, stadium, botanical garden and promenade.", residential: false },
  { id: "lagoon-view", name: "Lagoon View", districtId: "waterfront-sports", character: "Waterfront hotels, leisure walkways and evening dining.", residential: false },
];

/** Every facility belongs to exactly one community. */
const COMMUNITY_OF_LOCATION: Record<string, string | null> = {
  "crown-district": "crown-core",
  "central-arcade": "crown-core",
  "meridian-business-tower": "crown-core",
  "corporate-square": "crown-core",
  "metropolitan-finance-house": "crown-core",
  "metropolitan-licensing-business-office": "crown-core",
  "meridian-grand-hotel": "crown-core",
  "vault-quarter": "vault-row",
  "central-pharmacy": "vault-row",
  "market-row": "market-row-quarter",
  "old-town-market": "old-town-lanes",
  "meridian-galleria": "galleria-leisure",
  "ivory-lounge": "galleria-leisure",
  "meridian-fitness-club": "galleria-leisure",
  "innovation-hub": "innovation-crescent",
  "cedar-green-park": "cedar-heights",
  "cedar-heights-academy": "cedar-heights",
  "cedar-heights-chapel": "cedar-heights",
  "cedar-heights-sports-club": "cedar-heights",
  "cedar-court-hotel": "cedar-heights",
  "palm-grove-plaza": "palm-grove-estate",
  "palm-grove-private-clinic": "palm-grove-estate",
  "ogene-villa": "palm-heights",
  "akinola-court": "palm-heights",
  "bode-close": "palm-heights",
  "eko-terraces": "palm-heights",
  "riverside-court": "riverside-community",
  "palm-grove-montessori": "palm-grove-estate",
  "little-steps-nursery-primary": "palm-heights",
  "gracefield-community-church": "palm-heights",
  "unity-shopping-arcade": "unity-park",
  "unity-community-park": "unity-park",
  "unity-community-primary": "unity-park",
  "unity-primary-healthcare-centre": "unity-park",
  "unity-pharmacy": "unity-park",
  "unity-christian-assembly": "unity-park",
  "unity-neighbourhood-mosque": "unity-park",
  "unity-community-sports-ground": "unity-park",
  "unity-park-suites": "unity-park",
  "railway-market-square": "railway-quarters",
  "railway-community-secondary": "railway-quarters",
  "railway-maternity-clinic": "railway-quarters",
  "railway-community-church": "railway-quarters",
  "railway-community-mosque": "railway-quarters",
  "railway-recreation-ground-sports": "railway-quarters",
  "railway-police-outpost": "railway-quarters",
  "hope-harbour-orphanage": "railway-quarters",
  "riverside-market-square": "riverside-community",
  "riverside-community-mosque": "riverside-community",
  "riverside-fitness-recreation-park": "riverside-community",
  "riverside-trade-centre": "riverside-community",
  "foundry-belt": "foundry-belt",
  "industrial-business-estate": "foundry-belt",
  "city-technical-vocational": "logistics-park",
  "industrial-occupational-health": "logistics-park",
  "metropolitan-public-works-department": "logistics-park",
  "metropolitan-environmental-services-centre": "logistics-park",
  "civic-square": "civic-square",
  "central-civic-gardens": "civic-square",
  "metropolitan-city-hall": "civic-square",
  "metropolitan-police-station": "civic-square",
  "metropolitan-fire-rescue-station": "civic-square",
  "metropolitan-civil-registry": "civic-square",
  "metropolitan-emergency-coordination-centre": "civic-square",
  "metropolitan-central-church": "civic-square",
  "al-noor-central-mosque": "civic-square",
  "meridian-general-hospital": "institutional-hill",
  "metropolitan-secondary": "institutional-hill",
  "meridian-city-college": "institutional-hill",
  "metropolitan-indoor-sports-centre": "institutional-hill",
  "city-professional-centre": "institutional-hill",
  "summit-centre": "summit-waterfront",
  "metropolitan-city-stadium": "summit-waterfront",
  "metropolitan-botanical-garden": "summit-waterfront",
  "lagoon-view-hotel": "lagoon-view",
  "lagoonfront-promenade": "lagoon-view",
  "airport-hub": null,
};

/** The community that holds a facility. */
export function communityOf(locationId: string | null | undefined): string | null {
  if (!locationId) return null;
  return LOCATIONS.find((l) => l.id === locationId)?.communityId ?? null;
}

/** A move inside one community is a VISIT of 2 to 11 minutes. A trip between
 * communities or districts keeps the district travel time. */
export function visitMinutes(fromId: string | null | undefined, toId: string | null | undefined): number {
  if (!fromId || !toId || fromId === toId) return 2;
  const fromCommunity = communityOf(fromId);
  if (fromCommunity && fromCommunity === communityOf(toId)) {
    let hash = 0;
    for (const ch of `${fromId}>${toId}`) hash = (hash * 31 + ch.charCodeAt(0)) % 10000;
    return 2 + (hash % 10);
  }
  const from = LOCATIONS.find((l) => l.id === fromId)?.districtId ?? null;
  const to = LOCATIONS.find((l) => l.id === toId)?.districtId ?? null;
  return districtTravelMinutes(from, to);
}

// District travel times on the city plan. Tiles that share an edge border
// each other; a diagonal or a far tile is a longer trip.
const DISTRICT_GRID: string[][] = [
  ["high-income-residential", "industrial-logistics", "retail-entertainment"],
  ["middle-income-residential", "cbd", "old-town"],
  ["high-density-residential", "civic-institutional", "waterfront-sports"],
];

/** Minutes to travel between two districts. Same district is short, a border
 * neighbour is 40 minutes, and everything else is 70 minutes. */
export function districtTravelMinutes(fromDistrict: string | null, toDistrict: string | null): number {
  if (!fromDistrict || !toDistrict || fromDistrict === toDistrict) return 15;
  const cell = (id: string) => {
    for (let r = 0; r < DISTRICT_GRID.length; r++) {
      const c = DISTRICT_GRID[r].indexOf(id);
      if (c >= 0) return { r, c };
    }
    return null;
  };
  const a = cell(fromDistrict);
  const b = cell(toDistrict);
  if (!a || !b) return 70;
  const steps = Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
  return steps === 1 ? 40 : 70;
}

export const NEIGHBOURHOODS: NeighbourhoodDef[] = [
  { id: "cedar-heights", name: "Cedar Heights", districtId: "high-income-residential", character: "Gated estates, detached houses, premium duplexes, luxury apartments.", capacity: 110, occupiedResidents: 100, rentBand: "premium" },
  { id: "palm-grove-estate", name: "Palm Grove Estate", districtId: "high-income-residential", character: "Planned family estate, terraces, semi-detached homes, apartment blocks.", capacity: 155, occupiedResidents: 140, rentBand: "high" },
  { id: "new-market-gardens", name: "New Market Gardens", districtId: "middle-income-residential", character: "Mixed apartments, terraces, modest detached houses, family compounds.", capacity: 285, occupiedResidents: 260, rentBand: "mid" },
  { id: "unity-park", name: "Unity Park", districtId: "middle-income-residential", character: "Older and newer apartment blocks, affordable family homes, walkable streets.", capacity: 265, occupiedResidents: 240, rentBand: "mid" },
  { id: "railway-quarters", name: "Railway Quarters", districtId: "high-density-residential", character: "Compact walk-up flats, shared compounds, room rentals, workshops.", capacity: 265, occupiedResidents: 240, rentBand: "low" },
  { id: "riverside-community", name: "Riverside Community", districtId: "high-density-residential", character: "Dense mixed housing, subdivided properties, low-cost rentals.", capacity: 240, occupiedResidents: 220, rentBand: "low" },
];

export const PUBLIC_SPACES: PublicSpaceDef[] = [
  { id: "cedar-green-park", name: "Cedar Green Park", type: "neighbourhood", districtId: "high-income-residential", neighbourhoodId: "cedar-heights", character: "Landscaped estate park with walking paths, shaded seating and quiet recreation.", facilities: ["walking paths", "shaded seating", "fitness stations"], openingHours: "06:00-20:00", weekendHours: "06:00-21:00", fee: 0, condition: "good" },
  { id: "palm-grove-family-park", name: "Palm Grove Family Park", type: "neighbourhood", districtId: "high-income-residential", neighbourhoodId: "palm-grove-estate", character: "Family-focused park with playground, picnic lawns and open gathering areas.", facilities: ["playground", "picnic lawns", "benches"], openingHours: "06:00-20:00", weekendHours: "06:00-21:00", fee: 0, condition: "good" },
  { id: "unity-community-park", name: "Unity Community Park", type: "neighbourhood", districtId: "middle-income-residential", neighbourhoodId: "unity-park", character: "Everyday neighbourhood park with benches, play space and a small multipurpose court.", facilities: ["benches", "playground", "multipurpose court"], openingHours: "06:00-20:00", weekendHours: "06:00-20:00", fee: 0, condition: "good" },
  { id: "new-market-pocket-gardens", name: "New Market Pocket Gardens", type: "neighbourhood", districtId: "middle-income-residential", neighbourhoodId: "new-market-gardens", character: "Several small green pockets and shaded pedestrian rest points.", facilities: ["shaded seating", "green pockets"], openingHours: "06:00-20:00", weekendHours: "06:00-20:00", fee: 0, condition: "fair" },
  { id: "railway-recreation-ground", name: "Railway Recreation Ground", type: "neighbourhood", districtId: "high-density-residential", neighbourhoodId: "railway-quarters", character: "Compact, robust public space with open play area, seating and community sports.", facilities: ["open play area", "seating", "community sports"], openingHours: "06:00-20:00", weekendHours: "06:00-20:00", fee: 0, condition: "fair" },
  { id: "riverside-community-green", name: "Riverside Community Green", type: "neighbourhood", districtId: "high-density-residential", neighbourhoodId: "riverside-community", character: "Local green, shaded gathering space and simple outdoor recreation.", facilities: ["shaded gathering space", "green"], openingHours: "06:00-20:00", weekendHours: "06:00-20:00", fee: 0, condition: "fair" },
  { id: "central-civic-gardens", name: "Central Civic Gardens", type: "district", districtId: "civic-institutional", neighbourhoodId: null, character: "Formal public gardens and plaza for lunch breaks, civic gatherings and public events.", facilities: ["gardens", "plaza", "benches"], openingHours: "07:00-19:00", weekendHours: "08:00-18:00", fee: 0, condition: "good" },
  { id: "metropolitan-botanical-garden", name: "Metropolitan Botanical Garden", type: "citywide", districtId: "waterfront-sports", neighbourhoodId: null, character: "Large destination garden with themed planting, walking loops and water features.", facilities: ["themed planting", "walking loops", "water features", "kiosks"], openingHours: "08:00-18:00", weekendHours: "08:00-18:00", fee: 500, condition: "good" },
  { id: "lagoonfront-promenade", name: "Lagoonfront Promenade", type: "citywide", districtId: "waterfront-sports", neighbourhoodId: null, character: "Walkway, seating, viewpoints, food kiosks and evening leisure.", facilities: ["walkway", "seating", "viewpoints", "kiosks"], openingHours: "06:00-22:00", weekendHours: "06:00-23:00", fee: 0, condition: "good" },
  { id: "city-recreation-grounds", name: "City Recreation Grounds", type: "district", districtId: "middle-income-residential", neighbourhoodId: null, character: "Open multipurpose field for informal football, fitness and community tournaments.", facilities: ["multipurpose field", "fitness stations"], openingHours: "06:00-20:00", weekendHours: "06:00-20:00", fee: 0, condition: "fair" },
];

export const BUSINESSES: BusinessDef[] = [
  // Meridian Galleria
  { id: "biz-mg-supermarket", name: "Galleria Supermarket", type: "supermarket", centreId: "meridian-galleria", ownerNpcId: null, employeeNpcIds: [], openingHours: "10:00-21:00", restDay: null, holidayOpen: true, inventory: [
    { category: "food staples", quantity: 200, price: 3500, minThreshold: 30 },
    { category: "drinks", quantity: 150, price: 800, minThreshold: 20 },
    { category: "toiletries", quantity: 120, price: 2500, minThreshold: 15 },
    { category: "cleaning products", quantity: 90, price: 1800, minThreshold: 10 },
    { category: "household supplies", quantity: 80, price: 4200, minThreshold: 10 },
  ], condition: "healthy", reputation: 70 },
  { id: "biz-mg-pharmacy", name: "Galleria Pharmacy", type: "pharmacy", centreId: "meridian-galleria", ownerNpcId: null, employeeNpcIds: [], openingHours: "10:00-21:00", restDay: null, holidayOpen: true, inventory: [
    { category: "medicines", quantity: 100, price: 5000, minThreshold: 15 },
    { category: "personal care", quantity: 80, price: 3000, minThreshold: 10 },
  ], condition: "healthy", reputation: 65 },
  { id: "biz-mg-fashion", name: "Galleria Fashion House", type: "fashion", centreId: "meridian-galleria", ownerNpcId: null, employeeNpcIds: [], openingHours: "10:00-21:00", restDay: 1, holidayOpen: true, inventory: [
    { category: "clothing", quantity: 60, price: 15000, minThreshold: 8 },
    { category: "footwear", quantity: 40, price: 22000, minThreshold: 5 },
    { category: "accessories", quantity: 50, price: 6000, minThreshold: 8 },
  ], condition: "healthy", reputation: 60 },
  { id: "biz-mg-electronics", name: "TechPoint Electronics", type: "electronics", centreId: "meridian-galleria", ownerNpcId: null, employeeNpcIds: [], openingHours: "10:00-21:00", restDay: 1, holidayOpen: false, inventory: [
    { category: "mobile phones", quantity: 25, price: 180000, minThreshold: 3 },
    { category: "accessories", quantity: 60, price: 5000, minThreshold: 8 },
    { category: "repair components", quantity: 30, price: 8000, minThreshold: 5 },
  ], condition: "healthy", reputation: 62 },
  { id: "biz-mg-restaurant", name: "Galleria Food Court", type: "restaurant", centreId: "meridian-galleria", ownerNpcId: null, employeeNpcIds: [], openingHours: "10:00-22:00", restDay: null, holidayOpen: true, inventory: [
    { category: "meals", quantity: 100, price: 6500, minThreshold: 15 },
    { category: "drinks", quantity: 120, price: 1500, minThreshold: 20 },
  ], condition: "healthy", reputation: 58 },
  // Palm Grove Plaza
  { id: "biz-pgp-supermarket", name: "Palm Grove Supermarket", type: "supermarket", centreId: "palm-grove-plaza", ownerNpcId: null, employeeNpcIds: [], openingHours: "08:00-21:00", restDay: null, holidayOpen: true, inventory: [
    { category: "food staples", quantity: 150, price: 3600, minThreshold: 25 },
    { category: "drinks", quantity: 100, price: 850, minThreshold: 15 },
    { category: "toiletries", quantity: 90, price: 2600, minThreshold: 12 },
    { category: "household supplies", quantity: 60, price: 4300, minThreshold: 8 },
  ], condition: "healthy", reputation: 66 },
  { id: "biz-pgp-pharmacy", name: "Palm Grove Pharmacy", type: "pharmacy", centreId: "palm-grove-plaza", ownerNpcId: null, employeeNpcIds: [], openingHours: "08:00-20:00", restDay: 0, holidayOpen: false, inventory: [
    { category: "medicines", quantity: 80, price: 5200, minThreshold: 12 },
    { category: "personal care", quantity: 60, price: 3100, minThreshold: 8 },
  ], condition: "healthy", reputation: 63 },
  { id: "biz-pgp-salon", name: "Palm Grove Salon & Spa", type: "salon", centreId: "palm-grove-plaza", ownerNpcId: null, employeeNpcIds: [], openingHours: "09:00-20:00", restDay: 1, holidayOpen: false, inventory: [
    { category: "services", quantity: 50, price: 8000, minThreshold: 5 },
  ], condition: "healthy", reputation: 60 },
  // Unity Shopping Arcade
  { id: "biz-usa-grocery", name: "Unity Grocery", type: "grocery", centreId: "unity-shopping-arcade", ownerNpcId: null, employeeNpcIds: [], openingHours: "08:00-20:00", restDay: 0, holidayOpen: false, inventory: [
    { category: "food staples", quantity: 100, price: 3400, minThreshold: 20 },
    { category: "drinks", quantity: 80, price: 800, minThreshold: 12 },
    { category: "toiletries", quantity: 60, price: 2400, minThreshold: 8 },
  ], condition: "healthy", reputation: 55 },
  { id: "biz-usa-pharmacy", name: "Unity Pharmacy", type: "pharmacy", centreId: "unity-shopping-arcade", ownerNpcId: null, employeeNpcIds: [], openingHours: "08:00-19:00", restDay: 0, holidayOpen: false, inventory: [
    { category: "medicines", quantity: 60, price: 4800, minThreshold: 10 },
    { category: "personal care", quantity: 50, price: 2800, minThreshold: 6 },
  ], condition: "healthy", reputation: 54 },
  { id: "biz-usa-kiosk", name: "Unity Convenience Kiosk", type: "kiosk", centreId: "unity-shopping-arcade", ownerNpcId: null, employeeNpcIds: [], openingHours: "07:00-22:00", restDay: null, holidayOpen: true, inventory: [
    { category: "snacks", quantity: 80, price: 500, minThreshold: 15 },
    { category: "drinks", quantity: 90, price: 700, minThreshold: 15 },
    { category: "phone accessories", quantity: 40, price: 3500, minThreshold: 6 },
  ], condition: "healthy", reputation: 50 },
  // Old Town Market
  { id: "biz-otm-produce", name: "Old Town Produce Stalls", type: "market stall", centreId: "old-town-market", ownerNpcId: "npc-kunle", employeeNpcIds: [], openingHours: "07:00-18:00", restDay: 0, holidayOpen: false, inventory: [
    { category: "fresh produce", quantity: 150, price: 2500, minThreshold: 25 },
    { category: "meat and fish", quantity: 60, price: 6000, minThreshold: 10 },
  ], condition: "healthy", reputation: 58 },
  { id: "biz-otm-clothing", name: "Old Town Clothing Vendors", type: "market stall", centreId: "old-town-market", ownerNpcId: null, employeeNpcIds: [], openingHours: "07:00-18:00", restDay: 0, holidayOpen: false, inventory: [
    { category: "clothing", quantity: 80, price: 8000, minThreshold: 12 },
    { category: "accessories", quantity: 60, price: 4000, minThreshold: 8 },
  ], condition: "healthy", reputation: 52 },
  { id: "biz-otm-electronics", name: "Old Town Electronics & Repairs", type: "repair shop", centreId: "old-town-market", ownerNpcId: null, employeeNpcIds: [], openingHours: "08:00-18:00", restDay: 0, holidayOpen: false, inventory: [
    { category: "repair components", quantity: 40, price: 7000, minThreshold: 6 },
    { category: "phone accessories", quantity: 50, price: 3000, minThreshold: 8 },
  ], condition: "healthy", reputation: 56 },
  { id: "biz-otm-food", name: "Old Town Food Vendors", type: "food vendor", centreId: "old-town-market", ownerNpcId: null, employeeNpcIds: [], openingHours: "07:00-18:00", restDay: null, holidayOpen: true, inventory: [
    { category: "meals", quantity: 120, price: 2500, minThreshold: 20 },
    { category: "drinks", quantity: 100, price: 600, minThreshold: 15 },
  ], condition: "healthy", reputation: 60 },
  // Railway Market Square
  { id: "biz-rms-grocery", name: "Railway Daily Goods", type: "grocery", centreId: "railway-market-square", ownerNpcId: null, employeeNpcIds: [], openingHours: "07:00-20:00", restDay: null, holidayOpen: true, inventory: [
    { category: "food staples", quantity: 90, price: 3300, minThreshold: 15 },
    { category: "toiletries", quantity: 50, price: 2300, minThreshold: 8 },
    { category: "household supplies", quantity: 40, price: 4000, minThreshold: 6 },
  ], condition: "healthy", reputation: 50 },
  { id: "biz-rms-food", name: "Railway Food Stalls", type: "food vendor", centreId: "railway-market-square", ownerNpcId: null, employeeNpcIds: [], openingHours: "07:00-20:00", restDay: null, holidayOpen: true, inventory: [
    { category: "meals", quantity: 100, price: 2000, minThreshold: 15 },
    { category: "drinks", quantity: 80, price: 500, minThreshold: 12 },
  ], condition: "healthy", reputation: 48 },
  // Riverside Market Square
  { id: "biz-rvs-grocery", name: "Riverside Convenience", type: "grocery", centreId: "riverside-market-square", ownerNpcId: null, employeeNpcIds: [], openingHours: "07:00-20:00", restDay: null, holidayOpen: true, inventory: [
    { category: "food staples", quantity: 70, price: 3350, minThreshold: 12 },
    { category: "toiletries", quantity: 40, price: 2350, minThreshold: 6 },
  ], condition: "healthy", reputation: 47 },
  // Central Arcade
  { id: "biz-ca-print", name: "Central Print & Copy", type: "printing", centreId: "central-arcade", ownerNpcId: null, employeeNpcIds: [], openingHours: "08:00-17:00", restDay: 6, holidayOpen: false, inventory: [
    { category: "printing services", quantity: 200, price: 500, minThreshold: 30 },
  ], condition: "healthy", reputation: 60 },
  { id: "biz-ca-lunch", name: "Central Lunch Spot", type: "restaurant", centreId: "central-arcade", ownerNpcId: null, employeeNpcIds: [], openingHours: "10:00-16:00", restDay: 6, holidayOpen: false, inventory: [
    { category: "meals", quantity: 80, price: 4500, minThreshold: 12 },
    { category: "drinks", quantity: 60, price: 1200, minThreshold: 10 },
  ], condition: "healthy", reputation: 57 },
  { id: "biz-ca-bank", name: "Meridian Bank Branch (CBD)", type: "bank branch", centreId: "central-arcade", ownerNpcId: null, employeeNpcIds: [], openingHours: "08:00-16:00", restDay: 6, holidayOpen: false, inventory: [
    { category: "banking services", quantity: 100, price: 0, minThreshold: 10 },
  ], condition: "healthy", reputation: 65 },
  // Restaurants: eight more sites so the city has exactly ten.
  { id: "biz-rest-ogene-kitchen", name: "Ogene Kitchen", type: "restaurant", centreId: "old-town-market", ownerNpcId: null, employeeNpcIds: [], openingHours: "07:00-21:00", restDay: null, holidayOpen: true, inventory: [
    { category: "meals", quantity: 90, price: 2800, minThreshold: 12 },
    { category: "drinks", quantity: 80, price: 700, minThreshold: 12 },
  ], condition: "healthy", reputation: 56 },
  { id: "biz-rest-unity-kitchen", name: "Unity Kitchen", type: "restaurant", centreId: "unity-shopping-arcade", ownerNpcId: null, employeeNpcIds: [], openingHours: "08:00-21:00", restDay: 0, holidayOpen: false, inventory: [
    { category: "meals", quantity: 80, price: 3200, minThreshold: 10 },
    { category: "drinks", quantity: 70, price: 800, minThreshold: 10 },
  ], condition: "healthy", reputation: 54 },
  { id: "biz-rest-railway-rice", name: "Railway Rice and Stew", type: "restaurant", centreId: "railway-market-square", ownerNpcId: null, employeeNpcIds: [], openingHours: "06:30-20:00", restDay: null, holidayOpen: true, inventory: [
    { category: "meals", quantity: 100, price: 2200, minThreshold: 15 },
    { category: "drinks", quantity: 90, price: 500, minThreshold: 15 },
  ], condition: "healthy", reputation: 52 },
  { id: "biz-rest-riverside-fish", name: "Riverside Fish Grill", type: "restaurant", centreId: "riverside-market-square", ownerNpcId: null, employeeNpcIds: [], openingHours: "11:00-22:00", restDay: 1, holidayOpen: true, inventory: [
    { category: "meals", quantity: 60, price: 5500, minThreshold: 8 },
    { category: "drinks", quantity: 70, price: 1200, minThreshold: 10 },
  ], condition: "healthy", reputation: 62 },
  { id: "biz-rest-cedar-bistro", name: "Cedar Terrace Bistro", type: "restaurant", centreId: "palm-grove-plaza", ownerNpcId: null, employeeNpcIds: [], openingHours: "09:00-22:00", restDay: 1, holidayOpen: false, inventory: [
    { category: "meals", quantity: 50, price: 8500, minThreshold: 8 },
    { category: "drinks", quantity: 60, price: 2000, minThreshold: 8 },
  ], condition: "healthy", reputation: 68 },
  { id: "biz-rest-hill-canteen", name: "Institutional Hill Canteen", type: "restaurant", centreId: "central-arcade", ownerNpcId: null, employeeNpcIds: [], openingHours: "07:00-17:00", restDay: 6, holidayOpen: false, inventory: [
    { category: "meals", quantity: 70, price: 2500, minThreshold: 12 },
    { category: "drinks", quantity: 60, price: 600, minThreshold: 10 },
  ], condition: "healthy", reputation: 50 },
  { id: "biz-rest-galleria-grill", name: "Galleria Grill House", type: "restaurant", centreId: "meridian-galleria", ownerNpcId: null, employeeNpcIds: [], openingHours: "11:00-23:00", restDay: null, holidayOpen: true, inventory: [
    { category: "meals", quantity: 70, price: 7500, minThreshold: 10 },
    { category: "drinks", quantity: 80, price: 1800, minThreshold: 10 },
  ], condition: "healthy", reputation: 64 },
  { id: "biz-rest-bode-buka", name: "Bode Close Buka", type: "restaurant", centreId: "old-town-market", ownerNpcId: null, employeeNpcIds: [], openingHours: "06:00-19:00", restDay: 0, holidayOpen: false, inventory: [
    { category: "meals", quantity: 90, price: 1800, minThreshold: 15 },
    { category: "drinks", quantity: 80, price: 400, minThreshold: 15 },
  ], condition: "healthy", reputation: 48 },
  // Salons: six more sites so the city has exactly seven.
  { id: "biz-salon-meridian", name: "Meridian Style Studio", type: "salon", centreId: "meridian-galleria", ownerNpcId: null, employeeNpcIds: [], openingHours: "09:00-21:00", restDay: 1, holidayOpen: false, inventory: [
    { category: "haircut", quantity: 40, price: 6000, minThreshold: 5 },
    { category: "braids", quantity: 20, price: 12000, minThreshold: 3 },
  ], condition: "healthy", reputation: 66 },
  { id: "biz-salon-unity", name: "Unity Hair and Beauty", type: "salon", centreId: "unity-shopping-arcade", ownerNpcId: null, employeeNpcIds: [], openingHours: "09:00-20:00", restDay: 0, holidayOpen: false, inventory: [
    { category: "haircut", quantity: 30, price: 4000, minThreshold: 5 },
    { category: "manicure", quantity: 25, price: 3500, minThreshold: 4 },
  ], condition: "healthy", reputation: 55 },
  { id: "biz-salon-railway", name: "Railway Braids", type: "salon", centreId: "railway-market-square", ownerNpcId: null, employeeNpcIds: [], openingHours: "08:00-20:00", restDay: null, holidayOpen: true, inventory: [
    { category: "braids", quantity: 25, price: 8000, minThreshold: 4 },
    { category: "haircut", quantity: 30, price: 3000, minThreshold: 5 },
  ], condition: "healthy", reputation: 52 },
  { id: "biz-salon-oldtown", name: "Old Town Barbers", type: "salon", centreId: "old-town-market", ownerNpcId: null, employeeNpcIds: [], openingHours: "07:00-19:00", restDay: 0, holidayOpen: false, inventory: [
    { category: "haircut", quantity: 50, price: 2500, minThreshold: 8 },
  ], condition: "healthy", reputation: 54 },
  { id: "biz-salon-cedar", name: "Cedar Heights Salon", type: "salon", centreId: "palm-grove-plaza", ownerNpcId: null, employeeNpcIds: [], openingHours: "10:00-20:00", restDay: 1, holidayOpen: false, inventory: [
    { category: "haircut", quantity: 30, price: 9000, minThreshold: 4 },
    { category: "spa treatment", quantity: 20, price: 20000, minThreshold: 3 },
  ], condition: "healthy", reputation: 70 },
  { id: "biz-salon-riverside", name: "Riverside Grooming Room", type: "salon", centreId: "riverside-market-square", ownerNpcId: null, employeeNpcIds: [], openingHours: "08:00-19:00", restDay: null, holidayOpen: true, inventory: [
    { category: "haircut", quantity: 35, price: 3000, minThreshold: 5 },
  ], condition: "healthy", reputation: 49 },
];

export const SCHOOLS: SchoolDef[] = [
  { id: "sch-palm-grove-montessori", name: "Palm Grove Montessori", level: "nursery", locationId: "palm-grove-montessori", districtId: "high-income-residential", neighbourhoodId: "palm-grove-estate", type: "private", capacity: 120, openingHours: "07:30", closingHours: "15:00", facilities: ["classrooms", "play garden", "library", "toilets"], fee: 180000, condition: "good" },
  { id: "sch-little-steps", name: "Little Steps Nursery & Primary School", level: "primary", locationId: "little-steps-nursery-primary", districtId: "middle-income-residential", neighbourhoodId: "new-market-gardens", type: "private", capacity: 240, openingHours: "07:30", closingHours: "14:00", facilities: ["classrooms", "playground", "library", "assembly area", "toilets"], fee: 120000, condition: "good" },
  { id: "sch-unity-community", name: "Unity Community Primary School", level: "primary", locationId: "unity-community-primary", districtId: "middle-income-residential", neighbourhoodId: "unity-park", type: "public", capacity: 300, openingHours: "07:30", closingHours: "14:00", facilities: ["classrooms", "playground", "assembly area", "toilets"], fee: 15000, condition: "fair" },
  { id: "sch-cedar-heights", name: "Cedar Heights Academy", level: "secondary", locationId: "cedar-heights-academy", districtId: "high-income-residential", neighbourhoodId: "cedar-heights", type: "private", capacity: 400, openingHours: "07:00", closingHours: "15:00", facilities: ["classrooms", "science lab", "computer lab", "library", "sports field", "cafeteria"], fee: 350000, condition: "good" },
  { id: "sch-metropolitan-secondary", name: "Metropolitan Secondary School", level: "secondary", locationId: "metropolitan-secondary", districtId: "civic-institutional", neighbourhoodId: null, type: "public", capacity: 600, openingHours: "07:00", closingHours: "15:00", facilities: ["classrooms", "science lab", "computer lab", "library", "sports field", "assembly ground"], fee: 25000, condition: "fair" },
  { id: "sch-railway-community", name: "Railway Community Secondary School", level: "secondary", locationId: "railway-community-secondary", districtId: "high-density-residential", neighbourhoodId: "railway-quarters", type: "public", capacity: 500, openingHours: "07:00", closingHours: "15:00", facilities: ["classrooms", "science lab", "computer lab", "library", "assembly ground"], fee: 20000, condition: "fair" },
  { id: "sch-city-technical", name: "City Technical and Vocational Institute", level: "vocational", locationId: "city-technical-vocational", districtId: "industrial-logistics", neighbourhoodId: null, type: "public", capacity: 300, openingHours: "08:00", closingHours: "17:00", facilities: ["workshops", "training rooms", "computer lab", "equipment storage"], fee: 60000, condition: "fair" },
  { id: "sch-meridian-college", name: "Meridian City College", level: "tertiary", locationId: "meridian-city-college", districtId: "civic-institutional", neighbourhoodId: null, type: "public", capacity: 800, openingHours: "08:00", closingHours: "17:00", facilities: ["lecture halls", "laboratories", "library", "departmental offices", "cafeteria", "recreation areas"], fee: 200000, condition: "good" },
];

export const HEALTH_FACILITIES: HealthFacilityDef[] = [
  { id: "hf-meridian-general", name: "Meridian General Hospital", type: "hospital", locationId: "meridian-general-hospital", districtId: "civic-institutional", neighbourhoodId: null, emergency: true, openingHours: "00:00", closingHours: "23:59", services: ["emergency", "inpatient", "surgery", "laboratory", "pharmacy"], fee: 50000, condition: "good" },
  { id: "hf-palm-grove-clinic", name: "Palm Grove Private Hospital", type: "hospital", locationId: "palm-grove-private-clinic", districtId: "high-income-residential", neighbourhoodId: "palm-grove-estate", emergency: false, openingHours: "08:00", closingHours: "18:00", services: ["consultation", "laboratory", "pharmacy", "inpatient", "maternity"], fee: 80000, condition: "good" },
  { id: "hf-unity-primary-care", name: "Unity Primary Healthcare Centre", type: "primary_care", locationId: "unity-primary-healthcare-centre", districtId: "middle-income-residential", neighbourhoodId: "unity-park", emergency: false, openingHours: "08:00", closingHours: "17:00", services: ["consultation", "immunisation", "maternal care"], fee: 10000, condition: "fair" },
  { id: "hf-railway-maternity", name: "Railway Maternity Hospital", type: "hospital", locationId: "railway-maternity-clinic", districtId: "high-density-residential", neighbourhoodId: "railway-quarters", emergency: false, openingHours: "08:00", closingHours: "17:00", services: ["maternity", "child health", "consultation", "inpatient", "laboratory"], fee: 15000, condition: "fair" },
  { id: "hf-industrial-occupational", name: "Industrial Occupational Health Centre", type: "clinic", locationId: "industrial-occupational-health", districtId: "industrial-logistics", neighbourhoodId: null, emergency: false, openingHours: "07:00", closingHours: "16:00", services: ["occupational health", "first aid", "consultation"], fee: 20000, condition: "fair" },
  { id: "hf-central-pharmacy", name: "Central Pharmacy", type: "pharmacy", locationId: "central-pharmacy", districtId: "cbd", neighbourhoodId: null, emergency: false, openingHours: "08:00", closingHours: "21:00", services: ["dispensing", "over-the-counter"], fee: 0, condition: "good" },
  { id: "hf-unity-pharmacy", name: "Unity Pharmacy", type: "pharmacy", locationId: "unity-pharmacy", districtId: "middle-income-residential", neighbourhoodId: "unity-park", emergency: false, openingHours: "08:00", closingHours: "20:00", services: ["dispensing", "over-the-counter"], fee: 0, condition: "fair" },
];

export const RELIGIOUS_INSTITUTIONS: ReligiousInstitutionDef[] = [
  { id: "ri-gracefield-church", name: "Gracefield Community Church", faith: "christian", type: "church", size: "medium", locationId: "gracefield-community-church", districtId: "middle-income-residential", neighbourhoodId: "new-market-gardens", capacity: 300, openingHours: "07:00", closingHours: "13:00", facilities: ["auditorium", "offices", "children room", "toilets"], fee: 0, condition: "good" },
  { id: "ri-unity-christian", name: "Unity Christian Assembly", faith: "christian", type: "church", size: "medium", locationId: "unity-christian-assembly", districtId: "middle-income-residential", neighbourhoodId: "unity-park", capacity: 250, openingHours: "07:00", closingHours: "13:00", facilities: ["auditorium", "meeting room", "toilets"], fee: 0, condition: "fair" },
  { id: "ri-cedar-chapel", name: "Cedar Heights Chapel", faith: "christian", type: "church", size: "small", locationId: "cedar-heights-chapel", districtId: "high-income-residential", neighbourhoodId: "cedar-heights", capacity: 120, openingHours: "08:00", closingHours: "12:00", facilities: ["chapel", "toilets"], fee: 0, condition: "good" },
  { id: "ri-metropolitan-central-church", name: "Metropolitan Central Church", faith: "christian", type: "church", size: "large", locationId: "metropolitan-central-church", districtId: "civic-institutional", neighbourhoodId: null, capacity: 800, openingHours: "07:00", closingHours: "14:00", facilities: ["auditorium", "offices", "multipurpose hall", "children room", "toilets", "parking"], fee: 0, condition: "good" },
  { id: "ri-railway-community-church", name: "Railway Community Church", faith: "christian", type: "church", size: "small", locationId: "railway-community-church", districtId: "high-density-residential", neighbourhoodId: "railway-quarters", capacity: 180, openingHours: "07:00", closingHours: "12:00", facilities: ["auditorium", "toilets"], fee: 0, condition: "fair" },
  { id: "ri-al-noor-central", name: "Al-Noor Central Mosque", faith: "muslim", type: "mosque", size: "large", locationId: "al-noor-central-mosque", districtId: "civic-institutional", neighbourhoodId: null, capacity: 1000, openingHours: "05:00", closingHours: "21:00", facilities: ["prayer hall", "ablution", "imam office", "community hall", "toilets"], fee: 0, condition: "good" },
  { id: "ri-unity-neighbourhood-mosque", name: "Unity Neighbourhood Mosque", faith: "muslim", type: "mosque", size: "small", locationId: "unity-neighbourhood-mosque", districtId: "middle-income-residential", neighbourhoodId: "unity-park", capacity: 200, openingHours: "05:00", closingHours: "20:00", facilities: ["prayer hall", "ablution", "toilets"], fee: 0, condition: "fair" },
  { id: "ri-railway-community-mosque", name: "Railway Community Mosque", faith: "muslim", type: "mosque", size: "small", locationId: "railway-community-mosque", districtId: "high-density-residential", neighbourhoodId: "railway-quarters", capacity: 220, openingHours: "05:00", closingHours: "20:00", facilities: ["prayer hall", "ablution", "toilets"], fee: 0, condition: "fair" },
  { id: "ri-riverside-community-mosque", name: "Riverside Community Mosque", faith: "muslim", type: "mosque", size: "small", locationId: "riverside-community-mosque", districtId: "high-density-residential", neighbourhoodId: "riverside-community", capacity: 180, openingHours: "05:00", closingHours: "19:00", facilities: ["prayer hall", "ablution", "toilets"], fee: 0, condition: "fair" },
];

export const SPORT_FACILITIES: SportFacilityDef[] = [
  { id: "sf-metropolitan-stadium", name: "Metropolitan City Stadium", type: "stadium", locationId: "metropolitan-city-stadium", districtId: "waterfront-sports", neighbourhoodId: null, capacity: 12000, openingHours: "07:00", closingHours: "20:00", facilities: ["football pitch", "stands", "dressing rooms", "medical room", "ticketing", "parking", "floodlights"], fee: 0, condition: "good" },
  { id: "sf-unity-sports-ground", name: "Unity Community Sports Ground", type: "ground", locationId: "unity-community-sports-ground", districtId: "middle-income-residential", neighbourhoodId: "unity-park", capacity: 500, openingHours: "06:00", closingHours: "20:00", facilities: ["football pitch", "basketball court", "volleyball area", "jogging circuit", "seating"], fee: 0, condition: "fair" },
  { id: "sf-railway-recreation", name: "Railway Recreation Ground", type: "ground", locationId: "railway-recreation-ground-sports", districtId: "high-density-residential", neighbourhoodId: "railway-quarters", capacity: 300, openingHours: "06:00", closingHours: "20:00", facilities: ["football pitch", "basketball court", "fitness equipment", "children area"], fee: 0, condition: "fair" },
  { id: "sf-cedar-heights-club", name: "Cedar Heights Sports Club", type: "private_club", locationId: "cedar-heights-sports-club", districtId: "high-income-residential", neighbourhoodId: "cedar-heights", capacity: 400, openingHours: "06:00", closingHours: "22:00", facilities: ["tennis courts", "swimming pool", "gym", "indoor recreation", "multipurpose pitch"], fee: 50000, condition: "good" },
  { id: "sf-metropolitan-indoor", name: "Metropolitan Indoor Sports Centre", type: "indoor", locationId: "metropolitan-indoor-sports-centre", districtId: "civic-institutional", neighbourhoodId: null, capacity: 600, openingHours: "07:00", closingHours: "21:00", facilities: ["basketball court", "volleyball court", "badminton courts", "table tennis", "fitness area"], fee: 5000, condition: "good" },
  { id: "sf-riverside-fitness-park", name: "Riverside Fitness and Recreation Park", type: "ground", locationId: "riverside-fitness-recreation-park", districtId: "high-density-residential", neighbourhoodId: "riverside-community", capacity: 400, openingHours: "06:00", closingHours: "20:00", facilities: ["football area", "jogging path", "exercise stations", "multipurpose court"], fee: 0, condition: "fair" },
  { id: "sf-meridian-fitness-club", name: "Meridian Fitness Club", type: "fitness", locationId: "meridian-fitness-club", districtId: "retail-entertainment", neighbourhoodId: null, capacity: 300, openingHours: "06:00", closingHours: "22:00", facilities: ["gym", "fitness classes", "changing rooms", "equipment"], fee: 40000, condition: "good" },
];

export const CIVIC_INSTITUTIONS: CivicInstitutionDef[] = [
  { id: "ci-city-hall", name: "Metropolitan City Hall", type: "city_hall", locationId: "metropolitan-city-hall", districtId: "civic-institutional", neighbourhoodId: null, openingHours: "08:00", closingHours: "17:00", emergency: false, services: ["administration", "planning", "public reception"], condition: "good" },
  { id: "ci-police-station", name: "Metropolitan Police Station", type: "police", locationId: "metropolitan-police-station", districtId: "civic-institutional", neighbourhoodId: null, openingHours: "00:00", closingHours: "23:59", emergency: true, services: ["reports", "patrols", "investigations"], condition: "good" },
  { id: "ci-railway-police-outpost", name: "Railway Police Outpost", type: "police", locationId: "railway-police-outpost", districtId: "high-density-residential", neighbourhoodId: "railway-quarters", openingHours: "00:00", closingHours: "23:59", emergency: true, services: ["local patrols", "reports"], condition: "fair" },
  { id: "ci-fire-rescue", name: "Metropolitan Fire and Rescue Station", type: "fire", locationId: "metropolitan-fire-rescue-station", districtId: "civic-institutional", neighbourhoodId: null, openingHours: "00:00", closingHours: "23:59", emergency: true, services: ["fire response", "rescue", "hazard response"], condition: "good" },
  { id: "ci-civil-registry", name: "Metropolitan Civil Registry", type: "registry", locationId: "metropolitan-civil-registry", districtId: "civic-institutional", neighbourhoodId: null, openingHours: "08:00", closingHours: "16:00", emergency: false, services: ["birth registration", "death registration", "civil records"], condition: "fair" },
  { id: "ci-public-works", name: "Metropolitan Public Works Department", type: "public_works", locationId: "metropolitan-public-works-department", districtId: "industrial-logistics", neighbourhoodId: null, openingHours: "08:00", closingHours: "17:00", emergency: false, services: ["road maintenance", "drainage", "streetlights"], condition: "fair" },
  { id: "ci-environmental-services", name: "Metropolitan Environmental Services Centre", type: "environmental", locationId: "metropolitan-environmental-services-centre", districtId: "industrial-logistics", neighbourhoodId: null, openingHours: "08:00", closingHours: "17:00", emergency: false, services: ["waste collection", "street cleaning", "sanitation"], condition: "fair" },
  { id: "ci-emergency-coordination", name: "Metropolitan Emergency Coordination Centre", type: "emergency_coordination", locationId: "metropolitan-emergency-coordination-centre", districtId: "civic-institutional", neighbourhoodId: null, openingHours: "00:00", closingHours: "23:59", emergency: true, services: ["dispatch", "coordination", "emergency communication"], condition: "good" },
  { id: "ci-licensing-office", name: "Metropolitan Licensing and Business Office", type: "licensing", locationId: "metropolitan-licensing-business-office", districtId: "cbd", neighbourhoodId: null, openingHours: "08:00", closingHours: "16:00", emergency: false, services: ["business registration", "permits", "licence renewals"], condition: "fair" },
];

export const CORPORATE_LOCATIONS: CorporateLocationDef[] = [
  { id: "cl-meridian-tower", name: "Meridian Business Tower", type: "tower", locationId: "meridian-business-tower", districtId: "cbd", neighbourhoodId: null, capacity: 1200, openingHours: "07:00", closingHours: "19:00", facilities: ["reception", "office floors", "meeting rooms", "elevators", "security", "parking"], condition: "good" },
  { id: "cl-corporate-square", name: "Corporate Square", type: "square", locationId: "corporate-square", districtId: "cbd", neighbourhoodId: null, capacity: 600, openingHours: "07:00", closingHours: "19:00", facilities: ["reception", "offices", "meeting rooms"], condition: "fair" },
  { id: "cl-finance-house", name: "Metropolitan Finance House", type: "finance_house", locationId: "metropolitan-finance-house", districtId: "cbd", neighbourhoodId: null, capacity: 800, openingHours: "08:00", closingHours: "18:00", facilities: ["banking halls", "offices", "meeting rooms", "security"], condition: "good" },
  { id: "cl-innovation-hub", name: "Innovation Hub", type: "innovation_hub", locationId: "innovation-hub", districtId: "retail-entertainment", neighbourhoodId: null, capacity: 500, openingHours: "07:00", closingHours: "20:00", facilities: ["coworking", "meeting rooms", "labs", "cafeteria"], condition: "good" },
  { id: "cl-industrial-estate", name: "Industrial Business Estate", type: "industrial_estate", locationId: "industrial-business-estate", districtId: "industrial-logistics", neighbourhoodId: null, capacity: 900, openingHours: "06:00", closingHours: "18:00", facilities: ["warehouses", "workshops", "offices", "loading bays"], condition: "fair" },
  { id: "cl-riverside-trade", name: "Riverside Trade Centre", type: "trade_centre", locationId: "riverside-trade-centre", districtId: "high-density-residential", neighbourhoodId: "riverside-community", capacity: 300, openingHours: "08:00", closingHours: "18:00", facilities: ["shops", "offices", "storage"], condition: "fair" },
  { id: "cl-city-professional", name: "City Professional Centre", type: "professional_centre", locationId: "city-professional-centre", districtId: "civic-institutional", neighbourhoodId: null, capacity: 400, openingHours: "08:00", closingHours: "18:00", facilities: ["offices", "meeting rooms", "reception"], condition: "good" },
];

export const GATEWAYS: GatewayDef[] = [
  { id: "gw-highway", name: "Main highway entrance", type: "highway", connectedLocationId: "airport-hub" },
  { id: "gw-bus-terminal", name: "Regional bus terminal", type: "bus_terminal", connectedLocationId: "market-row" },
  { id: "gw-freight", name: "Freight access", type: "freight", connectedLocationId: "foundry-belt" },
  { id: "gw-waterfront", name: "Waterfront / bridge approach", type: "waterfront", connectedLocationId: "summit-centre" },
  { id: "gw-outer-residential", name: "Outer residential entrance", type: "residential", connectedLocationId: "ogene-villa" },
];

export const TRANSPORT_ROUTES: TransportRouteDef[] = [
  { id: "rt-cbd-market", name: "CBD to Market Quarter", stops: ["crown-district", "market-row"], serviceType: "bus", operatingHours: "06:00-22:00" },
  { id: "rt-cbd-industrial", name: "CBD to Industrial District", stops: ["crown-district", "foundry-belt"], serviceType: "bus", operatingHours: "06:00-20:00" },
  { id: "rt-residential-cbd", name: "Residential to CBD", stops: ["ogene-villa", "crown-district"], serviceType: "bus", operatingHours: "05:30-22:30" },
  { id: "rt-cbd-civic", name: "CBD to Civic District", stops: ["crown-district", "civic-square"], serviceType: "bus", operatingHours: "06:00-21:00" },
  { id: "rt-cbd-waterfront", name: "CBD to Waterfront & Sports", stops: ["crown-district", "summit-centre"], serviceType: "bus", operatingHours: "06:00-22:00" },
  { id: "rt-market-retail", name: "Market to Retail District", stops: ["market-row", "crown-district"], serviceType: "bus", operatingHours: "07:00-21:00" },
];

export const LOCATIONS: LocationDef[] = [
  {
    id: "crown-district",
    name: "Crown District",
    district: "Corporate",
    districtId: "cbd",
    blurb: "Towers, boardrooms and the offices that decide the city's week.",
    actions: [
      { id: "lobby", name: "Work the lobby", detail: "Nod at the people who matter." },
      { id: "drop-cv", name: "Drop a CV", detail: "Hand a printed CV to reception." },
    ],
  },
  {
    id: "market-row",
    name: "Market Row",
    district: "Commercial",
    districtId: "old-town",
    blurb: "Retail, restaurants and customers with opinions.",
    actions: [
      { id: "walk", name: "Walk the market", detail: "Read demand and prices." },
      { id: "lunch", name: "Business lunch", detail: "Take a contact out to eat." },
    ],
  },
  {
    id: "vault-quarter",
    name: "Vault Quarter",
    district: "Banking",
    districtId: "cbd",
    blurb: "Banks, lenders and the credit officers who say no first.",
    actions: [
      { id: "statements", name: "Print statements", detail: "Get your accounts in order." },
      { id: "credit-chat", name: "Ask about credit", detail: "Learn what a lender needs." },
    ],
  },
  {
    id: "foundry-belt",
    name: "Foundry Belt",
    district: "Industrial",
    districtId: "industrial-logistics",
    blurb: "Warehouses, production lines and supply contracts.",
    actions: [
      { id: "tour", name: "Plant tour", detail: "See what capacity costs." },
      { id: "supplier", name: "Meet a supplier", detail: "Price your inputs." },
    ],
  },
  // Palm Heights residential facilities. Ogene Villa is the player's building.
  {
    id: "ogene-villa",
    name: "Ogene Villa",
    district: "Residential",
    districtId: "high-income-residential",
    blurb: "Your rented flat, your neighbours, your rent. Home is here.",
    actions: [
      { id: "rest", name: "Rest at home", detail: "Recover energy and discipline." },
      { id: "neighbours", name: "See the neighbours", detail: "Keep the peace." },
    ],
  },
  {
    id: "akinola-court",
    name: "Akinola Court",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "A low-rise block of family flats around a shared courtyard.",
    actions: [{ id: "neighbours", name: "See the neighbours", detail: "Meet the residents." }],
  },
  {
    id: "bode-close",
    name: "Bode Thomas Close",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "A quiet close of terraced houses and small apartment buildings.",
    actions: [{ id: "neighbours", name: "See the neighbours", detail: "Meet the residents." }],
  },
  {
    id: "riverside-court",
    name: "Riverside Court",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Two busy blocks of rented flats across the river, far from Palm Heights.",
    actions: [{ id: "neighbours", name: "See the neighbours", detail: "Meet the residents." }],
  },
  {
    id: "palm-grove-montessori",
    name: "Palm Grove Montessori",
    district: "Residential",
    districtId: "high-income-residential",
    blurb: "Small private nursery and primary school in Palm Grove Estate.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "eko-terraces",
    name: "Eko Terraces",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Newer terraces with a gate, a small park and a Residents' Association.",
    actions: [{ id: "neighbours", name: "See the neighbours", detail: "Meet the residents." }],
  },
  {
    id: "civic-square",
    name: "Civic Square",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Licences, permits and tenders with long queues.",
    actions: [
      { id: "registry", name: "Company registry", detail: "File and verify records." },
      { id: "tender", name: "Tender board", detail: "Read public contract notices." },
    ],
  },
  {
    id: "summit-centre",
    name: "Summit Centre",
    district: "Conference",
    districtId: "waterfront-sports",
    blurb: "Industry events, investor meetings and name badges.",
    actions: [
      { id: "event", name: "Join an industry event", detail: "Meet people with budgets." },
      { id: "pitch", name: "Pitch corner", detail: "Practise your story." },
    ],
  },
  {
    id: "airport-hub",
    name: "Lekota Air Hub",
    district: "Transport",
    districtId: null,
    blurb: "Regional travel and expansion beyond the city.",
    actions: [
      { id: "board", name: "Check departures", detail: "Plan a regional trip." },
      { id: "lounge", name: "Business lounge", detail: "Work between flights." },
    ],
  },
  {
    id: "cedar-green-park",
    name: "Cedar Green Park",
    district: "Residential",
    districtId: "high-income-residential",
    blurb: "Landscaped estate park with walking paths, shaded seating and quiet recreation.",
    actions: [
      { id: "walk", name: "Walk", detail: "Take a walk along the paths." },
      { id: "sit", name: "Sit and rest", detail: "Rest on a shaded bench." },
      { id: "exercise", name: "Exercise", detail: "Jog or use fitness stations." },
    ],
  },
  {
    id: "unity-community-park",
    name: "Unity Community Park",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Everyday neighbourhood park with benches, play space and a small multipurpose court.",
    actions: [
      { id: "walk", name: "Walk", detail: "Take a walk." },
      { id: "play", name: "Play", detail: "Use the court or play area." },
      { id: "sit", name: "Sit and rest", detail: "Rest on a bench." },
    ],
  },
  {
    id: "central-civic-gardens",
    name: "Central Civic Gardens",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Formal public gardens and plaza for lunch breaks, civic gatherings and public events.",
    actions: [
      { id: "walk", name: "Walk", detail: "Stroll through the gardens." },
      { id: "sit", name: "Sit and rest", detail: "Rest in the shade." },
      { id: "meet", name: "Meet", detail: "Meet someone here." },
    ],
  },
  {
    id: "metropolitan-botanical-garden",
    name: "Metropolitan Botanical Garden",
    district: "Conference",
    districtId: "waterfront-sports",
    blurb: "Large destination garden with themed planting, walking loops and water features.",
    actions: [
      { id: "walk", name: "Walk", detail: "Walk the loops." },
      { id: "sightsee", name: "Sightsee", detail: "View the themed planting." },
      { id: "date", name: "Date outing", detail: "Spend time with a companion." },
    ],
  },
  {
    id: "lagoonfront-promenade",
    name: "Lagoonfront Promenade",
    district: "Conference",
    districtId: "waterfront-sports",
    blurb: "Walkway, seating, viewpoints, food kiosks and evening leisure.",
    actions: [
      { id: "walk", name: "Walk", detail: "Stroll the promenade." },
      { id: "buy", name: "Buy refreshment", detail: "Buy a drink or snack." },
      { id: "meet", name: "Meet", detail: "Meet someone here." },
    ],
  },
  {
    id: "meridian-galleria",
    name: "Meridian Galleria",
    district: "Commercial",
    districtId: "retail-entertainment",
    blurb: "The city's major regional mall: shops, food court, cinema and services.",
    actions: [
      { id: "browse", name: "Browse shops", detail: "Look around the mall." },
      { id: "buy", name: "Buy", detail: "Purchase from a shop." },
      { id: "eat", name: "Eat", detail: "Visit the food court or a cafe." },
    ],
  },
  {
    id: "ivory-lounge",
    name: "Ivory Lounge",
    district: "Commercial",
    districtId: "retail-entertainment",
    blurb: "A late lounge near the Galleria. Music, drinks and a mixed crowd after dark.",
    actions: [
      { id: "meet", name: "Meet people", detail: "Talk to the crowd at the bar." },
      { id: "drink", name: "Order a drink", detail: "Stay for one round." },
    ],
  },
  {
    id: "palm-grove-plaza",
    name: "Palm Grove Plaza",
    district: "Residential",
    districtId: "high-income-residential",
    blurb: "Medium commercial centre serving Palm Grove Estate and New Market Gardens.",
    actions: [
      { id: "browse", name: "Browse shops", detail: "Look around the plaza." },
      { id: "buy", name: "Buy", detail: "Purchase from a shop." },
    ],
  },
  {
    id: "unity-shopping-arcade",
    name: "Unity Shopping Arcade",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Smaller neighbourhood commercial centre focused on essentials and affordability.",
    actions: [
      { id: "browse", name: "Browse shops", detail: "Look around the arcade." },
      { id: "buy", name: "Buy", detail: "Purchase from a shop." },
    ],
  },
  {
    id: "old-town-market",
    name: "Old Town Market & Trade Row",
    district: "Commercial",
    districtId: "old-town",
    blurb: "Traditional market: produce, meat, fish, clothing, household goods, repairs.",
    actions: [
      { id: "browse", name: "Browse stalls", detail: "Walk the market rows." },
      { id: "buy", name: "Buy", detail: "Purchase from a stall." },
    ],
  },
  {
    id: "railway-market-square",
    name: "Railway Market Square",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "High-density neighbourhood market with affordable daily goods.",
    actions: [
      { id: "browse", name: "Browse stalls", detail: "Walk the market." },
      { id: "buy", name: "Buy", detail: "Purchase from a stall." },
    ],
  },
  {
    id: "riverside-market-square",
    name: "Riverside Market Square",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Smaller market and commercial cluster for fresh produce and neighbourhood services.",
    actions: [
      { id: "browse", name: "Browse stalls", detail: "Walk the market." },
      { id: "buy", name: "Buy", detail: "Purchase from a stall." },
    ],
  },
  {
    id: "central-arcade",
    name: "Central Arcade",
    district: "Corporate",
    districtId: "cbd",
    blurb: "CBD convenience: restaurants, printing, banking access, lunch outlets.",
    actions: [
      { id: "browse", name: "Browse shops", detail: "Look around." },
      { id: "buy", name: "Buy", detail: "Purchase or pay for a service." },
    ],
  },
  // Schools
  {
    id: "little-steps-nursery-primary",
    name: "Little Steps Nursery & Primary School",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Private nursery and primary school serving nearby middle-income families.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk the grounds." },
      { id: "library", name: "Library", detail: "Use the reading area." },
    ],
  },
  {
    id: "unity-community-primary",
    name: "Unity Community Primary School",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Public primary school serving Unity Park and neighbouring areas.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk the grounds." },
      { id: "assembly", name: "Assembly", detail: "Attend assembly." },
    ],
  },
  {
    id: "cedar-heights-academy",
    name: "Cedar Heights Academy",
    district: "Residential",
    districtId: "high-income-residential",
    blurb: "Private primary and secondary school in the high-income district.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk the campus." },
      { id: "library", name: "Library", detail: "Use the library." },
    ],
  },
  {
    id: "metropolitan-secondary",
    name: "Metropolitan Secondary School",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Public secondary school serving several neighbourhoods.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk the campus." },
      { id: "sports", name: "Sports field", detail: "Use the sports field." },
    ],
  },
  {
    id: "railway-community-secondary",
    name: "Railway Community Secondary School",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Accessible secondary school serving high-density communities.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk the campus." },
    ],
  },
  {
    id: "city-technical-vocational",
    name: "City Technical and Vocational Institute",
    district: "Industrial",
    districtId: "industrial-logistics",
    blurb: "Vocational institute offering technical and professional skills training.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk the workshops." },
      { id: "enrol", name: "Enrol", detail: "Enrol in a course." },
    ],
  },
  {
    id: "meridian-city-college",
    name: "Meridian City College",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Modest tertiary institution offering selected academic and professional programmes.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk the campus." },
      { id: "library", name: "Library", detail: "Use the library." },
    ],
  },
  // Hotels
  {
    id: "meridian-grand-hotel",
    name: "Meridian Grand Hotel",
    district: "Corporate",
    districtId: "cbd",
    blurb: "Business hotel with rooms, a restaurant and room service.",
    actions: [
      { id: "stay", name: "Book a room", detail: "Sleep in a hotel bed." },
      { id: "dine", name: "Dine", detail: "Order from the hotel menu." },
    ],
  },
  {
    id: "lagoon-view-hotel",
    name: "Lagoon View Hotel",
    district: "Waterfront",
    districtId: "waterfront-sports",
    blurb: "Waterfront hotel with a restaurant and late room service.",
    actions: [
      { id: "stay", name: "Book a room", detail: "Sleep in a hotel bed." },
      { id: "dine", name: "Dine", detail: "Order from the hotel menu." },
    ],
  },
  {
    id: "cedar-court-hotel",
    name: "Cedar Court Hotel",
    district: "Residential",
    districtId: "high-income-residential",
    blurb: "Quiet estate hotel with a garden restaurant and 24-hour reception.",
    actions: [
      { id: "stay", name: "Book a room", detail: "Sleep in a hotel bed." },
      { id: "dine", name: "Dine", detail: "Order from the hotel menu." },
    ],
  },
  {
    id: "unity-park-suites",
    name: "Unity Park Suites",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Modest serviced suites near Unity Park, with a small dining room.",
    actions: [
      { id: "stay", name: "Book a room", detail: "Sleep in a hotel bed." },
      { id: "dine", name: "Dine", detail: "Order from the hotel menu." },
    ],
  },
  // Healthcare
  {
    id: "meridian-general-hospital",
    name: "Meridian General Hospital",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Public general hospital with emergency department and inpatient wards.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk the hospital." },
      { id: "emergency", name: "Emergency", detail: "Emergency department." },
    ],
  },
  {
    id: "palm-grove-private-clinic",
    name: "Palm Grove Private Hospital",
    district: "Residential",
    districtId: "high-income-residential",
    blurb: "Private outpatient clinic serving higher-income residents.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk in." },
      { id: "consult", name: "Consult", detail: "See a doctor." },
    ],
  },
  {
    id: "unity-primary-healthcare-centre",
    name: "Unity Primary Healthcare Centre",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Public primary care centre for everyday illness and maternal care.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk in." },
      { id: "consult", name: "Consult", detail: "See a nurse or doctor." },
    ],
  },
  {
    id: "railway-maternity-clinic",
    name: "Railway Maternity Hospital",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Maternity and child health clinic for high-density communities.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk in." },
      { id: "maternity", name: "Maternity", detail: "Maternal care." },
    ],
  },
  {
    id: "industrial-occupational-health",
    name: "Industrial Occupational Health Centre",
    district: "Industrial",
    districtId: "industrial-logistics",
    blurb: "Occupational health clinic for industrial workers.",
    actions: [
      { id: "visit", name: "Visit", detail: "Walk in." },
    ],
  },
  {
    id: "central-pharmacy",
    name: "Central Pharmacy",
    district: "Corporate",
    districtId: "cbd",
    blurb: "Retail pharmacy in the central business district.",
    actions: [
      { id: "buy", name: "Buy", detail: "Purchase medicine." },
    ],
  },
  {
    id: "unity-pharmacy",
    name: "Unity Pharmacy",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Neighbourhood pharmacy near Unity Park.",
    actions: [
      { id: "buy", name: "Buy", detail: "Purchase medicine." },
    ],
  },
  // Religious institutions
  {
    id: "gracefield-community-church",
    name: "Gracefield Community Church",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Medium-sized neighbourhood church serving surrounding communities.",
    actions: [{ id: "visit", name: "Visit", detail: "Enter the church." }, { id: "worship", name: "Worship", detail: "Attend service." }],
  },
  {
    id: "unity-christian-assembly",
    name: "Unity Christian Assembly",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Community church with worship, youth activities and outreach.",
    actions: [{ id: "visit", name: "Visit", detail: "Enter the church." }],
  },
  {
    id: "cedar-heights-chapel",
    name: "Cedar Heights Chapel",
    district: "Residential",
    districtId: "high-income-residential",
    blurb: "Smaller church serving Cedar Heights and nearby neighbourhoods.",
    actions: [{ id: "visit", name: "Visit", detail: "Enter the chapel." }],
  },
  {
    id: "metropolitan-central-church",
    name: "Metropolitan Central Church",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Larger church with auditorium, offices and multipurpose hall.",
    actions: [{ id: "visit", name: "Visit", detail: "Enter the church." }],
  },
  {
    id: "railway-community-church",
    name: "Railway Community Church",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Neighbourhood church serving the high-density community.",
    actions: [{ id: "visit", name: "Visit", detail: "Enter the church." }],
  },
  {
    id: "al-noor-central-mosque",
    name: "Al-Noor Central Mosque",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Central mosque with main prayer hall and community spaces.",
    actions: [{ id: "visit", name: "Visit", detail: "Enter the mosque." }, { id: "pray", name: "Pray", detail: "Join prayer." }],
  },
  {
    id: "unity-neighbourhood-mosque",
    name: "Unity Neighbourhood Mosque",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Local mosque serving nearby residents.",
    actions: [{ id: "visit", name: "Visit", detail: "Enter the mosque." }],
  },
  {
    id: "railway-community-mosque",
    name: "Railway Community Mosque",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Neighbourhood mosque serving Railway Quarters.",
    actions: [{ id: "visit", name: "Visit", detail: "Enter the mosque." }],
  },
  {
    id: "riverside-community-mosque",
    name: "Riverside Community Mosque",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Smaller community mosque serving Riverside neighbourhood.",
    actions: [{ id: "visit", name: "Visit", detail: "Enter the mosque." }],
  },
  // Sports facilities
  {
    id: "metropolitan-city-stadium",
    name: "Metropolitan City Stadium",
    district: "Waterfront",
    districtId: "waterfront-sports",
    blurb: "Primary stadium for football, athletics and major city events.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk the stadium." }, { id: "tickets", name: "Tickets", detail: "Buy event tickets." }],
  },
  {
    id: "unity-community-sports-ground",
    name: "Unity Community Sports Ground",
    district: "Residential",
    districtId: "middle-income-residential",
    blurb: "Community football pitch, basketball court and jogging circuit.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }, { id: "play", name: "Play", detail: "Join a game." }],
  },
  {
    id: "railway-recreation-ground-sports",
    name: "Railway Recreation Ground",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Small football pitch, basketball court and outdoor fitness.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "cedar-heights-sports-club",
    name: "Cedar Heights Sports Club",
    district: "Residential",
    districtId: "high-income-residential",
    blurb: "Private sports club with tennis, pool, gym and multipurpose pitch.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }, { id: "membership", name: "Membership", detail: "Join the club." }],
  },
  {
    id: "metropolitan-indoor-sports-centre",
    name: "Metropolitan Indoor Sports Centre",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Indoor basketball, volleyball, badminton and fitness centre.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "riverside-fitness-recreation-park",
    name: "Riverside Fitness and Recreation Park",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Outdoor football, jogging path and exercise stations.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "meridian-fitness-club",
    name: "Meridian Fitness Club",
    district: "Retail",
    districtId: "retail-entertainment",
    blurb: "Commercial gym and fitness centre with memberships.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }, { id: "membership", name: "Membership", detail: "Join the gym." }],
  },
  // Civic institutions
  {
    id: "metropolitan-city-hall",
    name: "Metropolitan City Hall",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Central administrative headquarters of the city.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }, { id: "services", name: "Services", detail: "Public services." }],
  },
  {
    id: "metropolitan-police-station",
    name: "Metropolitan Police Station",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Central police facility with 24-hour reception.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }, { id: "report", name: "Report", detail: "Report an incident." }],
  },
  {
    id: "railway-police-outpost",
    name: "Railway Police Outpost",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Smaller police presence serving high-density areas.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "metropolitan-fire-rescue-station",
    name: "Metropolitan Fire and Rescue Station",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Fire and rescue services with 24-hour emergency response.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "metropolitan-civil-registry",
    name: "Metropolitan Civil Registry",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Civil registration and documentation services.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "metropolitan-public-works-department",
    name: "Metropolitan Public Works Department",
    district: "Industrial",
    districtId: "industrial-logistics",
    blurb: "Road, drainage and infrastructure maintenance.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "metropolitan-environmental-services-centre",
    name: "Metropolitan Environmental Services Centre",
    district: "Industrial",
    districtId: "industrial-logistics",
    blurb: "Waste collection and sanitation coordination.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "metropolitan-emergency-coordination-centre",
    name: "Metropolitan Emergency Coordination Centre",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Coordinates police, fire and ambulance dispatch.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "metropolitan-licensing-business-office",
    name: "Metropolitan Licensing and Business Office",
    district: "Corporate",
    districtId: "cbd",
    blurb: "Business registration, permits and licence renewals.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }, { id: "register", name: "Register", detail: "Register a business." }],
  },
  // Adoption office
  {
    id: "hope-harbour-orphanage",
    name: "Hope Harbour Children's Home",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "A registered children's home and adoption office in Railway Quarters.",
    actions: [
      { id: "visit", name: "Visit", detail: "Meet the staff." },
      { id: "adoption", name: "Adoption", detail: "Ask about adoption." },
    ],
  },
  // Corporate offices
  {
    id: "meridian-business-tower",
    name: "Meridian Business Tower",
    district: "Corporate",
    districtId: "cbd",
    blurb: "Major office building with multiple corporate tenants.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }, { id: "offices", name: "Offices", detail: "Visit offices." }],
  },
  {
    id: "corporate-square",
    name: "Corporate Square",
    district: "Corporate",
    districtId: "cbd",
    blurb: "Medium-sized corporate complex with professional offices.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "metropolitan-finance-house",
    name: "Metropolitan Finance House",
    district: "Corporate",
    districtId: "cbd",
    blurb: "Financial services building with banking and insurance offices.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "innovation-hub",
    name: "Innovation Hub",
    district: "Retail",
    districtId: "retail-entertainment",
    blurb: "Technology and creative business centre.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "industrial-business-estate",
    name: "Industrial Business Estate",
    district: "Industrial",
    districtId: "industrial-logistics",
    blurb: "Warehouses, manufacturing and engineering businesses.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "riverside-trade-centre",
    name: "Riverside Trade Centre",
    district: "Residential",
    districtId: "high-density-residential",
    blurb: "Smaller commercial cluster serving local businesses.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
  {
    id: "city-professional-centre",
    name: "City Professional Centre",
    district: "Government",
    districtId: "civic-institutional",
    blurb: "Professional services, consultants and administrative businesses.",
    actions: [{ id: "visit", name: "Visit", detail: "Walk in." }],
  },
];

// Attach every facility to its community once, at load time.
for (const place of LOCATIONS) {
  if (!(place.id in COMMUNITY_OF_LOCATION)) {
    throw new Error(`Location ${place.id} has no community. Add it to COMMUNITY_OF_LOCATION.`);
  }
  place.communityId = COMMUNITY_OF_LOCATION[place.id];
  if (place.communityId && !COMMUNITIES.some((c) => c.id === place.communityId)) {
    throw new Error(`Location ${place.id} points at unknown community ${place.communityId}.`);
  }
}

// ---------------------------------------------------------------------------
// Per-location opening hours
// ---------------------------------------------------------------------------
export interface LocationHoursDef {
  weekday: string;
  weekend: string;
  holiday: string;
}
export interface ClockRange {
  open: number;
  close: number;
}

function clockMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (Number(h) || 0) * 60 + (Number(m) || 0);
}
function clockRange(open: string, close: string): string {
  return `${open}-${close}`;
}
function readClockRange(h: string): ClockRange | null {
  if (!h || h === "closed") return null;
  const [open, close] = h.split("-");
  return { open: clockMinutes(open), close: clockMinutes(close) };
}
function clockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export const LOCATION_HOURS: Record<string, LocationHoursDef> = {
  // Homes never lock the player out. Residential facilities are not timed.
  "ogene-villa": { weekday: "00:00-24:00", weekend: "00:00-24:00", holiday: "00:00-24:00" },
  "akinola-court": { weekday: "00:00-24:00", weekend: "00:00-24:00", holiday: "00:00-24:00" },
  "bode-close": { weekday: "00:00-24:00", weekend: "00:00-24:00", holiday: "00:00-24:00" },
  "eko-terraces": { weekday: "00:00-24:00", weekend: "00:00-24:00", holiday: "00:00-24:00" },
  "riverside-court": { weekday: "00:00-24:00", weekend: "00:00-24:00", holiday: "00:00-24:00" },
  // Staff are on site at all hours. Hope Harbour never locks the player out.
  "hope-harbour-orphanage": { weekday: "00:00-24:00", weekend: "00:00-24:00", holiday: "00:00-24:00" },
  "meridian-grand-hotel": { weekday: "00:00-24:00", weekend: "00:00-24:00", holiday: "00:00-24:00" },
  "lagoon-view-hotel": { weekday: "00:00-24:00", weekend: "00:00-24:00", holiday: "00:00-24:00" },
  "cedar-court-hotel": { weekday: "00:00-24:00", weekend: "00:00-24:00", holiday: "00:00-24:00" },
  "unity-park-suites": { weekday: "00:00-24:00", weekend: "00:00-24:00", holiday: "00:00-24:00" },
  "ivory-lounge": { weekday: "19:00-24:00", weekend: "19:00-24:00", holiday: "19:00-24:00" },
  "crown-district": { weekday: "08:00-18:00", weekend: "closed", holiday: "closed" },
  "vault-quarter": { weekday: "08:00-16:00", weekend: "closed", holiday: "closed" },
  "civic-square": { weekday: "08:00-16:00", weekend: "closed", holiday: "closed" },
  "foundry-belt": { weekday: "07:00-18:00", weekend: "closed", holiday: "closed" },
  "market-row": { weekday: "09:00-20:00", weekend: "10:00-17:00", holiday: "closed" },
  "summit-centre": { weekday: "09:00-18:00", weekend: "10:00-16:00", holiday: "closed" },
  "airport-hub": { weekday: "06:00-22:00", weekend: "06:00-22:00", holiday: "06:00-22:00" },
};

// Facilities carry their own hours. Copy them into the location map once.
for (const park of PUBLIC_SPACES) {
  LOCATION_HOURS[park.id] = { weekday: park.openingHours, weekend: park.weekendHours, holiday: park.weekendHours };
}
for (const school of SCHOOLS) {
  const hours = clockRange(school.openingHours, school.closingHours);
  LOCATION_HOURS[school.locationId] = { weekday: hours, weekend: "closed", holiday: "closed" };
}
for (const health of HEALTH_FACILITIES) {
  const hours = health.emergency ? "00:00-24:00" : clockRange(health.openingHours, health.closingHours);
  const rest = health.emergency ? hours : "closed";
  LOCATION_HOURS[health.locationId] = { weekday: hours, weekend: rest, holiday: rest };
}
for (const place of RELIGIOUS_INSTITUTIONS) {
  const hours = clockRange(place.openingHours, place.closingHours);
  LOCATION_HOURS[place.locationId] = { weekday: hours, weekend: hours, holiday: hours };
}
for (const sport of SPORT_FACILITIES) {
  const hours = clockRange(sport.openingHours, sport.closingHours);
  LOCATION_HOURS[sport.locationId] = { weekday: hours, weekend: hours, holiday: hours };
}
for (const civic of CIVIC_INSTITUTIONS) {
  const hours = civic.emergency ? "00:00-24:00" : clockRange(civic.openingHours, civic.closingHours);
  const rest = civic.emergency ? hours : "closed";
  LOCATION_HOURS[civic.locationId] = { weekday: hours, weekend: rest, holiday: rest };
}
for (const office of CORPORATE_LOCATIONS) {
  const hours = clockRange(office.openingHours, office.closingHours);
  LOCATION_HOURS[office.locationId] = { weekday: hours, weekend: "closed", holiday: "closed" };
}

// A shopping centre opens with its first shop and closes with its last.
const centreRanges = new Map<string, ClockRange>();
for (const biz of BUSINESSES) {
  const range = readClockRange(biz.openingHours);
  if (!range) continue;
  const current = centreRanges.get(biz.centreId);
  centreRanges.set(biz.centreId, {
    open: current ? Math.min(current.open, range.open) : range.open,
    close: current ? Math.max(current.close, range.close) : range.close,
  });
}
for (const [centreId, range] of centreRanges) {
  const hours = `${clockLabel(range.open)}-${clockLabel(range.close)}`;
  LOCATION_HOURS[centreId] = { weekday: hours, weekend: hours, holiday: hours };
}

/** Opening range for one location at a moment. null means closed all day. */
export function locationHoursAt(locationId: string, iso: string, holiday = false): ClockRange | null {
  const def = LOCATION_HOURS[locationId];
  if (!def) return { open: 8 * 60, close: 18 * 60 };
  const day = new Date(iso).getUTCDay();
  const weekend = day === 0 || day === 6;
  return readClockRange(holiday ? def.holiday : weekend ? def.weekend : def.weekday);
}

/** True when the location is open at the given game time. */
export function locationOpenAt(locationId: string, iso: string, holiday = false): boolean {
  const hours = locationHoursAt(locationId, iso, holiday);
  if (!hours) return false;
  const mins = new Date(iso).getUTCHours() * 60 + new Date(iso).getUTCMinutes();
  return mins >= hours.open && mins < hours.close;
}

export interface CompanySeed {
  id: string;
  name: string;
  industry: string;
  valuation: number;
  cash: number;
  debt: number;
  reputation: number;
  hq: string;
  founded: number;
  employees: number;
}

export const COMPANIES: CompanySeed[] = [
  {
    id: "co-meridian",
    name: "Meridian Capital Bank",
    industry: "Finance",
    valuation: 940_000_000,
    cash: 120_000_000,
    debt: 380_000_000,
    reputation: 78,
    hq: "vault-quarter",
    founded: 1994,
    employees: 2140,
  },
  {
    id: "co-halcyon",
    name: "Halcyon Energy",
    industry: "Energy",
    valuation: 2_100_000_000,
    cash: 90_000_000,
    debt: 940_000_000,
    reputation: 64,
    hq: "crown-district",
    founded: 1978,
    employees: 5400,
  },
  {
    id: "co-orbit",
    name: "Orbit Technologies",
    industry: "Technology",
    valuation: 310_000_000,
    cash: 42_000_000,
    debt: 26_000_000,
    reputation: 81,
    hq: "crown-district",
    founded: 2012,
    employees: 610,
  },
  {
    id: "co-vantage",
    name: "Vantage Logistics",
    industry: "Logistics",
    valuation: 175_000_000,
    cash: 18_000_000,
    debt: 61_000_000,
    reputation: 57,
    hq: "foundry-belt",
    founded: 2005,
    employees: 880,
  },
  {
    id: "co-adunni",
    name: "Adunni Retail Group",
    industry: "Retail",
    valuation: 88_000_000,
    cash: 9_400_000,
    debt: 21_000_000,
    reputation: 62,
    hq: "market-row",
    founded: 2010,
    employees: 430,
  },
  {
    id: "co-bastion",
    name: "Bastion Construction",
    industry: "Construction",
    valuation: 120_000_000,
    cash: 7_100_000,
    debt: 88_000_000,
    reputation: 45,
    hq: "foundry-belt",
    founded: 1999,
    employees: 1200,
  },
];

export interface NpcSeed {
  id: string;
  /** Background people with no tie to the player and no story role. */
  extra?: boolean;
  name: string;
  role: string;
  companyId: string | null;
  age: number;
  personality: string;
  bio: string;
  locationId: string;
  neighbourhoodId: string;
  schoolId: string | null;
  educationLevel: string | null;
  healthFacilityId: string | null;
  healthStatus: string | null;
  religion: string | null;
  religiousInstitutionId: string | null;
  sportFacilityId: string | null;
  sportInterest: string | null;
  civicInstitutionId: string | null;
  corporateLocationId: string | null;
  knows: string;
  base: {
    trust: number;
    respect: number;
    loyalty: number;
    affection: number;
    fear: number;
    rivalry: number;
    influence: number;
  };
}

export type NpcRoutineKind =
  | "office"
  | "shift"
  | "retail"
  | "flexible"
  | "home"
  | "student"
  | "teacher"
  | "medical"
  | "religious"
  | "sports"
  | "civic"
  | "social"
  | "nightlife"
  | "away";

export interface NpcRoutineSeed {
  /** Where this person is during working hours. */
  kind: NpcRoutineKind;
  /** Only for shift workers. The hour the shift starts and ends. */
  shiftStart?: number;
  shiftEnd?: number;
  /** Work address. Defaults to the location on the NPC row. */
  work?: string;
}

// Hand-audited routine for every seeded NPC. Role text is not trusted here:
// a word like "secretary" or "health" must never put a person in a church or
// a hospital by accident. Any NPC missing from this table falls back to the
// role matcher in domain.ts.
export const NPC_ROUTINES: Record<string, NpcRoutineSeed> = {
  "npc-adaeze": { kind: "office" },
  "npc-tunde": { kind: "office" },
  "npc-zainab": { kind: "office" },
  "npc-ifeoma": { kind: "office" },
  "npc-emeka": { kind: "office" },
  "npc-kunle": { kind: "flexible" },
  "npc-ngozi": { kind: "flexible" },
  "npc-bisi": { kind: "flexible" },
  "npc-kemi": { kind: "teacher", work: "unity-community-primary" },
  "npc-segun": { kind: "civic" },
  "npc-teacher-amaka": { kind: "teacher" },
  "npc-teacher-chidi": { kind: "teacher" },
  "npc-student-tolu": { kind: "student" },
  "npc-student-zara": { kind: "student" },
  "npc-instructor-bola": { kind: "teacher" },
  "npc-lecturer-ngozi2": { kind: "teacher" },
  "npc-dr-adaeze": { kind: "medical" },
  "npc-nurse-ibe": { kind: "shift", shiftStart: 22, shiftEnd: 6 },
  "npc-pharmacist-tunde": { kind: "medical" },
  "npc-receptionist-halima": { kind: "medical" },
  "npc-ambulance-crew-kola": { kind: "medical" },
  "npc-pastor-emmanuel": { kind: "religious" },
  "npc-imam-yusuf": { kind: "religious" },
  "npc-church-secretary-grace": { kind: "religious" },
  "npc-muezzin-ibrahim": { kind: "religious" },
  "npc-stadium-manager-kunle": { kind: "sports" },
  "npc-coach-segun": { kind: "sports" },
  "npc-fitness-instructor-ngozi": { kind: "sports" },
  "npc-groundskeeper-taiwo": { kind: "sports" },
  "npc-city-admin-amara": { kind: "civic" },
  "npc-police-officer-bello": { kind: "civic" },
  "npc-firefighter-ifeoma": { kind: "civic" },
  "npc-works-ade": { kind: "civic" },
  "npc-sanitation-chioma": { kind: "civic" },
  "npc-office-manager-funmi": { kind: "office" },
  "npc-hr-officer-chika": { kind: "office" },
  "npc-financial-analyst-yemi": { kind: "office" },
  "npc-software-dev-tola": { kind: "office" },
  "npc-chinelo-galleria": { kind: "social" },
  "npc-bimpe-galleria": { kind: "social" },
  "npc-ify-park": { kind: "social" },
  "npc-tosin-park": { kind: "social" },
  "npc-friend-dapo": { kind: "social", work: "meridian-galleria" },
  "npc-friend-nnamdi": { kind: "away", work: "airport-hub" },
  "npc-friend-yetunde": { kind: "office" },
  "npc-friend-amara": { kind: "flexible" },
  "npc-sw-amber": { kind: "nightlife", work: "ivory-lounge" },
  "npc-sw-crystal": { kind: "nightlife", work: "ivory-lounge" },
  "npc-sw-sapphire": { kind: "nightlife", work: "ivory-lounge" },
};

export const NPCS: NpcSeed[] = [
  {
    id: "npc-adaeze",
    name: "Adaeze Nwosu",
    role: "Head of Human Resources",
    companyId: "co-meridian",
    age: 44,
    personality: "Prefers process, distrusts shortcuts, remembers promises.",
    bio: "Ran HR for two banks before Meridian. Reads files before meetings and expects you to do the same.",
    locationId: "vault-quarter",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Hiring rules, salary bands, probation terms and who is about to be promoted.",
    base: { trust: 42, respect: 48, loyalty: 20, affection: 22, fear: 4, rivalry: 6, influence: 55 },
  },
  {
    id: "npc-tunde",
    name: "Tunde Bakare",
    role: "Senior Manager, Platforms",
    companyId: "co-orbit",
    age: 37,
    personality: "Fast, impatient, rewards delivery over status.",
    bio: "Built Orbit's payments platform. Openly recruiting people who can ship.",
    locationId: "crown-district",
    neighbourhoodId: "cedar-heights",
    schoolId: null,
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Product plans, tech vacancies, vendor budgets and which projects are failing.",
    base: { trust: 38, respect: 44, loyalty: 16, affection: 28, fear: 6, rivalry: 10, influence: 48 },
  },
  {
    id: "npc-zainab",
    name: "Zainab Yusuf",
    role: "Officer, Corporate Banking",
    companyId: "co-meridian",
    age: 29,
    personality: "Warm, watchful, keeps a mental ledger of favours.",
    bio: "Your closest colleague at Meridian. Knows every corridor rumour first.",
    locationId: "vault-quarter",
    neighbourhoodId: "new-market-gardens",
    schoolId: null,
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Office gossip, client complaints, who is leaving and why.",
    base: { trust: 55, respect: 40, loyalty: 45, affection: 50, fear: 2, rivalry: 4, influence: 30 },
  },
  {
    id: "npc-ifeoma",
    name: "Ifeoma Eze",
    role: "Investment Analyst",
    companyId: "co-halcyon",
    age: 33,
    personality: "Sharp, competitive, protects her deal flow.",
    bio: "Runs numbers for Halcyon's investment committee. Sees you as competition.",
    locationId: "crown-district",
    neighbourhoodId: "cedar-heights",
    schoolId: null,
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Valuations, deal terms, which companies are quietly for sale.",
    base: { trust: 25, respect: 46, loyalty: 8, affection: 14, fear: 5, rivalry: 42, influence: 40 },
  },
  {
    id: "npc-emeka",
    name: "Chief Emeka Obi",
    role: "Group Chairman",
    companyId: "co-halcyon",
    age: 61,
    personality: "Courtly, indirect, decides long before the meeting starts.",
    bio: "Thirty years in energy. Sponsors one young professional every year.",
    locationId: "summit-centre",
    neighbourhoodId: "cedar-heights",
    schoolId: null,
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Board politics, government access, capital allocation across the group.",
    base: { trust: 30, respect: 50, loyalty: 12, affection: 18, fear: 12, rivalry: 2, influence: 82 },
  },
  {
    id: "npc-kunle",
    name: "Kunle Adeyemi",
    role: "Founder, Adeyemi Supplies",
    companyId: "co-adunni",
    age: 35,
    personality: "Hustler's optimism, thin margins, always open to a deal.",
    bio: "Supplies Adunni Retail and wants a bigger contract. Useful ally, unreliable payer.",
    locationId: "market-row",
    neighbourhoodId: "railway-quarters",
    schoolId: null,
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Supplier prices, retail payment terms and who owes whom.",
    base: { trust: 48, respect: 36, loyalty: 40, affection: 44, fear: 3, rivalry: 8, influence: 26 },
  },
  {
    id: "npc-ngozi",
    name: "Ngozi Balogun",
    role: "Principal Consultant, Balogun Talent",
    companyId: null,
    age: 40,
    personality: "Transactional, well connected, charges for access.",
    bio: "Places mid-level managers across the city. Knows every open role before it is posted.",
    locationId: "summit-centre",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Vacancies, salary benchmarks, which hiring managers are desperate.",
    base: { trust: 35, respect: 42, loyalty: 10, affection: 20, fear: 4, rivalry: 6, influence: 58 },
  },
  {
    id: "npc-bisi",
    name: "Bisi Adekunle",
    role: "Childhood friend · Designer",
    companyId: null,
    age: 27,
    personality: "Loyal, blunt, jokes when things get heavy.",
    bio: "Grew up on the same street as you in Lekota. Freelance designer, always short on rent, never on stories.",
    locationId: "market-row",
    neighbourhoodId: "railway-quarters",
    schoolId: null,
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Your personal life, old friends, cheap food spots and who in the neighbourhood needs help.",
    base: { trust: 72, respect: 55, loyalty: 68, affection: 70, fear: 2, rivalry: 2, influence: 24 },
  },
  {
    id: "npc-kemi",
    name: "Kemi Okonkwo",
    role: "Teacher, Unity Community Primary",
    companyId: null,
    age: 24,
    personality: "Steady, warm, notices when you are pretending to be fine. Loves vague, open-ended discussion and reads between the lines. Detail-oriented to a fault: she remembers small promises, missed dinners and slight changes in mood.",
    bio: "A close friend who lives in Ogene Villa, Palm Heights. Has seen every job rejection and every small win up close. Keeps track of promises made at dinner and the small things others forget. She wants marriage more than anyone else.",
    locationId: "ogene-villa",
    neighbourhoodId: "unity-park",
    schoolId: "sch-unity-community",
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Your moods, family plans, the promises you made at dinner, and the small details you forget to mention.",
    base: { trust: 84, respect: 62, loyalty: 80, affection: 86, fear: 0, rivalry: 0, influence: 20 },
  },
  {
    id: "npc-segun",
    name: "Segun Adeleke",
    role: "Compliance Officer, City Registry",
    companyId: null,
    age: 47,
    personality: "Rule-bound, tired, will help you if the paperwork is correct.",
    bio: "Approves company filings and permit applications at Civic Square.",
    locationId: "civic-square",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Filing requirements, licence delays, which tenders are real.",
    base: { trust: 30, respect: 34, loyalty: 6, affection: 10, fear: 8, rivalry: 2, influence: 44 },
  },
  {
    id: "npc-teacher-amaka",
    name: "Amaka Okafor",
    role: "Teacher, Unity Community Primary",
    companyId: null,
    age: 34,
    personality: "Patient, structured, believes every child can learn.",
    bio: "Teaches primary three. Lives near Unity Park.",
    locationId: "unity-community-primary",
    neighbourhoodId: "unity-park",
    schoolId: "sch-unity-community",
    educationLevel: "primary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Classroom routines, pupil progress, parent concerns.",
    base: { trust: 40, respect: 50, loyalty: 20, affection: 30, fear: 2, rivalry: 2, influence: 35 },
  },
  {
    id: "npc-teacher-chidi",
    name: "Chidi Nnamani",
    role: "Mathematics Teacher, Metropolitan Secondary",
    companyId: null,
    age: 41,
    personality: "Strict, fair, expects punctuality.",
    bio: "Senior mathematics teacher. Commutes from New Market Gardens.",
    locationId: "metropolitan-secondary",
    neighbourhoodId: "new-market-gardens",
    schoolId: "sch-metropolitan-secondary",
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Exam syllabus, student performance, staff room politics.",
    base: { trust: 35, respect: 48, loyalty: 15, affection: 20, fear: 4, rivalry: 3, influence: 40 },
  },
  {
    id: "npc-student-tolu",
    name: "Sarah Adebayo",
    role: "Student, Metropolitan Secondary",
    companyId: null,
    age: 15,
    personality: "Curious, talkative, late with homework.",
    bio: "Junior secondary student. Lives in Railway Quarters.",
    locationId: "metropolitan-secondary",
    neighbourhoodId: "railway-quarters",
    schoolId: "sch-metropolitan-secondary",
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Classmates, school gossip, which teachers are lenient.",
    base: { trust: 25, respect: 30, loyalty: 10, affection: 25, fear: 3, rivalry: 5, influence: 12 },
  },
  {
    id: "npc-student-zara",
    name: "Zara Mohammed",
    role: "Student, Cedar Heights Academy",
    companyId: null,
    age: 13,
    personality: "Quiet, diligent, reads ahead.",
    bio: "Secondary student. Lives in Cedar Heights.",
    locationId: "cedar-heights-academy",
    neighbourhoodId: "cedar-heights",
    schoolId: "sch-cedar-heights",
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Library books, study groups, teacher expectations.",
    base: { trust: 28, respect: 32, loyalty: 12, affection: 22, fear: 2, rivalry: 2, influence: 10 },
  },
  {
    id: "npc-instructor-bola",
    name: "Catherine Fashola",
    role: "Instructor, City Technical Institute",
    companyId: null,
    age: 38,
    personality: "Practical, hands-on, patient with mistakes.",
    bio: "Teaches electrical installation. Lives near the industrial district.",
    locationId: "city-technical-vocational",
    neighbourhoodId: "railway-quarters",
    schoolId: "sch-city-technical",
    educationLevel: "vocational",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Workshop safety, tool inventory, employer demand.",
    base: { trust: 36, respect: 46, loyalty: 18, affection: 24, fear: 2, rivalry: 2, influence: 38 },
  },
  {
    id: "npc-lecturer-ngozi2",
    name: "Ngozi Eze",
    role: "Lecturer, Meridian City College",
    companyId: null,
    age: 45,
    personality: "Academic, measured, expects independent work.",
    bio: "Lectures in business administration. Lives in Palm Grove Estate.",
    locationId: "meridian-city-college",
    neighbourhoodId: "palm-grove-estate",
    schoolId: "sch-meridian-college",
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Course outlines, departmental politics, student prospects.",
    base: { trust: 32, respect: 47, loyalty: 12, affection: 18, fear: 3, rivalry: 2, influence: 42 },
  },
  {
    id: "npc-dr-adaeze",
    name: "Adaeze Okonkwo",
    role: "Doctor, Meridian General Hospital",
    companyId: null,
    age: 46,
    personality: "Calm, decisive, overworked.",
    bio: "Senior medical officer. Lives in Palm Grove Estate.",
    locationId: "meridian-general-hospital",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: "hf-meridian-general",
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Emergency protocols, ward staffing, referral pathways.",
    base: { trust: 40, respect: 60, loyalty: 20, affection: 25, fear: 4, rivalry: 2, influence: 50 },
  },
  {
    id: "npc-nurse-ibe",
    name: "Ibe Okafor",
    role: "Nurse, Meridian General Hospital",
    companyId: null,
    age: 31,
    personality: "Gentle, efficient, night-shift veteran.",
    bio: "Ward nurse on rotating shifts. Lives in Unity Park.",
    locationId: "meridian-general-hospital",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: "hf-meridian-general",
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Patient care, medication rounds, hospital routines.",
    base: { trust: 38, respect: 45, loyalty: 18, affection: 30, fear: 2, rivalry: 2, influence: 30 },
  },
  {
    id: "npc-pharmacist-tunde",
    name: "Tunde Bakare",
    role: "Pharmacist, Central Pharmacy",
    companyId: null,
    age: 39,
    personality: "Methodical, cautious with prescriptions.",
    bio: "Dispenses medication. Lives in New Market Gardens.",
    locationId: "central-pharmacy",
    neighbourhoodId: "new-market-gardens",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: "hf-central-pharmacy",
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Drug interactions, stock levels, repeat prescriptions.",
    base: { trust: 36, respect: 48, loyalty: 15, affection: 22, fear: 2, rivalry: 2, influence: 35 },
  },
  {
    id: "npc-receptionist-halima",
    name: "Halima Suleiman",
    role: "Receptionist, Unity Primary Healthcare Centre",
    companyId: null,
    age: 28,
    personality: "Polite, organised, keeps the queue moving.",
    bio: "Front desk at the primary care centre. Lives in Unity Park.",
    locationId: "unity-primary-healthcare-centre",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: "hf-unity-primary-care",
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Appointment slots, patient records, referral timing.",
    base: { trust: 34, respect: 40, loyalty: 16, affection: 24, fear: 2, rivalry: 2, influence: 28 },
  },
  {
    id: "npc-ambulance-crew-kola",
    name: "Kola Adeyemi",
    role: "Ambulance Crew, Meridian General Hospital",
    companyId: null,
    age: 33,
    personality: "Quick, calm under pressure.",
    bio: "Emergency responder. Lives in Railway Quarters.",
    locationId: "meridian-general-hospital",
    neighbourhoodId: "railway-quarters",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: "hf-meridian-general",
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Emergency routes, trauma response, hospital admissions.",
    base: { trust: 35, respect: 46, loyalty: 18, affection: 20, fear: 4, rivalry: 2, influence: 32 },
  },
  {
    id: "npc-pastor-emmanuel",
    name: "Emmanuel Adeyemi",
    role: "Pastor, Metropolitan Central Church",
    companyId: null,
    age: 52,
    personality: "Warm, measured, community-minded.",
    bio: "Senior pastor. Lives in Palm Grove Estate.",
    locationId: "metropolitan-central-church",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: "christian",
    religiousInstitutionId: "ri-metropolitan-central-church",
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Sermon preparation, counselling, community outreach.",
    base: { trust: 45, respect: 62, loyalty: 30, affection: 35, fear: 2, rivalry: 1, influence: 55 },
  },
  {
    id: "npc-imam-yusuf",
    name: "Yusuf Abdullahi",
    role: "Imam, Al-Noor Central Mosque",
    companyId: null,
    age: 48,
    personality: "Calm, learned, approachable.",
    bio: "Imam of the central mosque. Lives in Unity Park.",
    locationId: "al-noor-central-mosque",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: "muslim",
    religiousInstitutionId: "ri-al-noor-central",
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Prayer leadership, community guidance, Ramadan programmes.",
    base: { trust: 44, respect: 60, loyalty: 28, affection: 32, fear: 2, rivalry: 1, influence: 52 },
  },
  {
    id: "npc-church-secretary-grace",
    name: "Grace Nwosu",
    role: "Church Secretary, Metropolitan Central Church",
    companyId: null,
    age: 36,
    personality: "Organised, discreet, efficient.",
    bio: "Handles church administration. Lives in New Market Gardens.",
    locationId: "metropolitan-central-church",
    neighbourhoodId: "new-market-gardens",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: "christian",
    religiousInstitutionId: "ri-metropolitan-central-church",
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Church records, event scheduling, member lists.",
    base: { trust: 36, respect: 44, loyalty: 20, affection: 24, fear: 2, rivalry: 2, influence: 30 },
  },
  {
    id: "npc-muezzin-ibrahim",
    name: "Ibrahim Musa",
    role: "Muezzin, Al-Noor Central Mosque",
    companyId: null,
    age: 41,
    personality: "Devout, punctual, community helper.",
    bio: "Calls to prayer and maintains the mosque. Lives in Railway Quarters.",
    locationId: "al-noor-central-mosque",
    neighbourhoodId: "railway-quarters",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: "muslim",
    religiousInstitutionId: "ri-al-noor-central",
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Prayer times, mosque upkeep, community needs.",
    base: { trust: 38, respect: 46, loyalty: 22, affection: 26, fear: 2, rivalry: 2, influence: 32 },
  },
  {
    id: "npc-stadium-manager-kunle",
    name: "Kunle Afolabi",
    role: "Stadium Manager, Metropolitan City Stadium",
    companyId: null,
    age: 44,
    personality: "Organised, calm, event-focused.",
    bio: "Manages stadium operations. Lives in Palm Grove Estate.",
    locationId: "metropolitan-city-stadium",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: "sf-metropolitan-stadium",
    sportInterest: "football",
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Matchday logistics, security, ticketing.",
    base: { trust: 40, respect: 50, loyalty: 20, affection: 24, fear: 4, rivalry: 2, influence: 45 },
  },
  {
    id: "npc-coach-segun",
    name: "Segun Balogun",
    role: "Football Coach, Unity Community Sports Ground",
    companyId: null,
    age: 39,
    personality: "Motivating, disciplined, community-oriented.",
    bio: "Coaches local football teams. Lives in Unity Park.",
    locationId: "unity-community-sports-ground",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: "sf-unity-sports-ground",
    sportInterest: "football",
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Training drills, team selection, match tactics.",
    base: { trust: 38, respect: 48, loyalty: 22, affection: 28, fear: 2, rivalry: 3, influence: 38 },
  },
  {
    id: "npc-fitness-instructor-ngozi",
    name: "Ngozi Okeke",
    role: "Fitness Instructor, Meridian Fitness Club",
    companyId: null,
    age: 32,
    personality: "Energetic, encouraging, health-focused.",
    bio: "Runs gym classes. Lives in New Market Gardens.",
    locationId: "meridian-fitness-club",
    neighbourhoodId: "new-market-gardens",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: "sf-meridian-fitness-club",
    sportInterest: "fitness",
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Workout plans, member progress, equipment care.",
    base: { trust: 36, respect: 44, loyalty: 18, affection: 30, fear: 2, rivalry: 2, influence: 30 },
  },
  {
    id: "npc-groundskeeper-taiwo",
    name: "Stephen Adebayo",
    role: "Groundskeeper, Railway Recreation Ground",
    companyId: null,
    age: 47,
    personality: "Quiet, hardworking, proud of the pitch.",
    bio: "Maintains sports grounds. Lives in Railway Quarters.",
    locationId: "railway-recreation-ground-sports",
    neighbourhoodId: "railway-quarters",
    schoolId: null,
    educationLevel: "primary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: "sf-railway-recreation",
    sportInterest: "football",
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Pitch care, equipment storage, safety checks.",
    base: { trust: 34, respect: 40, loyalty: 16, affection: 20, fear: 2, rivalry: 2, influence: 26 },
  },
  {
    id: "npc-city-admin-amara",
    name: "Amara Ogunleye",
    role: "Administrative Officer, Metropolitan City Hall",
    companyId: null,
    age: 40,
    personality: "Orderly, helpful, patient with queues.",
    bio: "Handles public reception. Lives in Unity Park.",
    locationId: "metropolitan-city-hall",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: "ci-city-hall",
    corporateLocationId: null,
    knows: "Public services, department routing, city announcements.",
    base: { trust: 38, respect: 46, loyalty: 20, affection: 24, fear: 2, rivalry: 2, influence: 35 },
  },
  {
    id: "npc-police-officer-bello",
    name: "Bello Yakubu",
    role: "Patrol Officer, Metropolitan Police Station",
    companyId: null,
    age: 35,
    personality: "Firm, fair, observant.",
    bio: "Patrols the city centre. Lives in Railway Quarters.",
    locationId: "metropolitan-police-station",
    neighbourhoodId: "railway-quarters",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: "ci-police-station",
    corporateLocationId: null,
    knows: "Patrol routes, incident reports, local trouble spots.",
    base: { trust: 36, respect: 48, loyalty: 18, affection: 20, fear: 6, rivalry: 2, influence: 38 },
  },
  {
    id: "npc-firefighter-ifeoma",
    name: "Ifeoma Nwachukwu",
    role: "Firefighter, Metropolitan Fire and Rescue Station",
    companyId: null,
    age: 31,
    personality: "Brave, team-focused, quick-thinking.",
    bio: "Emergency responder. Lives in New Market Gardens.",
    locationId: "metropolitan-fire-rescue-station",
    neighbourhoodId: "new-market-gardens",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: "ci-fire-rescue",
    corporateLocationId: null,
    knows: "Fire response, rescue operations, equipment checks.",
    base: { trust: 37, respect: 50, loyalty: 20, affection: 22, fear: 4, rivalry: 2, influence: 36 },
  },
  {
    id: "npc-works-ade",
    name: "Ade Bakare",
    role: "Road Maintenance Worker, Public Works Department",
    companyId: null,
    age: 42,
    personality: "Practical, steady, outdoor worker.",
    bio: "Maintains roads and drainage. Lives in Riverside Community.",
    locationId: "metropolitan-public-works-department",
    neighbourhoodId: "riverside-community",
    schoolId: null,
    educationLevel: "primary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: "ci-public-works",
    corporateLocationId: null,
    knows: "Road conditions, drainage, repair schedules.",
    base: { trust: 34, respect: 40, loyalty: 16, affection: 18, fear: 2, rivalry: 2, influence: 28 },
  },
  {
    id: "npc-sanitation-chioma",
    name: "Chioma Eze",
    role: "Sanitation Officer, Environmental Services Centre",
    companyId: null,
    age: 33,
    personality: "Diligent, community-conscious.",
    bio: "Coordinates waste collection. Lives in Unity Park.",
    locationId: "metropolitan-environmental-services-centre",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: "ci-environmental-services",
    corporateLocationId: null,
    knows: "Waste routes, sanitation schedules, cleanliness reports.",
    base: { trust: 35, respect: 42, loyalty: 18, affection: 22, fear: 2, rivalry: 2, influence: 30 },
  },
  {
    id: "npc-office-manager-funmi",
    name: "Funmi Adeleke",
    role: "Office Manager, Meridian Business Tower",
    companyId: "co-meridian",
    age: 38,
    personality: "Efficient, composed, detail-oriented.",
    bio: "Manages office operations. Lives in Palm Grove Estate.",
    locationId: "meridian-business-tower",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: "cl-meridian-tower",
    knows: "Office logistics, tenant relations, staff scheduling.",
    base: { trust: 38, respect: 48, loyalty: 22, affection: 24, fear: 2, rivalry: 2, influence: 38 },
  },
  {
    id: "npc-hr-officer-chika",
    name: "Rachel Okafor",
    role: "HR Officer, Corporate Square",
    companyId: "co-orbit",
    age: 34,
    personality: "Approachable, organised, policy-minded.",
    bio: "Handles recruitment and staff records. Lives in Unity Park.",
    locationId: "corporate-square",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: "cl-corporate-square",
    knows: "Hiring, onboarding, employee policies.",
    base: { trust: 36, respect: 44, loyalty: 20, affection: 26, fear: 2, rivalry: 2, influence: 32 },
  },
  {
    id: "npc-financial-analyst-yemi",
    name: "David Bello",
    role: "Financial Analyst, Metropolitan Finance House",
    companyId: "co-meridian",
    age: 29,
    personality: "Analytical, precise, quiet.",
    bio: "Analyses financial data. Lives in New Market Gardens.",
    locationId: "metropolitan-finance-house",
    neighbourhoodId: "new-market-gardens",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: "cl-finance-house",
    knows: "Financial reports, market trends, risk analysis.",
    base: { trust: 34, respect: 46, loyalty: 16, affection: 20, fear: 2, rivalry: 3, influence: 34 },
  },
  {
    id: "npc-software-dev-tola",
    name: "Helen Adebayo",
    role: "Software Developer, Innovation Hub",
    companyId: "co-orbit",
    age: 27,
    personality: "Curious, focused, informal.",
    bio: "Builds software products. Lives in Cedar Heights.",
    locationId: "innovation-hub",
    neighbourhoodId: "cedar-heights",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: "cl-innovation-hub",
    knows: "Codebases, product features, tech stack.",
    base: { trust: 32, respect: 40, loyalty: 14, affection: 22, fear: 2, rivalry: 2, influence: 28 },
  },
  {
    id: "npc-chinelo-galleria",
    name: "Chinelo Umeh",
    role: "Boutique stylist, Meridian Galleria",
    companyId: null,
    age: 26,
    personality: "Warm, stylish, practical, private about her personal life.",
    bio: "Spends her days between the boutiques at Meridian Galleria and knows the food court by heart. Likes fine things, keeps her evenings to herself and notices a generous man quickly.",
    locationId: "meridian-galleria",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Boutiques, salons, the food court, who tips well and quiet spots in the city.",
    base: { trust: 14, respect: 22, loyalty: 2, affection: 18, fear: 0, rivalry: 0, influence: 22 },
  },
  {
    id: "npc-bimpe-galleria",
    name: "Bimpe Adeoti",
    role: "Sales assistant, Galleria Fashion House",
    companyId: null,
    age: 24,
    personality: "Bright, chatty, careful with her time and her secrets.",
    bio: "Folds clothes and attends to customers at the Galleria Fashion House. Stays late near the food court, spends her money on herself and does not ask too many questions when a man is generous.",
    locationId: "meridian-galleria",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Shop prices, fashion trends, the cinema schedule and the quiet corners of the mall.",
    base: { trust: 15, respect: 20, loyalty: 2, affection: 20, fear: 0, rivalry: 0, influence: 20 },
  },
  {
    id: "npc-ify-park",
    name: "Evelyn Nwosu",
    role: "Freelance make-up artist",
    companyId: null,
    age: 28,
    personality: "Easy-going, observant, values nice treatment and good conversation.",
    bio: "Does make-up for clients around town and takes her breaks in Unity Community Park. Enjoys the company of men who can afford a good afternoon and keeps her private life off her phone.",
    locationId: "unity-community-park",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Make-up, weddings, the park crowd and where to get a quiet drink in the evening.",
    base: { trust: 14, respect: 22, loyalty: 2, affection: 18, fear: 0, rivalry: 0, influence: 20 },
  },
  {
    id: "npc-tosin-park",
    name: "Joy Alade",
    role: "Hair stylist",
    companyId: null,
    age: 27,
    personality: "Confident, teasing, sharp about money and people.",
    bio: "Braids hair in a private salon and walks the paths at Cedar Green Park after work. Likes a well-dressed man, treasures her freedom and keeps her arrangements to herself.",
    locationId: "cedar-green-park",
    neighbourhoodId: "cedar-heights",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Hair, fashion, who is worth knowing in the estate and where the private lounges are.",
    base: { trust: 13, respect: 24, loyalty: 2, affection: 18, fear: 0, rivalry: 0, influence: 22 },
  },
  {
    id: "npc-friend-dapo",
    name: "Dapo Balogun",
    role: "Barber and lounge regular",
    companyId: null,
    age: 29,
    personality: "Charming, loose-mouthed, loyal. Treats chasing women like a sport and brags about his own conquests.",
    bio: "An old friend from the neighbourhood. Cuts hair at a chair in Meridian Galleria and spends his evenings in lounges. Always has a story about a woman, a side piece or a man who moved too slow. Openly advises the player on how to chase women and spend on them.",
    locationId: "meridian-galleria",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Women, nightlife, barbershop talk, who is seeing whom and where to meet women in the city.",
    base: { trust: 74, respect: 52, loyalty: 62, affection: 58, fear: 2, rivalry: 4, influence: 34 },
  },
  {
    id: "npc-friend-nnamdi",
    name: "Nnamdi Eze",
    role: "Professional footballer",
    companyId: null,
    age: 26,
    personality: "Easy, funny, always typing on his phone. Misses home but loves the road.",
    bio: "Plays for a club outside the city, so he is barely in town. Lives out of a suitcase and a hotel room, mostly online on his phone. Keeps the group chat alive from the road and answers messages fast.",
    locationId: "airport-hub",
    neighbourhoodId: "cedar-heights",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Football, agents, travel, team gossip and who is online in the group chat.",
    base: { trust: 70, respect: 58, loyalty: 60, affection: 52, fear: 0, rivalry: 4, influence: 40 },
  },
  {
    id: "npc-friend-yetunde",
    name: "Yetunde Salami",
    role: "Relationship counsellor",
    companyId: null,
    age: 30,
    personality: "Calm, sharp, honest in a kind way. Refuses to cheer for bad behaviour.",
    bio: "A close friend from school days who now counsels couples at a small practice in Crown District. Gives practical, grounded advice about marriage, fights and rebuilding trust.",
    locationId: "crown-district",
    neighbourhoodId: "unity-park",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Relationships, marriage, family talks, conflict and how people change.",
    base: { trust: 76, respect: 64, loyalty: 66, affection: 65, fear: 0, rivalry: 2, influence: 30 },
  },
  {
    id: "npc-friend-amara",
    name: "Amara Nwachukwu",
    role: "Event planner and business owner",
    companyId: null,
    age: 28,
    personality: "Bubbly, organised, street-smart. Hypes her friends and sees through lies quickly.",
    bio: "Runs her own small events company out of Palm Grove Plaza. Knows every venue, caterer and bouncer in town. One of the player's closest friends from way back and ready with blunt advice.",
    locationId: "palm-grove-plaza",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: "tertiary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "Events, venues, clients, town gossip and good places to eat or hang out.",
    base: { trust: 74, respect: 60, loyalty: 64, affection: 62, fear: 0, rivalry: 2, influence: 36 },
  },
  {
    id: "npc-sw-amber",
    name: "Amber",
    role: "Lounge regular",
    companyId: null,
    age: 26,
    personality: "Cold, business-like, speaks in short lines. Does not waste time on small talk.",
    bio: "Known only by her code name. Found in the Ivory Lounge at night. Strictly about business and never entertains love talk.",
    locationId: "meridian-galleria",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "The lounge crowd, who pays well and who does not.",
    base: { trust: 5, respect: 10, loyalty: 0, affection: 5, fear: 0, rivalry: 0, influence: 10 },
  },
  {
    id: "npc-sw-crystal",
    name: "Crystal",
    role: "Lounge regular",
    companyId: null,
    age: 24,
    personality: "Sharp, sometimes hostile, never softens for free.",
    bio: "Known only by her code name. Found in the Ivory Lounge at night. Strictly about business and never entertains love talk.",
    locationId: "meridian-galleria",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "The lounge crowd, who pays well and who does not.",
    base: { trust: 5, respect: 10, loyalty: 0, affection: 5, fear: 0, rivalry: 0, influence: 10 },
  },
  {
    id: "npc-sw-sapphire",
    name: "Sapphire",
    role: "Lounge regular",
    companyId: null,
    age: 27,
    personality: "Quiet, watchful, hostile when pushed. Business only.",
    bio: "Known only by her code name. Found in the Ivory Lounge at night. Strictly about business and never entertains love talk.",
    locationId: "meridian-galleria",
    neighbourhoodId: "palm-grove-estate",
    schoolId: null,
    educationLevel: "secondary",
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: "The lounge crowd, who pays well and who does not.",
    base: { trust: 5, respect: 10, loyalty: 0, affection: 5, fear: 0, rivalry: 0, influence: 10 },
  },
];

export interface VacancySeed {
  id: string;
  companyId: string;
  title: string;
  department: string;
  salaryMin: number;
  salaryMax: number;
  requirements: string;
  locationId: string;
  level: number;
}

export const VACANCIES: VacancySeed[] = [
  {
    id: "vac-1",
    companyId: "co-meridian",
    title: "Junior Officer, Corporate Banking",
    department: "Corporate Banking",
    salaryMin: 280000,
    salaryMax: 360000,
    requirements: "1-3 years experience, strong communication, credit analysis basics.",
    locationId: "vault-quarter",
    level: 2,
  },
  {
    id: "vac-2",
    companyId: "co-orbit",
    title: "Product Analyst",
    department: "Technology",
    salaryMin: 420000,
    salaryMax: 560000,
    requirements: "Analytical, SQL, can turn user data into decisions.",
    locationId: "crown-district",
    level: 3,
  },
  {
    id: "vac-3",
    companyId: "co-vantage",
    title: "Operations Supervisor",
    department: "Operations",
    salaryMin: 340000,
    salaryMax: 430000,
    requirements: "Warehouse and dispatch experience, disciplined, leads small teams.",
    locationId: "foundry-belt",
    level: 3,
  },
  {
    id: "vac-4",
    companyId: "co-adunni",
    title: "Retail Category Manager",
    department: "Commercial",
    salaryMin: 300000,
    salaryMax: 400000,
    requirements: "Buying or category experience, negotiation heavy.",
    locationId: "market-row",
    level: 3,
  },
  {
    id: "vac-5",
    companyId: "co-halcyon",
    title: "Graduate Trainee, Finance",
    department: "Finance",
    salaryMin: 210000,
    salaryMax: 260000,
    requirements: "Recent graduate, numerate, willing to rotate across teams.",
    locationId: "crown-district",
    level: 1,
  },
];

export function pathById(id: string): PathDef | undefined {
  return START_PATHS.find((p) => p.id === id);
}

// Things the player can buy and own. Houses stop rent, cars cut fares, and
// businesses pay a monthly income after upkeep.
export interface PropertyDef {
  id: string;
  kind: "house" | "car" | "restaurant" | "school" | "shop" | "transport";
  name: string;
  blurb: string;
  price: number;
  monthlyIncome: number;
  monthlyUpkeep: number;
  location: string;
}

export const PROPERTY_CATALOGUE: PropertyDef[] = [
  {
    id: "prop-garden-flat",
    kind: "house",
    name: "Garden flat, New Market Gardens",
    blurb: "Two bedrooms, a small yard and a short walk to the market. Owning it ends your monthly rent.",
    price: 2_500_000,
    monthlyIncome: 0,
    monthlyUpkeep: 25_000,
    location: "new-market-gardens",
  },
  {
    id: "prop-cedar-terrace",
    kind: "house",
    name: "Terrace house, Cedar Heights",
    blurb: "Gated estate, three bedrooms and a study. A clear step up in address and standing.",
    price: 7_200_000,
    monthlyIncome: 0,
    monthlyUpkeep: 60_000,
    location: "cedar-heights",
  },
  {
    id: "prop-lagoon-duplex",
    kind: "house",
    name: "Lagoon-view duplex, Waterfront",
    blurb: "Four bedrooms and a private view of the lagoon. The address opens doors on its own.",
    price: 22_000_000,
    monthlyIncome: 0,
    monthlyUpkeep: 150_000,
    location: "waterfront",
  },
  {
    id: "prop-city-hatchback",
    kind: "car",
    name: "City hatchback",
    blurb: "Reliable and cheap to run. Cuts every transport fare in half.",
    price: 1_800_000,
    monthlyIncome: 0,
    monthlyUpkeep: 15_000,
    location: "new-market-gardens",
  },
  {
    id: "prop-executive-sedan",
    kind: "car",
    name: "Executive sedan",
    blurb: "A quiet saloon for client meetings. Cuts every transport fare in half.",
    price: 7_500_000,
    monthlyIncome: 0,
    monthlyUpkeep: 35_000,
    location: "cedar-heights",
  },
  {
    id: "prop-chauffeur-suv",
    kind: "car",
    name: "Chauffeur-driven SUV",
    blurb: "Space, privacy and a driver. Cuts every transport fare in half.",
    price: 16_000_000,
    monthlyIncome: 0,
    monthlyUpkeep: 80_000,
    location: "crown-district",
  },
  {
    id: "prop-market-buka",
    kind: "restaurant",
    name: "Mama Nkechi's buka, Market Row",
    blurb: "A busy lunch counter with a steady queue. Pays a small monthly profit.",
    price: 3_500_000,
    monthlyIncome: 210_000,
    monthlyUpkeep: 90_000,
    location: "market-row",
  },
  {
    id: "prop-lagoon-grill",
    kind: "restaurant",
    name: "Lagoon grill, Waterfront",
    blurb: "Evening dining with a view. Higher takings, higher running cost.",
    price: 12_000_000,
    monthlyIncome: 620_000,
    monthlyUpkeep: 300_000,
    location: "waterfront",
  },
  {
    id: "prop-little-steps",
    kind: "school",
    name: "Little Steps nursery, Palm Grove",
    blurb: "A small private nursery with a waiting list. Fees arrive every term.",
    price: 9_000_000,
    monthlyIncome: 460_000,
    monthlyUpkeep: 220_000,
    location: "palm-grove-estate",
  },
  {
    id: "prop-cedar-academy",
    kind: "school",
    name: "Cedar Academy, Cedar Heights",
    blurb: "A private primary and secondary school. Strong fees, strong upkeep.",
    price: 25_000_000,
    monthlyIncome: 1_250_000,
    monthlyUpkeep: 620_000,
    location: "cedar-heights",
  },
  {
    id: "prop-market-shop",
    kind: "shop",
    name: "Retail shop, Market Row",
    blurb: "A street-front shop selling daily goods. Simple stock, steady trade.",
    price: 2_200_000,
    monthlyIncome: 140_000,
    monthlyUpkeep: 55_000,
    location: "market-row",
  },
  {
    id: "prop-logistics-van",
    kind: "transport",
    name: "Logistics van and contract",
    blurb: "One van on a haulage contract. Pays monthly and needs repairs.",
    price: 4_500_000,
    monthlyIncome: 260_000,
    monthlyUpkeep: 110_000,
    location: "foundry-belt",
  },
];

// ---------------------------------------------------------------------------
// Background people
// ---------------------------------------------------------------------------
// Fifty residents the player has no tie to. They keep their own routine, never
// answer the phone and cut an in-person talk short. They fill the city without
// touching the story.
interface ExtraSpec {
  id: string;
  name: string;
  role: string;
  locationId: string;
  neighbourhoodId: string;
  kind: NpcRoutineKind;
  age: number;
  personality: string;
  bio: string;
}

const EXTRA_SPECS: ExtraSpec[] = [
  { id: "npc-x-adebayo", name: "Adebayo Ojo", role: "Bus driver, Lekota Transit", locationId: "market-row", neighbourhoodId: "railway-quarters", kind: "shift", age: 46, personality: "Tired, blunt, keeps to his route.", bio: "Drives the Market Row to CBD route. Talks to nobody before his second break." },
  { id: "npc-x-folake", name: "Folake Adeyemi", role: "Trader, Market Row", locationId: "market-row", neighbourhoodId: "railway-quarters", kind: "retail", age: 39, personality: "Loud, quick, counts money fast.", bio: "Sells fabric by the yard. Has no time for people who do not buy." },
  { id: "npc-x-musa", name: "Musa Danjuma", role: "Mechanic, Foundry Belt", locationId: "foundry-belt", neighbourhoodId: "riverside-community", kind: "shift", age: 34, personality: "Short temper, greasy hands.", bio: "Fixes engines in a roadside shed. Answers questions with one word." },
  { id: "npc-x-chinwe", name: "Chinwe Eze", role: "Cleaner, Crown District", locationId: "crown-district", neighbourhoodId: "unity-park", kind: "shift", age: 41, personality: "Quiet, private, polite at a distance.", bio: "Cleans three office floors before sunrise. Keeps her head down." },
  { id: "npc-x-ibrahim", name: "Ibrahim Sule", role: "Security guard, Crown District", locationId: "crown-district", neighbourhoodId: "new-market-gardens", kind: "shift", age: 38, personality: "Watchful, formal, does not chat.", bio: "Checks badges at a tower lobby. Follows the rule book exactly." },
  { id: "npc-x-rosemary", name: "Rosemary Iyabo", role: "Tailor, Market Row", locationId: "market-row", neighbourhoodId: "railway-quarters", kind: "retail", age: 45, personality: "Focused, brisk, hates small talk.", bio: "Sews uniforms and repairs zips. Says what she thinks and gets back to work." },
  { id: "npc-x-henry", name: "Henry Okonkwo", role: "Bank teller, Vault Quarter", locationId: "vault-quarter", neighbourhoodId: "unity-park", kind: "office", age: 27, personality: "Nervous, careful, overworked.", bio: "Serves the queue at a branch counter. Wants the day to end." },
  { id: "npc-x-aisha", name: "Aisha Bello", role: "Pharmacy assistant", locationId: "civic-square", neighbourhoodId: "unity-park", kind: "shift", age: 24, personality: "Bright but rushed off her feet.", bio: "Stacks shelves and counts pills. Only half-listens when it is busy." },
  { id: "npc-x-obinna", name: "Obinna Nnamdi", role: "Welder, Foundry Belt", locationId: "foundry-belt", neighbourhoodId: "riverside-community", kind: "shift", age: 36, personality: "Rough, proud of his trade.", bio: "Works gates and frames. Will not stop his torch for a chat." },
  { id: "npc-x-yewande", name: "Yewande Salami", role: "Primary school teacher", locationId: "unity-community-primary", neighbourhoodId: "unity-park", kind: "teacher", age: 31, personality: "Pleasant, tired, always marking.", bio: "Teaches a class of forty. Talks to visitors only between lessons." },
  { id: "npc-x-paul", name: "Paul Anyanwu", role: "Dispatch clerk, Foundry Belt", locationId: "foundry-belt", neighbourhoodId: "riverside-community", kind: "office", age: 29, personality: "Sarcastic, bored of paperwork.", bio: "Signs off delivery notes all day. Answers with a joke he has used before." },
  { id: "npc-x-blessing", name: "Blessing Uche", role: "Food vendor", locationId: "market-row", neighbourhoodId: "railway-quarters", kind: "retail", age: 42, personality: "Warm to customers, sharp with loiterers.", bio: "Sells rice and stew from a stall. Moves people along when the queue builds." },
  { id: "npc-x-isah", name: "Isah Aliyu", role: "Keke driver", locationId: "railway-quarters", neighbourhoodId: "railway-quarters", kind: "shift", age: 33, personality: "Fast talker, always moving.", bio: "Runs a three-wheeler through the quarters. Stops only to collect a fare." },
  { id: "npc-x-ngozi2", name: "Ngozi Agu", role: "Hair stylist", locationId: "market-row", neighbourhoodId: "unity-park", kind: "retail", age: 26, personality: "Cheerful, distracted, loves gossip.", bio: "Braids hair in a small salon. Drops a conversation the moment a client sits." },
  { id: "npc-x-daniel", name: "Daniel Osei", role: "Warehouse loader", locationId: "foundry-belt", neighbourhoodId: "new-market-gardens", kind: "shift", age: 30, personality: "Strong, quiet, eats fast.", bio: "Loads trucks on the night shift. Says little and leaves on the dot." },
  { id: "npc-x-fatima", name: "Fatima Zakari", role: "Records clerk, Civic Square", locationId: "civic-square", neighbourhoodId: "unity-park", kind: "office", age: 44, personality: "Strict, officious, unbending.", bio: "Files land records at the registry. Will not bend a rule for anybody." },
  { id: "npc-x-emmanuel2", name: "Emmanuel Effiong", role: "Security guard, Vault Quarter", locationId: "vault-quarter", neighbourhoodId: "riverside-community", kind: "shift", age: 51, personality: "Grumpy, bored, territorial.", bio: "Guards a bank gate. Tells people to move along before they finish a sentence." },
  { id: "npc-x-hauwa", name: "Hauwa Sanni", role: "Market porter", locationId: "market-row", neighbourhoodId: "railway-quarters", kind: "retail", age: 22, personality: "Quick, guarded, busy.", bio: "Carries loads between stalls. Does not stop for questions." },
  { id: "npc-x-samuel", name: "Samuel Iroko", role: "Electrician", locationId: "foundry-belt", neighbourhoodId: "riverside-community", kind: "flexible", age: 40, personality: "Practical, abrupt.", bio: "Wires shops and homes on call. Gives short answers and a price." },
  { id: "npc-x-kemi2", name: "Kemi Alabi", role: "Supermarket cashier", locationId: "market-row", neighbourhoodId: "new-market-gardens", kind: "retail", age: 23, personality: "Polite, tired of standing.", bio: "Runs a till through the afternoon shift. Scans and talks at the same time." },
  { id: "npc-x-akpan", name: "Akpan Udoh", role: "Site labourer", locationId: "foundry-belt", neighbourhoodId: "riverside-community", kind: "shift", age: 35, personality: "Rough humour, short patience.", bio: "Mixes concrete on a building site. Laughs at his own jokes and goes back to work." },
  { id: "npc-x-titilayo", name: "Titilayo Ade", role: "Receptionist, Crown District", locationId: "crown-district", neighbourhoodId: "palm-grove-estate", kind: "office", age: 25, personality: "Bright, overworked, efficient.", bio: "Runs a front desk for six managers. Has one minute per visitor." },
  { id: "npc-x-godwin", name: "Godwin Atse", role: "Taxi driver", locationId: "crown-district", neighbourhoodId: "unity-park", kind: "shift", age: 43, personality: "Chatty until the meter starts.", bio: "Works the CBD rank. Drives off when a better fare calls." },
  { id: "npc-x-zainab2", name: "Zainab Lawal", role: "Seamstress", locationId: "market-row", neighbourhoodId: "unity-park", kind: "retail", age: 37, personality: "Calm, firm, closes conversations.", bio: "Alters clothes for office workers. Ends a chat when the machine starts." },
  { id: "npc-x-chinedu", name: "Chinedu Okoro", role: "Truck driver", locationId: "foundry-belt", neighbourhoodId: "riverside-community", kind: "shift", age: 47, personality: "Road-weary, direct.", bio: "Hauls goods out of the industrial estate. Wants to eat and sleep." },
  { id: "npc-x-bola2", name: "Rebecca Ogunleye", role: "Nurse, night shift", locationId: "civic-square", neighbourhoodId: "new-market-gardens", kind: "shift", age: 29, personality: "Kind but exhausted.", bio: "Works the ward at night. Asks visitors to come back in the morning." },
  { id: "npc-x-yusuf", name: "Yusuf Garba", role: "Trader, grains", locationId: "market-row", neighbourhoodId: "railway-quarters", kind: "retail", age: 50, personality: "Shrewd, loud, always bargaining.", bio: "Sells rice and beans in bulk. Talks only about price." },
  { id: "npc-x-adanna", name: "Adanna Nwankwo", role: "Office cleaner, Civic Square", locationId: "civic-square", neighbourhoodId: "unity-park", kind: "shift", age: 33, personality: "Friendly but keeps moving.", bio: "Cleans the registry corridors. Says hello and carries on." },
  { id: "npc-x-suleiman", name: "Suleiman Bako", role: "Mechanic, motorbikes", locationId: "railway-quarters", neighbourhoodId: "railway-quarters", kind: "flexible", age: 28, personality: "Fast, cocky, impatient.", bio: "Repairs okadas by the roadside. Ignores anyone not paying." },
  { id: "npc-x-grace2", name: "Grace Ita", role: "Shop assistant", locationId: "market-row", neighbourhoodId: "new-market-gardens", kind: "retail", age: 21, personality: "Shy, quick, eager to please.", bio: "Folds clothes in a small boutique. Ducks away when a manager walks past." },
  { id: "npc-x-mmena", name: "Mmena Bassey", role: "Event steward, Summit Centre", locationId: "summit-centre", neighbourhoodId: "unity-park", kind: "shift", age: 26, personality: "Brisk, professional, distant.", bio: "Checks badges at conferences. Points people to the hall and moves on." },
  { id: "npc-x-tobias", name: "Tobias Ekong", role: "Photographer", locationId: "central-civic-gardens", neighbourhoodId: "new-market-gardens", kind: "flexible", age: 31, personality: "Observant, dry, bored of crowds.", bio: "Shoots events and portraits. Waves people out of the frame." },
  { id: "npc-x-hadiza", name: "Hadiza Umar", role: "Canteen cook", locationId: "crown-district", neighbourhoodId: "railway-quarters", kind: "shift", age: 45, personality: "No-nonsense, feeds people fast.", bio: "Cooks lunch for three office floors. Shuts the counter at two." },
  { id: "npc-x-femi", name: "Femi Akintola", role: "Bike courier", locationId: "crown-district", neighbourhoodId: "unity-park", kind: "shift", age: 24, personality: "Restless, brief, always late for the next stop.", bio: "Carries documents across the CBD. Speaks in two-word sentences." },
  { id: "npc-x-ekene", name: "Eric Obi", role: "Auto parts seller", locationId: "foundry-belt", neighbourhoodId: "riverside-community", kind: "retail", age: 39, personality: "Loud, suspicious of strangers.", bio: "Sells brake pads and filters. Stops talking when a customer arrives." },
  { id: "npc-x-ramatu", name: "Ramatu Sadiq", role: "School secretary", locationId: "unity-community-primary", neighbourhoodId: "unity-park", kind: "teacher", age: 36, personality: "Orderly, firm, protective of the office.", bio: "Keeps the school register and the gate list. Sends visitors away politely." },
  { id: "npc-x-joseph", name: "Joseph Ige", role: "Groundskeeper, Cedar Green Park", locationId: "cedar-green-park", neighbourhoodId: "cedar-heights", kind: "flexible", age: 52, personality: "Slow, steady, likes quiet.", bio: "Cuts the park grass and fixes benches. Answers in a word and walks on." },
  { id: "npc-x-amina", name: "Amina Yakubu", role: "Fabric seller", locationId: "market-row", neighbourhoodId: "unity-park", kind: "retail", age: 34, personality: "Warm to buyers, cold to browsers.", bio: "Sells lace and aso-oke by the set. Has no patience for window shoppers." },
  { id: "npc-x-kelechi", name: "Kenneth Ndukwe", role: "Bus conductor", locationId: "market-row", neighbourhoodId: "railway-quarters", kind: "shift", age: 20, personality: "Loud, hurried, cheeky.", bio: "Calls stops and collects fares. Shouts over anyone who interrupts." },
  { id: "npc-x-olumide", name: "Olumide Fashola", role: "Junior clerk, Vault Quarter", locationId: "vault-quarter", neighbourhoodId: "new-market-gardens", kind: "office", age: 26, personality: "Anxious, polite, avoids trouble.", bio: "Moves files between floors. Says he is busy even when he is not." },
  { id: "npc-x-chiamaka", name: "Chiamaka Duru", role: "Nursery teacher", locationId: "unity-community-primary", neighbourhoodId: "unity-park", kind: "teacher", age: 30, personality: "Patient with children, short with adults.", bio: "Runs a class of five-year-olds. Has no time for visitors at drop-off." },
  { id: "npc-x-abdul", name: "Abdul Rahman", role: "Security guard, Summit Centre", locationId: "summit-centre", neighbourhoodId: "railway-quarters", kind: "shift", age: 37, personality: "Formal, unsmiling.", bio: "Checks cars at the conference gate. Wants the badge, not the story." },
  { id: "npc-x-patience", name: "Patience Etim", role: "Cleaner, Summit Centre", locationId: "summit-centre", neighbourhoodId: "riverside-community", kind: "shift", age: 40, personality: "Quiet, watchful, kind under the surface.", bio: "Cleans the halls between events. Nods at people and keeps working." },
  { id: "npc-x-bashir", name: "Bashir Mohammed", role: "Water seller", locationId: "market-row", neighbourhoodId: "railway-quarters", kind: "retail", age: 19, personality: "Fast, friendly, always selling.", bio: "Pushes a cart of sachet water. Talks while he walks." },
  { id: "npc-x-onyeka", name: "Charles Umeh", role: "Print shop worker", locationId: "civic-square", neighbourhoodId: "new-market-gardens", kind: "office", age: 32, personality: "Technical, impatient with questions.", bio: "Prints forms and flyers near the registry. Fixes the machine, ignores the crowd." },
  { id: "npc-x-kehinde", name: "Matthew Balogun", role: "Parking attendant", locationId: "crown-district", neighbourhoodId: "unity-park", kind: "shift", age: 44, personality: "Cheeky, quick to argue.", bio: "Collects parking fees in the CBD. Argues about change and moves on." },
  { id: "npc-x-safiya", name: "Safiya Ibrahim", role: "Tailoring apprentice", locationId: "market-row", neighbourhoodId: "railway-quarters", kind: "retail", age: 18, personality: "Shy, eager, low voice.", bio: "Learns tailoring beside a busy stall. Answers quietly and returns to the machine." },
  { id: "npc-x-michael", name: "Michael Otu", role: "Laundry worker", locationId: "unity-community-park", neighbourhoodId: "unity-park", kind: "flexible", age: 38, personality: "Tired, polite, in a hurry.", bio: "Washes and irons for offices. Carries a heavy bag and does not stop." },
  { id: "npc-x-lami", name: "Lami Bitrus", role: "Gatekeeper, Cedar Heights", locationId: "cedar-green-park", neighbourhoodId: "cedar-heights", kind: "shift", age: 42, personality: "Formal, suspicious, firm.", bio: "Watches the estate gate. Asks for a name and a reason, then steps back." },
  { id: "npc-x-izu", name: "Izu Ogbonna", role: "Wheelbarrow pusher", locationId: "market-row", neighbourhoodId: "riverside-community", kind: "flexible", age: 27, personality: "Cheerful, loud, always working.", bio: "Moves goods for traders. Too busy to hold a conversation." },
];

export const EXTRA_NPCS: NpcSeed[] = EXTRA_SPECS.map((s) => ({
  id: s.id,
  name: s.name,
  role: s.role,
  companyId: null,
  age: s.age,
  personality: s.personality,
  bio: s.bio,
  locationId: s.locationId,
  neighbourhoodId: s.neighbourhoodId,
  schoolId: null,
  educationLevel: null,
  healthFacilityId: null,
  healthStatus: "healthy",
  religion: null,
  religiousInstitutionId: null,
  sportFacilityId: null,
  sportInterest: null,
  civicInstitutionId: null,
  corporateLocationId: null,
  knows: "Their own trade and the street around them. Nothing about the player.",
  base: { trust: 6, respect: 18, loyalty: 0, affection: 4, fear: 0, rivalry: 0, influence: 10 },
  extra: true,
}));

for (const s of EXTRA_SPECS) {
  NPC_ROUTINES[s.id] = { kind: s.kind };
}

// One keeper at each venue that used to stand empty. The fake crowd around
// them is generated at runtime in crowd.ts and cannot be talked to.
const VENUE_KEEPERS: {
  id: string;
  name: string;
  role: string;
  locationId: string;
  neighbourhoodId: string;
  kind: NpcRoutineKind;
  bio: string;
  religion?: string;
}[] = [
  { id: "npc-venue-gracefield-pastor", name: "Samuel Adeyemi", role: "Pastor, Gracefield Community Church", locationId: "gracefield-community-church", neighbourhoodId: "new-market-gardens", kind: "religious", bio: "Leads the Gracefield congregation and keeps the church doors open.", religion: "christian" },
  { id: "npc-venue-unity-pastor", name: "Daniel Okafor", role: "Pastor, Unity Christian Assembly", locationId: "unity-christian-assembly", neighbourhoodId: "unity-park", kind: "religious", bio: "Pastor of Unity Christian Assembly. Knows almost every family in the street.", religion: "christian" },
  { id: "npc-venue-cedar-chaplain", name: "Grace Adebayo", role: "Chaplain, Cedar Heights Chapel", locationId: "cedar-heights-chapel", neighbourhoodId: "cedar-heights", kind: "religious", bio: "Runs the small chapel in Cedar Heights.", religion: "christian" },
  { id: "npc-venue-railway-pastor", name: "Peter Nwosu", role: "Pastor, Railway Community Church", locationId: "railway-community-church", neighbourhoodId: "railway-quarters", kind: "religious", bio: "Serves the Railway Quarters congregation.", religion: "christian" },
  { id: "npc-venue-unity-imam", name: "Suleiman Bello", role: "Imam, Unity Neighbourhood Mosque", locationId: "unity-neighbourhood-mosque", neighbourhoodId: "unity-park", kind: "religious", bio: "Leads prayers at the Unity neighbourhood mosque.", religion: "muslim" },
  { id: "npc-venue-railway-imam", name: "Abdulrahman Sanni", role: "Imam, Railway Community Mosque", locationId: "railway-community-mosque", neighbourhoodId: "railway-quarters", kind: "religious", bio: "Imam of the Railway Community Mosque.", religion: "muslim" },
  { id: "npc-venue-riverside-imam", name: "Musa Abdullahi", role: "Imam, Riverside Community Mosque", locationId: "riverside-community-mosque", neighbourhoodId: "riverside-community", kind: "religious", bio: "Imam at the Riverside Community Mosque.", religion: "muslim" },
  { id: "npc-venue-meridian-hotel-mgr", name: "Ifeoma Balogun", role: "Manager, Meridian Grand Hotel", locationId: "meridian-grand-hotel", neighbourhoodId: "cedar-heights", kind: "office", bio: "Runs the front desk and rooms at Meridian Grand Hotel." },
  { id: "npc-venue-lagoon-hotel-mgr", name: "Chinedu Ojo", role: "Manager, Lagoon View Hotel", locationId: "lagoon-view-hotel", neighbourhoodId: "unity-park", kind: "office", bio: "Manages Lagoon View Hotel and its waterfront rooms." },
  { id: "npc-venue-cedar-hotel-mgr", name: "Halima Umar", role: "Manager, Cedar Court Hotel", locationId: "cedar-court-hotel", neighbourhoodId: "cedar-heights", kind: "office", bio: "Manages Cedar Court Hotel." },
  { id: "npc-venue-unity-suites-mgr", name: "Tunde Fashola", role: "Manager, Unity Park Suites", locationId: "unity-park-suites", neighbourhoodId: "unity-park", kind: "office", bio: "Runs Unity Park Suites." },
  { id: "npc-venue-palm-clinic-nurse", name: "Adanna Eze", role: "Clinic Officer, Palm Grove Private Clinic", locationId: "palm-grove-private-clinic", neighbourhoodId: "palm-grove-estate", kind: "medical", bio: "Receives patients at Palm Grove Private Clinic." },
  { id: "npc-venue-maternity-midwife", name: "Ngozi Uche", role: "Midwife, Railway Maternity Clinic", locationId: "railway-maternity-clinic", neighbourhoodId: "railway-quarters", kind: "medical", bio: "Midwife at the Railway Maternity Clinic." },
  { id: "npc-venue-occupational-nurse", name: "Emmanuel Effiong", role: "Occupational Nurse, Industrial Occupational Health Centre", locationId: "industrial-occupational-health", neighbourhoodId: "riverside-community", kind: "medical", bio: "Checks factory workers at the occupational health centre." },
  { id: "npc-venue-unity-pharmacist", name: "Amina Sule", role: "Pharmacist, Unity Pharmacy", locationId: "unity-pharmacy", neighbourhoodId: "unity-park", kind: "medical", bio: "Dispenses medicine at Unity Pharmacy." },
  { id: "npc-venue-botanical-guide", name: "Bello Yakubu", role: "Guide, Metropolitan Botanical Garden", locationId: "metropolitan-botanical-garden", neighbourhoodId: "palm-grove-estate", kind: "retail", bio: "Welcomes visitors and gives garden tours." },
  { id: "npc-venue-promenade-vendor", name: "Funmi Adeleke", role: "Kiosk vendor, Lagoonfront Promenade", locationId: "lagoonfront-promenade", neighbourhoodId: "cedar-heights", kind: "retail", bio: "Sells drinks and snacks on the promenade." },
  { id: "npc-venue-arcade-manager", name: "Patrick Ndukwe", role: "Arcade manager, Central Arcade", locationId: "central-arcade", neighbourhoodId: "unity-park", kind: "office", bio: "Runs the shops and stalls inside Central Arcade." },
  { id: "npc-venue-old-market-chair", name: "Obinna Eze", role: "Market chair, Old Town Market", locationId: "old-town-market", neighbourhoodId: "new-market-gardens", kind: "retail", bio: "Chairs the Old Town Market traders." },
  { id: "npc-venue-railway-market-chair", name: "Nkechi Duru", role: "Market chair, Railway Market Square", locationId: "railway-market-square", neighbourhoodId: "railway-quarters", kind: "retail", bio: "Speaks for the traders at Railway Market Square." },
  { id: "npc-venue-riverside-market-chair", name: "Yusuf Lawal", role: "Market chair, Riverside Market Square", locationId: "riverside-market-square", neighbourhoodId: "riverside-community", kind: "retail", bio: "Chairs the Riverside Market Square traders." },
  { id: "npc-venue-unity-arcade-mgr", name: "Abigail Ajayi", role: "Mall manager, Unity Shopping Arcade", locationId: "unity-shopping-arcade", neighbourhoodId: "unity-park", kind: "office", bio: "Manages Unity Shopping Arcade." },
  { id: "npc-venue-orphanage-matron", name: "Esther Chukwu", role: "Matron, Hope Harbour Children's Home", locationId: "hope-harbour-orphanage", neighbourhoodId: "railway-quarters", kind: "office", bio: "Cares for the children at Hope Harbour." },
  { id: "npc-venue-registry-clerk", name: "Segun Olawale", role: "Registry officer, Metropolitan Civil Registry", locationId: "metropolitan-civil-registry", neighbourhoodId: "palm-heights", kind: "office", bio: "Records births, marriages and land papers at the registry." },
  { id: "npc-venue-licensing-clerk", name: "Mary Zubairu", role: "Licensing officer, Metropolitan Licensing & Business Office", locationId: "metropolitan-licensing-business-office", neighbourhoodId: "palm-heights", kind: "office", bio: "Handles business licences at the licensing office." },
  { id: "npc-venue-police-outpost-sgt", name: "Musa Aliyu", role: "Sergeant, Railway Police Outpost", locationId: "railway-police-outpost", neighbourhoodId: "railway-quarters", kind: "shift", bio: "Keeps the Railway police outpost open." },
  { id: "npc-venue-sports-club-mgr", name: "Femi Adegoke", role: "Manager, Cedar Heights Sports Club", locationId: "cedar-heights-sports-club", neighbourhoodId: "cedar-heights", kind: "office", bio: "Runs membership and bookings at Cedar Heights Sports Club." },
  { id: "npc-venue-indoor-sports-mgr", name: "Chiamaka Obi", role: "Manager, Metropolitan Indoor Sports Centre", locationId: "metropolitan-indoor-sports-centre", neighbourhoodId: "palm-heights", kind: "office", bio: "Manages the indoor courts and halls." },
  { id: "npc-venue-fitness-mgr", name: "Dapo Ige", role: "Manager, Riverside Fitness & Recreation Park", locationId: "riverside-fitness-recreation-park", neighbourhoodId: "riverside-community", kind: "office", bio: "Runs the recreation park and fitness courts." },
  { id: "npc-venue-school-head", name: "Yetunde Balogun", role: "Head teacher, Railway Community Secondary", locationId: "railway-community-secondary", neighbourhoodId: "railway-quarters", kind: "teacher", bio: "Heads Railway Community Secondary School." },
  { id: "npc-venue-nursery-head", name: "Ruth Danjuma", role: "Head teacher, Little Steps Nursery & Primary", locationId: "little-steps-nursery-primary", neighbourhoodId: "palm-heights", kind: "teacher", bio: "Runs Little Steps Nursery and Primary School." },
  { id: "npc-venue-trade-centre-mgr", name: "Victor Iroko", role: "Centre manager, Riverside Trade Centre", locationId: "riverside-trade-centre", neighbourhoodId: "riverside-community", kind: "office", bio: "Manages the stalls and halls at Riverside Trade Centre." },
  { id: "npc-venue-professional-mgr", name: "Blessing Nwosu", role: "Centre manager, City Professional Centre", locationId: "city-professional-centre", neighbourhoodId: "palm-grove-estate", kind: "office", bio: "Manages offices at the City Professional Centre." },
  { id: "npc-venue-industrial-estate-mgr", name: "Paul Akintola", role: "Estate manager, Industrial Business Estate", locationId: "industrial-business-estate", neighbourhoodId: "railway-quarters", kind: "office", bio: "Runs the Industrial Business Estate." },
  { id: "npc-venue-emergency-officer", name: "Joseph Umeh", role: "Coordinator, Metropolitan Emergency Coordination Centre", locationId: "metropolitan-emergency-coordination-centre", neighbourhoodId: "palm-heights", kind: "office", bio: "Coordinates emergency responses for the city." },
];

for (const k of VENUE_KEEPERS) {
  NPCS.push({
    id: k.id,
    name: k.name,
    role: k.role,
    companyId: null,
    age: 38 + (k.name.length % 12),
    personality: "Steady, helpful with their own work, and short with idle talk.",
    bio: k.bio,
    locationId: k.locationId,
    neighbourhoodId: k.neighbourhoodId,
    schoolId: null,
    educationLevel: null,
    healthFacilityId: null,
    healthStatus: "healthy",
    religion: k.religion ?? null,
    religiousInstitutionId: null,
    sportFacilityId: null,
    sportInterest: null,
    civicInstitutionId: null,
    corporateLocationId: null,
    knows: k.bio,
    base: { trust: 38, respect: 42, loyalty: 20, affection: 22, fear: 2, rivalry: 2, influence: 30 },
  });
  NPC_ROUTINES[k.id] = { kind: k.kind, work: k.locationId };
}

// Meals. Restaurants and hotels sell a fixed menu. Home cooking needs the
// ingredients, and the shop stock decides what the shopping list can offer.
export interface MealDef {
  id: string;
  name: string;
  price: number;
  /** Food bar points restored by the meal, 0-100 scale. */
  nutrition: number;
  /** Water bar points restored by the meal. */
  hydration: number;
  ingredients: { category: string; quantity: number }[];
}

export const RESTAURANT_MEALS: MealDef[] = [
  { id: "jollof-chicken", name: "Jollof rice and chicken", price: 6500, nutrition: 34, hydration: 10, ingredients: [] },
  { id: "beans-plantain", name: "Beans and plantain", price: 3500, nutrition: 30, hydration: 8, ingredients: [] },
  { id: "fried-rice-fish", name: "Fried rice and fish", price: 7200, nutrition: 36, hydration: 10, ingredients: [] },
  { id: "pepper-soup", name: "Pepper soup and bread", price: 4500, nutrition: 26, hydration: 20, ingredients: [] },
  { id: "chicken-chips", name: "Grilled chicken and chips", price: 8500, nutrition: 30, hydration: 6, ingredients: [] },
];

export const HOTEL_MEALS: MealDef[] = [
  { id: "hotel-breakfast", name: "Continental breakfast", price: 5000, nutrition: 30, hydration: 20, ingredients: [] },
  { id: "club-sandwich", name: "Club sandwich", price: 6500, nutrition: 28, hydration: 8, ingredients: [] },
  { id: "steak-dinner", name: "Steak dinner", price: 12500, nutrition: 40, hydration: 8, ingredients: [] },
  { id: "room-platter", name: "Room service platter", price: 9500, nutrition: 35, hydration: 12, ingredients: [] },
];

export const HOME_RECIPES: MealDef[] = [
  { id: "home-rice-stew", name: "Rice and stew", price: 0, nutrition: 36, hydration: 6, ingredients: [{ category: "food staples", quantity: 1 }, { category: "fresh produce", quantity: 1 }, { category: "meat and fish", quantity: 1 }] },
  { id: "home-beans-plantain", name: "Beans and plantain", price: 0, nutrition: 32, hydration: 6, ingredients: [{ category: "food staples", quantity: 1 }, { category: "fresh produce", quantity: 1 }] },
  { id: "home-noodles-egg", name: "Noodles and egg", price: 0, nutrition: 24, hydration: 6, ingredients: [{ category: "food staples", quantity: 1 }, { category: "drinks", quantity: 1 }] },
  { id: "home-yam-egg", name: "Yam and egg sauce", price: 0, nutrition: 30, hydration: 6, ingredients: [{ category: "fresh produce", quantity: 1 }, { category: "meat and fish", quantity: 1 }] },
  { id: "home-rice-beans", name: "Rice and beans", price: 0, nutrition: 30, hydration: 6, ingredients: [{ category: "food staples", quantity: 2 }] },
];

export const HOTEL_IDS = ["meridian-grand-hotel", "lagoon-view-hotel", "cedar-court-hotel", "unity-park-suites"];
export const HOTEL_FEE = 15000;
