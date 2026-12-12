// Central simulation settings for CUNIVERSE.
//
// Every price, rate and deadline that the simulation uses lives here so that
// balance changes stay in one file. These are game values, not official
// government figures.

export const SIM = {
  /**
   * Game minutes that pass per real minute. At 240, one game day takes six
   * real minutes and one game month about three real hours.
   */
  timeScale: 240,
  /** Most real minutes of progress granted after a long absence. */
  offlineCapMinutes: 60,
  /** Day of the month when a salary is paid. */
  paydayDay: 25,
  /** Energy lost per hour of activity, in percentage points. */
  energyPerHour: {
    resting: 0.4,
    office: 1.8,
    walking: 2.5,
    chores: 2.5,
    moderateWork: 4,
    heavyWork: 6.5,
    exercise: 10,
  },
  /** A fit, fed player can stay awake about 48 hours on light activity. */
  lightActivityHours: 48,
  energyStates: [
    { min: 80, label: "Well rested" },
    { min: 60, label: "Normal" },
    { min: 40, label: "Tired" },
    { min: 20, label: "Exhausted" },
    { min: 1, label: "Critical fatigue" },
    { min: 0, label: "Collapse" },
  ],
  /** A collapse sends the player to hospital for this many game days. */
  collapseDays: 1,
  collapseBill: 120000,
  collapseEnergyAfter: 40,

  /** Movement inside one community, in minutes. */
  visitMinutes: { near: [2, 4], middle: [5, 7], far: [8, 11] },

  /** Facility totals for the whole city map. */
  facilityTargets: {
    hotels: 4,
    restaurants: 10,
    hospitals: 3,
    schools: 8,
    gyms: 4,
    salons: 7,
    policeStations: 2,
    fireStations: 1,
  },

  hotelRoomFee: 15000,

  /** Monthly rent baselines in naira. */
  rentBands: {
    basic: [100000, 250000],
    oneBed: [180000, 450000],
    twoBed: [300000, 750000],
    threeBed: [450000, 1200000],
    premiumTwoBed: [800000, 2000000],
    premiumThreeBed: [1200000, 3500000],
  },
  /** District location multipliers. */
  locationMultipliers: {
    low: [0.65, 0.85],
    middle: [0.9, 1.15],
    upperMiddle: [1.2, 1.6],
    premium: [1.7, 2.5],
  },
  /** Extra costs on a new tenancy. */
  tenancyFees: {
    agencyPct: 0.1,
    legalPct: 0.05,
    agreementFee: 20000,
    depositMonths: 1,
  },

  /** Gym plans: sessions per week. */
  gymPlans: [
    { id: "once", label: "Once weekly", sessions: 1 },
    { id: "twice", label: "Twice weekly", sessions: 2 },
    { id: "thrice", label: "Thrice weekly", sessions: 3 },
  ],
  gymSessionMinutes: 80,
  /** Maximum stamina gain per programme, in percent. */
  gymProgrammes: [
    { id: "general", label: "General fitness", maxGain: 15 },
    { id: "bodybuilding", label: "Bodybuilding", maxGain: 20 },
    { id: "calisthenics", label: "Calisthenics", maxGain: 25 },
    { id: "strength", label: "Strength training", maxGain: 20 },
    { id: "endurance", label: "Endurance training", maxGain: 30 },
    { id: "weight", label: "Weight management", maxGain: 15 },
  ],
  gymOverdueGraceDays: 7,

  /** Family storyline timing. */
  firstConceptionMonths: [9, 18],
  secondConceptionMonthsAfterBirth: [24, 42],
  gestationWeeks: 40,
  lifetimePregnancies: 2,

  /** Population rules. */
  householdMin: 1,
  householdMax: 7,
} as const;

export interface BusinessCategory {
  id: string;
  label: string;
  industry: string;
  /** Simulated game fees in naira. These are not official government fees. */
  registrationFee: number;
  licenceFee: number;
  minCapital: number;
  documents: string[];
}

/**
 * Business categories and their starting documents and simulated fees.
 * The fees are game balance values, not official CAC or state charges.
 */
export const BUSINESS_CATEGORIES: BusinessCategory[] = [
  {
    id: "logistics",
    label: "Logistics",
    industry: "Logistics",
    registrationFee: 75000,
    licenceFee: 90000,
    minCapital: 400000,
    documents: ["CAC business name registration", "Tax Identification Number", "State haulage permit", "Goods-in-transit insurance"],
  },
  {
    id: "transportation",
    label: "Transportation",
    industry: "Transportation",
    registrationFee: 75000,
    licenceFee: 120000,
    minCapital: 500000,
    documents: ["CAC business name registration", "Tax Identification Number", "Vehicle registration", "State transport licence"],
  },
  {
    id: "retail",
    label: "Retail",
    industry: "Retail",
    registrationFee: 55000,
    licenceFee: 25000,
    minCapital: 150000,
    documents: ["CAC business name registration", "Tax Identification Number", "Local government trading permit", "Shop premises agreement"],
  },
  {
    id: "food",
    label: "Food and hospitality",
    industry: "Hospitality",
    registrationFee: 55000,
    licenceFee: 60000,
    minCapital: 250000,
    documents: ["CAC business name registration", "Tax Identification Number", "Food handling permit", "Premises health inspection certificate"],
  },
  {
    id: "manufacturing",
    label: "Manufacturing",
    industry: "Manufacturing",
    registrationFee: 100000,
    licenceFee: 180000,
    minCapital: 900000,
    documents: ["CAC company incorporation", "Tax Identification Number", "Environmental impact approval", "Factory premises permit"],
  },
  {
    id: "construction",
    label: "Construction",
    industry: "Construction",
    registrationFee: 100000,
    licenceFee: 200000,
    minCapital: 1000000,
    documents: ["CAC company incorporation", "Tax Identification Number", "Contractor registration", "Site safety certificate"],
  },
  {
    id: "real-estate",
    label: "Real estate",
    industry: "Real estate",
    registrationFee: 100000,
    licenceFee: 150000,
    minCapital: 1200000,
    documents: ["CAC company incorporation", "Tax Identification Number", "Estate agent registration", "Title verification record"],
  },
  {
    id: "technology",
    label: "Technology",
    industry: "Technology",
    registrationFee: 75000,
    licenceFee: 40000,
    minCapital: 300000,
    documents: ["CAC company incorporation", "Tax Identification Number", "Data protection registration"],
  },
  {
    id: "agriculture",
    label: "Agriculture",
    industry: "Agriculture",
    registrationFee: 55000,
    licenceFee: 45000,
    minCapital: 350000,
    documents: ["CAC business name registration", "Tax Identification Number", "Land use agreement", "State agriculture permit"],
  },
  {
    id: "mining",
    label: "Mining",
    industry: "Mining",
    registrationFee: 100000,
    licenceFee: 400000,
    minCapital: 2000000,
    documents: ["CAC company incorporation", "Tax Identification Number", "Mineral title application", "Environmental impact approval", "Community consent record"],
  },
  {
    id: "professional-services",
    label: "Professional services",
    industry: "Professional services",
    registrationFee: 75000,
    licenceFee: 55000,
    minCapital: 250000,
    documents: ["CAC business name registration", "Tax Identification Number", "Professional body certificate"],
  },
  {
    id: "trading",
    label: "Trading",
    industry: "Trading",
    registrationFee: 55000,
    licenceFee: 30000,
    minCapital: 200000,
    documents: ["CAC business name registration", "Tax Identification Number", "Market association registration"],
  },
  {
    id: "healthcare",
    label: "Healthcare-related services",
    industry: "Healthcare",
    registrationFee: 100000,
    licenceFee: 250000,
    minCapital: 800000,
    documents: ["CAC company incorporation", "Tax Identification Number", "Health facility registration", "Professional accreditation"],
  },
  {
    id: "other",
    label: "Other legal business",
    industry: "Services",
    registrationFee: 75000,
    licenceFee: 50000,
    minCapital: 250000,
    documents: ["CAC business name registration", "Tax Identification Number", "Local government trading permit"],
  },
];

/** One business category by id, or undefined. */
export function businessCategory(id: string): BusinessCategory | undefined {
  return BUSINESS_CATEGORIES.find((category) => category.id === id);
}

export type EnergyState = (typeof SIM.energyStates)[number];

/** The named energy state for a 0–100 energy value. */
export function energyState(value: number): EnergyState {
  return SIM.energyStates.find((state) => value >= state.min) ?? SIM.energyStates[SIM.energyStates.length - 1];
}
