// Central simulation settings for CUNIVERSE.
//
// Every price, rate and deadline that the simulation uses lives here so that
// balance changes stay in one file. These are game values, not official
// government figures.

export const SIM = {
  /**
   * Game minutes that pass per real minute. The standard is 3 real hours for
   * one game day: 1440 game minutes / 180 real minutes = 8. One game month
   * takes about 3.75 real days. Do not change this rate.
   */
  timeScale: 8,
  /** Real hours of play that make one game day. The standard length. */
  realHoursPerGameDay: 3,
  /** Safety ceiling for one catch-up run, far above any normal absence. */
  maxCatchUpGameDays: 3650,
  /** Day of the month when a salary is paid. */
  paydayDay: 25,
  /**
   * Energy lost per hour of activity, in percentage points. A fed player who
   * never rests collapses after about 7 game days (168 game hours).
   */
  energyPerHour: {
    resting: 0.32,
    office: 1.4,
    walking: 1.52,
    chores: 1.68,
    moderateWork: 2.4,
    heavyWork: 3.6,
    exercise: 6.0,
  },
  /** A fit, fed player can stay awake about 3 game days on light activity. */
  lightActivityHours: 72,
  /**
   * Food lost per hour, in percentage points. A full food bar lasts 1.25 game
   * days: one whole day and a quarter of the next day (30 game hours).
   */
  foodFullHours: 30,
  foodPerHour: 100 / 30,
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
  /** Percent of the hospital bill that an employer covers as welfare. */
  collapseEmployerShare: 0.5,
  /** Hydration lost per hour of ordinary activity, in percentage points. */
  hydrationPerHour: 2.2,
  /** Hydration restored per hour of rest at home or in a hotel. */
  hydrationRestPerHour: 6,
  /** Extra energy drain below this hydration level. */
  lowHydration: 40,
  hydrationPenalty: 1.25,

  /** Life stages by age in years. [minAge, id, label]. */
  lifeStages: [
    { id: "infant", label: "Infant", minAge: 0 },
    { id: "child", label: "Child", minAge: 2 },
    { id: "adolescent", label: "Adolescent", minAge: 13 },
    { id: "adult", label: "Adult", minAge: 18 },
    { id: "middle-age", label: "Middle age", minAge: 50 },
    { id: "old-age", label: "Old age", minAge: 65 },
  ],
  /** Age at which an NPC retires from paid work. */
  retirementAge: 65,
  /** Age when compulsory school starts and ends. */
  schoolStartAge: 6,
  schoolEndAge: 18,
  /** Daily chance of death by age band for NPCs. Young and healthy is zero. */
  mortalityDaily: {
    infant: 0.00003,
    child: 0.000004,
    adult: 0,
    middleAge: 0.0001,
    senior: 0.0004,
    veryOld: 0.0015,
  },
  /** A long illness multiplies the daily death chance. */
  illnessMortalityFactor: 3,
  /** Daily chance that a married couple conceives. */
  fertilityDaily: 0.0022,
  /** Ages between which an NPC can conceive or father a child. */
  motherAgeRange: [20, 40],
  fatherAgeMax: 55,
  /** Adults needed before migration stops. */
  adultPopulationTarget: 70,
  /** Population ceiling, so the city never fills up without limit. */
  populationCeiling: 180,
  /** Daily chance that one adult moves into the city while below target. */
  migrationDaily: 0.05,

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
    /** Days of notice to leave a rental without a penalty. */
    noticeDays: 30,
    /** Share of one month rent kept when a tenant leaves early. */
    earlyExitPenaltyPct: 0.5,
    /** A lease runs this many months and is paid in advance. */
    leaseMonths: 24,
    /** A lease taken by the tenant directly, with no agency fee. */
    leaseAdvanceMonths: 6,
  },
  /** A purchased home costs this many times its yearly rent. */
  purchaseYears: 12,
  /** Registration and legal costs of a purchase, as a share of the price. */
  purchaseFees: { registrationPct: 0.03, legalPct: 0.015 },
  /** Mortgage terms when the player does not pay cash. */
  mortgage: { downPct: 0.3, annualRate: 0.18, years: 10 },
  /** Monthly charges that come with a home, in naira. */
  homeCharges: { service: 15000, security: 5000, waste: 3000, maintenance: 8000 },

  /** Gym plans: sessions per week. */
  gymPlans: [
    { id: "once", label: "Once weekly", sessions: 1 },
    { id: "twice", label: "Twice weekly", sessions: 2 },
    { id: "thrice", label: "Thrice weekly", sessions: 3 },
  ],
  gymSessionMinutes: 80,
  gymOpeningHours: "06:00-20:00",
  /** Joining fee and monthly price per plan, in naira. */
  gymFees: {
    enrolment: 5000,
    once: 12000,
    twice: 18000,
    thrice: 24000,
  },
  /** Membership gains expire after this many days without a session. */
  gymInactivityDays: 10,
  /** Gain lost per inactive day, in percent. */
  gymDecayPerDay: 0.2,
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
  postpartumWeeks: 6,
  /** Kemi's share of a shared household cost can never pass this. */
  kemiContributionCap: 0.4,
  /** Medical service prices in naira. Game values, not official tariffs. */
  medicalFees: {
    consultation: 25000,
    scan: 35000,
    antenatal: 15000,
    delivery: 250000,
    postnatal: 20000,
  },
  /** Hours the player has to pay and read a hospital bill. */
  medicalBillHours: 48,
  /** Days to wait after the bill deadline before the court acts. */
  medicalEnforcementDays: 3,
  /** Custodial days for an unpaid medical bill after enforcement. */
  medicalSentenceDays: [7, 14],
  /** Monthly cost of one child, in naira, before the parents split it. */
  childMonthlyCost: 60000,
  /** Fixed monthly income for Kemi, in naira. */
  kemiMonthlyIncome: 180000,
  /** The three hospitals that may deliver a child. */
  maternityHospitals: ["meridian-general-hospital", "palm-grove-private-clinic", "railway-maternity-clinic"],

  /** Population rules. */
  householdMin: 1,
  householdMax: 7,
  /** Apartments in each residential building. */
  flatsPerBlock: 6,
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
    id: "cleaning",
    label: "Cleaning agency",
    industry: "Cleaning services",
    registrationFee: 55000,
    licenceFee: 30000,
    minCapital: 200000,
    documents: ["CAC business name registration", "Tax Identification Number", "Local government trading permit"],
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
