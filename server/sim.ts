// Central simulation settings for CUNIVERSE.
//
// Every price, rate and deadline that the simulation uses lives here so that
// balance changes stay in one file. These are game values, not official
// government figures.

export const SIM = {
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

export type EnergyState = (typeof SIM.energyStates)[number];

/** The named energy state for a 0–100 energy value. */
export function energyState(value: number): EnergyState {
  return SIM.energyStates.find((state) => value >= state.min) ?? SIM.energyStates[SIM.energyStates.length - 1];
}
