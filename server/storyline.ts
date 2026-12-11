// Annual storyline director.
//
// Corporate Universe runs for 40 in-game years from 2026. Each year has one
// beat. The newswire posts the beat once, then the hourly news keeps flowing.
// Edit the table below to change the story; nothing else needs to move.

export const STORYLINE_START_YEAR = 2026;
export const STORYLINE_YEARS = 40;

export interface StoryBeat {
  /** Story year, 1 to 40. */
  year: number;
  phase: string;
  headline: string;
  body: string;
  source: string;
}

/** What the year's beat does to the living cost and the job market. */
export interface StoryEffect {
  /** Multiplier on rent and meals. 1.00 in year 1. */
  cost: number;
  /** Multiplier on hiring. Below 1.00 means fewer offers. */
  jobs: number;
  note: string;
}

export const STORYLINE: StoryBeat[] = [
  { year: 1, phase: "The Tight Decade", headline: "Lekota enters 2026 with inflation at 14.2%", body: "Credit stays tight. Meridian Capital Bank holds rates and small firms feel the squeeze.", source: "NewsWire" },
  { year: 2, phase: "The Tight Decade", headline: "Adunni Retail squeezes suppliers on terms", body: "The chain moves to 60-day payment. Small vendors cut staff to survive.", source: "Market Row" },
  { year: 3, phase: "The Tight Decade", headline: "Bastion Construction wins the first ring-road package", body: "Civic Square approves the tender. Hiring opens on the industrial belt.", source: "NewsWire" },
  { year: 4, phase: "The Tight Decade", headline: "Halcyon Energy refinances its debt again", body: "The group pushes maturities out by three years and pauses new plants.", source: "Halcyon Energy" },
  { year: 5, phase: "The Tight Decade", headline: "Vantage Logistics buys a rival depot", body: "The deal lifts dispatch capacity and adds 300 jobs in the port corridor.", source: "Vantage Logistics" },
  { year: 6, phase: "The Infrastructure Push", headline: "City starts work on the lagoon bridge", body: "Traffic will slow for two years. Land values near the waterfront start to climb.", source: "NewsWire" },
  { year: 7, phase: "The Infrastructure Push", headline: "Orbit Technologies opens a second engineering floor", body: "Hiring continues in product and platform teams. Office rents rise in the CBD.", source: "Orbit Technologies" },
  { year: 8, phase: "The Infrastructure Push", headline: "Rail link cuts the commute to 35 minutes", body: "Riverside and Railway Quarters gain fast access to the corporate core.", source: "NewsWire" },
  { year: 9, phase: "The Infrastructure Push", headline: "Foundry Belt hits full capacity", body: "Factories run three shifts. Suppliers cannot keep up with orders.", source: "NewsWire" },
  { year: 10, phase: "The Infrastructure Push", headline: "A decade in, the city passes one million jobs", body: "The mayor calls it a milestone. Wages are still flat in real terms.", source: "NewsWire" },
  { year: 11, phase: "The Digital Shift", headline: "Mobile payments overtake cash at Market Row", body: "Small traders adopt the new rails. Banks cut branch staff.", source: "NewsWire" },
  { year: 12, phase: "The Digital Shift", headline: "Meridian launches a digital-only bank", body: "The unit targets young workers and undercuts branch fees.", source: "Meridian Capital Bank" },
  { year: 13, phase: "The Digital Shift", headline: "Orbit wins the city data contract", body: "The deal covers transport, records and licensing. Privacy groups object.", source: "Orbit Technologies" },
  { year: 14, phase: "The Digital Shift", headline: "First major cyber attack hits the registry", body: "Filings freeze for nine days. Civic Square orders an audit.", source: "NewsWire" },
  { year: 15, phase: "The Digital Shift", headline: "Remote work empties half the CBD desks", body: "Office landlords cut rents. Retail in the core loses foot traffic.", source: "NewsWire" },
  { year: 16, phase: "The Regional Opening", headline: "Air hub starts direct regional flights", body: "Trade missions follow. Vantage Logistics opens a customs yard.", source: "Lekota Air Hub" },
  { year: 17, phase: "The Regional Opening", headline: "Foreign insurer buys a stake in Meridian", body: "New capital arrives with a demand for faster growth.", source: "NewsWire" },
  { year: 18, phase: "The Regional Opening", headline: "Halcyon signs a cross-border power deal", body: "The group exports surplus capacity and pays down debt.", source: "Halcyon Energy" },
  { year: 19, phase: "The Regional Opening", headline: "Bastion takes its first overseas contract", body: "The builder bets on the region as local tenders slow.", source: "Bastion Construction" },
  { year: 20, phase: "The Regional Opening", headline: "Halfway point: the city is richer and less equal", body: "Average income doubles. The housing gap widens.", source: "NewsWire" },
  { year: 21, phase: "The Housing and Services Crunch", headline: "Rents jump 30% in one year", body: "Workers move to Railway Quarters and Riverside. Commutes lengthen.", source: "NewsWire" },
  { year: 22, phase: "The Housing and Services Crunch", headline: "Water shortage hits the industrial belt", body: "Factories ration output. The city announces a reservoir plan.", source: "NewsWire" },
  { year: 23, phase: "The Housing and Services Crunch", headline: "Adunni opens discount stores in the estates", body: "The chain chases volume as middle-income shoppers trade down.", source: "Adunni Retail" },
  { year: 24, phase: "The Housing and Services Crunch", headline: "Health workers strike over pay", body: "Clinics run reduced hours for three weeks. Talks resume.", source: "NewsWire" },
  { year: 25, phase: "The Housing and Services Crunch", headline: "A quarter century: the city rewrites its master plan", body: "New zoning adds density near transport stops.", source: "NewsWire" },
  { year: 26, phase: "The Green Reckoning", headline: "Flooding closes the market for a week", body: "Insurers raise premiums. The city funds drainage works.", source: "NewsWire" },
  { year: 27, phase: "The Green Reckoning", headline: "Halcyon pivots to solar and storage", body: "The group retires two old plants and retrains staff.", source: "Halcyon Energy" },
  { year: 28, phase: "The Green Reckoning", headline: "Clean transport plan reaches the industrial belt", body: "Electric buses replace half the diesel fleet.", source: "NewsWire" },
  { year: 29, phase: "The Green Reckoning", headline: "Carbon rules raise the cost of building", body: "Bastion passes the cost to buyers. Small builders exit.", source: "Bastion Construction" },
  { year: 30, phase: "The Green Reckoning", headline: "Three decades on, the skyline is greener and taller", body: "The waterfront is the new centre of gravity.", source: "NewsWire" },
  { year: 31, phase: "The Ownership War", headline: "Meridian and a regional rival bid for the same bank", body: "A takeover fight begins. Branches brace for cuts.", source: "NewsWire" },
  { year: 32, phase: "The Ownership War", headline: "Vantage buys the last independent haulier", body: "The deal gives one group control of port freight.", source: "Vantage Logistics" },
  { year: 33, phase: "The Ownership War", headline: "Orbit founders face a board challenge", body: "Investors want faster returns. Staff fear a sell-off.", source: "Orbit Technologies" },
  { year: 34, phase: "The Ownership War", headline: "Family firms sell to funds in record numbers", body: "Old Town changes hands block by block.", source: "Market Row" },
  { year: 35, phase: "The Ownership War", headline: "Regulator blocks the largest merger", body: "The ruling protects competition but leaves both sides weaker.", source: "NewsWire" },
  { year: 36, phase: "The Long View", headline: "A new generation takes over the big firms", body: "Succession plans replace founders. The style is quieter and more careful.", source: "NewsWire" },
  { year: 37, phase: "The Long View", headline: "City funds its own development bank", body: "The bank lends to housing and small business at below market rates.", source: "NewsWire" },
  { year: 38, phase: "The Long View", headline: "Rail and air links reach the wider region", body: "Lekota becomes a gateway city, not a branch office.", source: "NewsWire" },
  { year: 39, phase: "The Long View", headline: "The old districts get a second life", body: "Industrial land becomes housing, parks and workshops.", source: "NewsWire" },
  { year: 40, phase: "The Long View", headline: "Forty years on, Lekota stands on its own", body: "The story closes where it began: a city deciding what it wants to be.", source: "NewsWire" },
];

const PHASE_EFFECT: Record<string, { cost: number; jobs: number; note: string }> = {
  "The Tight Decade": { cost: 0.02, jobs: 0.9, note: "Credit is tight and hiring is slow." },
  "The Infrastructure Push": { cost: 0.025, jobs: 1.15, note: "Building work lifts hiring across the city." },
  "The Digital Shift": { cost: 0.03, jobs: 1.05, note: "New tech roles open while branch work shrinks." },
  "The Regional Opening": { cost: 0.03, jobs: 1.1, note: "Trade brings money and new employers." },
  "The Housing and Services Crunch": { cost: 0.045, jobs: 0.85, note: "Rent and services rise faster than pay." },
  "The Green Reckoning": { cost: 0.04, jobs: 0.95, note: "Green rules raise costs and move jobs." },
  "The Ownership War": { cost: 0.03, jobs: 0.9, note: "Mergers cut roles and squeeze small firms." },
  "The Long View": { cost: 0.025, jobs: 1.0, note: "The city settles into a slower, steadier market." },
};

const byYear = new Map(STORYLINE.map((beat) => [beat.year, beat]));

/** Cost and hiring effect for a story year. Compounds year by year. */
export function storyEffectForYear(year: number): StoryEffect {
  const beat = byYear.get(year) ?? STORYLINE[0];
  const phase = PHASE_EFFECT[beat.phase] ?? { cost: 0.02, jobs: 1, note: "The city moves on." };
  let cost = 1;
  for (let y = 2; y <= year; y++) {
    const step = PHASE_EFFECT[(byYear.get(y) ?? beat).phase] ?? phase;
    cost *= 1 + step.cost / 2;
  }
  return {
    cost: Math.round(cost * 100) / 100,
    jobs: phase.jobs,
    note: phase.note,
  };
}

/** Cost and hiring effect at a game timestamp. */
export function storyEffect(iso: string): StoryEffect {
  return storyEffectForYear(storyYear(iso));
}

/** One line that says what the year is doing to the city. */
export function storyEffectLine(iso: string): string {
  const effect = storyEffect(iso);
  return `${effect.note} Cost of living ×${effect.cost.toFixed(2)}. Hiring ×${effect.jobs.toFixed(2)}.`;
}

/** Story year (1-40) for a game timestamp. */
export function storyYear(iso: string): number {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 1;
  const elapsed = date.getUTCFullYear() - STORYLINE_START_YEAR;
  return Math.max(1, Math.min(STORYLINE_YEARS, elapsed + 1));
}

/** The beat that governs the current game year. */
export function storyBeat(iso: string): StoryBeat {
  return byYear.get(storyYear(iso)) ?? STORYLINE[0];
}
