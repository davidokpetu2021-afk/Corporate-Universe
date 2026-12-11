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
  { year: 1, phase: "The First Decade", headline: "Year 1: first footing in a tight city", body: "You build a routine. Find work, keep a job or start small. One or two contacts begin to matter.", source: "NewsWire" },
  { year: 2, phase: "The First Decade", headline: "Year 2: the first network takes shape", body: "Colleagues, neighbours and customers return your calls. A contact may become a friend, a rival or a partner.", source: "NewsWire" },
  { year: 3, phase: "The First Decade", headline: "Year 3: money has a shape", body: "Rent, transport and food set the month. Income and spare money are not the same thing.", source: "NewsWire" },
  { year: 4, phase: "The First Decade", headline: "Year 4: a door opens", body: "A vacancy, a contract or a small shopfront appears. The Business Core and the Industrial belt are hiring.", source: "NewsWire" },
  { year: 5, phase: "The First Decade", headline: "Year 5: the first reckoning", body: "A job becomes secure, a business finds customers, or a neglected duty asks for its price.", source: "NewsWire" },
  { year: 6, phase: "The First Decade", headline: "Year 6: more responsibility", body: "Workload and family duty both grow. Something has to come first.", source: "NewsWire" },
  { year: 7, phase: "The First Decade", headline: "Year 7: a relationship deepens", body: "Repeated contact and kept promises turn an acquaintance into someone who matters.", source: "NewsWire" },
  { year: 8, phase: "The First Decade", headline: "Year 8: a setback", body: "A lost job, a failed deal or a rent rise lands. The city does not slow down for it.", source: "NewsWire" },
  { year: 9, phase: "The First Decade", headline: "Year 9: rebuilding", body: "Retrain, change employer, renegotiate or repair a friendship. Small moves count.", source: "NewsWire" },
  { year: 10, phase: "The First Decade", headline: "Year 10: a direction emerges", body: "Ten years in, you can see the shape of your life. The choice stays open.", source: "NewsWire" },
  { year: 11, phase: "The Middle Years", headline: "Year 11: a larger commitment", body: "A partnership, a business expansion, a qualification or care for a relative.", source: "NewsWire" },
  { year: 12, phase: "The Middle Years", headline: "Year 12: home and belonging", body: "Housing becomes a real decision. Stay, move, or take on a place of your own.", source: "NewsWire" },
  { year: 13, phase: "The Middle Years", headline: "Year 13: the cost of growth", body: "A promotion or a growing household pulls your time in two directions.", source: "NewsWire" },
  { year: 14, phase: "The Middle Years", headline: "Year 14: a difficult choice", body: "Longer hours or more travel against presence at home. Both are real costs.", source: "NewsWire" },
  { year: 15, phase: "The Middle Years", headline: "Year 15: the first major milestone", body: "A business crosses a threshold, a career advances, or a personal goal is met.", source: "NewsWire" },
  { year: 16, phase: "The Middle Years", headline: "Year 16: influence at work", body: "You supervise, train or advise. People start bringing problems to you.", source: "NewsWire" },
  { year: 17, phase: "The Middle Years", headline: "Year 17: the city changes", body: "A shop closes, an employer expands, a public project moves the traffic.", source: "NewsWire" },
  { year: 18, phase: "The Middle Years", headline: "Year 18: competition", body: "A rival bid, a competing applicant or a colleague after the same role.", source: "NewsWire" },
  { year: 19, phase: "The Middle Years", headline: "Year 19: a private turning point", body: "Health, family or ambition changes the order of your priorities.", source: "NewsWire" },
  { year: 20, phase: "The Middle Years", headline: "Year 20: midlife review", body: "Half the arc is gone. Continue, pivot, scale down or start again.", source: "NewsWire" },
  { year: 21, phase: "The Second Reckoning", headline: "Year 21: leadership or independence", body: "A senior role, a consultancy or a business of your own becomes possible.", source: "NewsWire" },
  { year: 22, phase: "The Second Reckoning", headline: "Year 22: the next generation", body: "Children, dependants or the people you mentor take a larger place.", source: "NewsWire" },
  { year: 23, phase: "The Second Reckoning", headline: "Year 23: a high-stakes opportunity", body: "A contract, an investment or a property decision carries real downside.", source: "NewsWire" },
  { year: 24, phase: "The Second Reckoning", headline: "Year 24: trust under pressure", body: "A partner, employee or close friend disappoints you. The record decides what follows.", source: "NewsWire" },
  { year: 25, phase: "The Second Reckoning", headline: "Year 25: the second reckoning", body: "Wealth, debt, standing and family life reviewed together. No single number defines success.", source: "NewsWire" },
  { year: 26, phase: "The Second Reckoning", headline: "Year 26: changing capacity", body: "Delegate, change your hours, retrain or protect what you have built.", source: "NewsWire" },
  { year: 27, phase: "The Second Reckoning", headline: "Year 27: a succession question", body: "A successor, a replacement or a family plan for the years ahead.", source: "NewsWire" },
  { year: 28, phase: "The Second Reckoning", headline: "Year 28: the wider circle", body: "Friends retire, children grow and neighbours move. Your network becomes a history.", source: "NewsWire" },
  { year: 29, phase: "The Second Reckoning", headline: "Year 29: a shock to the plan", body: "A downturn, a dispute or a family crisis tests what you built.", source: "NewsWire" },
  { year: 30, phase: "The Second Reckoning", headline: "Year 30: a new definition of success", body: "Security, time, family, community or one last ambition. You choose the measure.", source: "NewsWire" },
  { year: 31, phase: "The Long Handover", headline: "Year 31: preparing the handover", body: "Train a successor, write down the work, reduce reliance on one income.", source: "NewsWire" },
  { year: 32, phase: "The Long Handover", headline: "Year 32: the value of experience", body: "Mentoring, teaching and advisory work open up where your history supports it.", source: "NewsWire" },
  { year: 33, phase: "The Long Handover", headline: "Year 33: property and provision", body: "Housing, savings and long-term costs reviewed. Renting stays a valid path.", source: "NewsWire" },
  { year: 34, phase: "The Long Handover", headline: "Year 34: relationships after work", body: "Time and distance test friendships built in the Business Core and the Industrial belt.", source: "NewsWire" },
  { year: 35, phase: "The Long Handover", headline: "Year 35: the legacy decision", body: "A business, a reputation, a family asset or simply a secure life. What continues?", source: "NewsWire" },
  { year: 36, phase: "The Long Handover", headline: "Year 36: reduced pace, if chosen", body: "Fewer hours, a sale or a quieter role. Retirement is near, not compulsory.", source: "NewsWire" },
  { year: 37, phase: "The Long Handover", headline: "Year 37: the final professional chapter", body: "One last project, transfer or planned exit. An ordinary year is also a good year.", source: "NewsWire" },
  { year: 38, phase: "The Long Handover", headline: "Year 38: making room for the next stage", body: "A retirement budget, old obligations settled, plans shared with the people close to you.", source: "NewsWire" },
  { year: 39, phase: "The Long Handover", headline: "Year 39: the last working year", body: "A farewell, a handover, final accounts or a quiet exit. It reflects your real life.", source: "NewsWire" },
  { year: 40, phase: "The Long Handover", headline: "Year 40: retirement transition", body: "The active arc closes with a personal review, not a score. The city keeps moving.", source: "NewsWire" },
];

const PHASE_EFFECT: Record<string, { cost: number; jobs: number; note: string }> = {
  "The First Decade": { cost: 0.025, jobs: 0.95, note: "Work is there, but the pay is tight." },
  "The Middle Years": { cost: 0.035, jobs: 1.05, note: "Steady work and rising costs." },
  "The Second Reckoning": { cost: 0.04, jobs: 0.9, note: "Rent and services outrun pay." },
  "The Long Handover": { cost: 0.03, jobs: 1.0, note: "The city slows and the work changes hands." },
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
  return `${effect.note} Living costs ×${effect.cost.toFixed(2)} (rent, meals, fares, shops). Hiring ×${effect.jobs.toFixed(2)} (job bar and recruitment fee).`;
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
