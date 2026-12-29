// Housing for CUNIVERSE: rent, lease and purchase.
//
// Every flat in the four residential buildings has its own price. The price
// depends on the flat size, the neighbourhood band and the building. The player
// can move the whole family, and the spouse moves too.
import { randomUUID } from "node:crypto";
import { spouseNpcId } from "./romance.ts";
import { db } from "./db.ts";
import { SIM } from "./sim.ts";
import { gameHooks, RuleError } from "./hooks.ts";

type Row = Record<string, unknown>;

function one(sql: string, ...params: unknown[]): Row | undefined {
  return db.prepare(sql).get(...(params as never[])) as Row | undefined;
}
function many(sql: string, ...params: unknown[]): Row[] {
  return db.prepare(sql).all(...(params as never[])) as Row[];
}
function run(sql: string, ...params: unknown[]) {
  return db.prepare(sql).run(...(params as never[]));
}

interface Site {
  name: string;
  neighbourhood: string;
  band: "low" | "middle" | "upperMiddle" | "premium";
  landlord: string;
}

/** The four residential facilities and the market band they sit in. */
const SITES: Record<string, Site> = {
  "ogene-villa": { name: "Ogene Villa", neighbourhood: "New Market Gardens", band: "middle", landlord: "Palm Heights Property Management" },
  "akinola-court": { name: "Akinola Court", neighbourhood: "Unity Park", band: "middle", landlord: "Akinola Family Trust" },
  "bode-close": { name: "Bode Thomas Close", neighbourhood: "Railway Quarters", band: "low", landlord: "Bode Close Residents Association" },
  "eko-terraces": { name: "Eko Terraces", neighbourhood: "Cedar Heights", band: "premium", landlord: "Eko Terraces Estate Management" },
};

const CATEGORIES = ["basic", "oneBed", "twoBed", "threeBed", "premiumTwoBed", "premiumThreeBed"] as const;
type Category = (typeof CATEGORIES)[number];

const BEDROOMS: Record<Category, number> = {
  basic: 1,
  oneBed: 1,
  twoBed: 2,
  threeBed: 3,
  premiumTwoBed: 2,
  premiumThreeBed: 3,
};

function hashText(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) % 1000003;
  return hash;
}

function pick<T>(list: readonly T[], seed: number): T {
  return list[seed % list.length];
}

function inRange(range: readonly [number, number], fraction: number): number {
  return Math.round((range[0] + (range[1] - range[0]) * fraction) / 5000) * 5000;
}

/** One price for one flat, built from its own flat number and building. */
function priceFlat(householdId: string, site: Site) {
  const seed = hashText(householdId);
  const premium = site.band === "premium";
  const category: Category = premium
    ? pick(["twoBed", "premiumTwoBed", "premiumThreeBed", "premiumTwoBed"] as const, seed)
    : pick(["basic", "oneBed", "oneBed", "twoBed", "twoBed", "threeBed"] as const, seed >> 3);
  const [minBand, maxBand] = SIM.rentBands[category];
  const [minLoc, maxLoc] = SIM.locationMultipliers[site.band];
  const multiplier = minLoc + (maxLoc - minLoc) * ((seed >> 6) % 100) / 100;
  const monthlyRent = Math.max(60000, Math.round((inRange([minBand, maxBand], ((seed >> 9) % 100) / 100) * multiplier) / 5000) * 5000);
  const annualRent = monthlyRent * 12;
  const deposit = monthlyRent;
  const agencyFee = Math.round(annualRent * SIM.tenancyFees.agencyPct);
  const legalFee = Math.round(annualRent * SIM.tenancyFees.legalPct);
  return {
    category,
    bedrooms: BEDROOMS[category],
    monthlyRent,
    annualRent,
    deposit,
    agencyFee,
    legalFee,
    agreementFee: SIM.tenancyFees.agreementFee,
    serviceCharge: Math.round(SIM.homeCharges.service * (site.band === "premium" ? 1.6 : 1)),
    monthlyPayment: (seed >> 12) % 10 < 3,
  };
}

/** Flats kept open in every building, so the market is never empty. */
const OPEN_VACANCIES = 3;

/** Add or refresh one listing for one flat. */
function upsertListing(locationId: string, site: Site, id: string, label: string): void {
  const price = priceFlat(id, site);
  run(
    `INSERT OR IGNORE INTO home_listings (id, location_id, label, category, bedrooms, monthly_rent, annual_rent,
       deposit, agency_fee, legal_fee, agreement_fee, service_charge, landlord, monthly_payment, status, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)`,
    id,
    locationId,
    label,
    price.category,
    price.bedrooms,
    price.monthlyRent,
    price.annualRent,
    price.deposit,
    price.agencyFee,
    price.legalFee,
    price.agreementFee,
    price.serviceCharge,
    site.landlord,
    price.monthlyPayment ? 1 : 0,
    new Date().toISOString(),
  );
  const player = one("SELECT player_id FROM characters WHERE household_id = ?", id);
  const occupied = Boolean(player) || Boolean(one("SELECT id FROM npcs WHERE household_id = ? AND death_date IS NULL LIMIT 1", id));
  // A flat reserved by a pending move keeps its reserved state.
  run("UPDATE home_listings SET status = ?, label = ? WHERE id = ? AND status != 'reserved'", occupied ? "occupied" : "available", label, id);
}

/** Create the listing for every flat once, and keep its status current. */
export function ensureListings(): void {
  // A reserved flat with no live tenancy is free again.
  for (const stale of many(
    "SELECT id FROM home_listings WHERE status = 'reserved' AND NOT EXISTS (SELECT 1 FROM tenancies t WHERE t.household_id = home_listings.id AND t.status IN ('active','awaiting_move_in'))",
  )) {
    refreshListing(String(stale.id));
  }
  for (const [locationId, site] of Object.entries(SITES)) {
    for (const flat of many("SELECT id, label FROM households WHERE location_id = ? ORDER BY id", locationId)) {
      upsertListing(locationId, site, String(flat.id), String(flat.label));
    }
  }
  // Keep a few flats open in every building. A full city can not lock a
  // player out of rent or purchase.
  for (const [locationId, site] of Object.entries(SITES)) {
    let open = Number(
      one("SELECT COUNT(*) AS n FROM home_listings WHERE location_id = ? AND status = 'available'", locationId)?.n ?? 0,
    );
    for (let seq = 101; open < OPEN_VACANCIES && seq <= 140; seq += 1) {
      const id = `hh-${locationId}-market-${seq}`;
      if (one("SELECT id FROM households WHERE id = ?", id)) continue;
      const label = `${site.name} · Market Annex · Flat ${seq - 100}`;
      run(
        `INSERT OR IGNORE INTO households (id, location_id, label, block, flat, capacity, kind, tenancy, monthly_rent, created_at)
         VALUES (?, ?, ?, 'Market Annex', ?, ?, 'resident', 'Rented', 0, ?)`,
        id,
        locationId,
        label,
        seq - 100,
        SIM.householdMax,
        new Date().toISOString(),
      );
      upsertListing(locationId, site, id, label);
      open += 1;
    }
  }
}

function activeTenancy(playerId: string): Row | undefined {
  return one("SELECT * FROM tenancies WHERE player_id = ? AND status = 'active' ORDER BY started_at DESC LIMIT 1", playerId);
}

function annualRentOf(tenancy: Row): number {
  return Number(tenancy.annual_rent) || Number(tenancy.monthly_rent) * 12;
}

/** What the housing screen shows for one player. */
export function housingOverview(playerId: string) {
  ensureListings();
  const hook = gameHooks();
  const now = hook.getNow(playerId);
  const character = one("SELECT household_id FROM characters WHERE player_id = ?", playerId);
  const householdId = character?.household_id ? String(character.household_id) : null;
  const home = householdId ? one("SELECT * FROM households WHERE id = ?", householdId) : undefined;
  const tenancy = activeTenancy(playerId);
  // The spouse is shown in the player's household, plus the children and
  // family who physically live in this flat.
  const spouseId = spouseNpcId(playerId);
  const spouseMember = householdId && spouseId
    ? one("SELECT id, name, age, gender, life_stage, role FROM npcs WHERE id = ?", spouseId)
    : undefined;
  const otherMembers = householdId
    ? many(
        `SELECT id, name, age, gender, life_stage, role FROM npcs
         WHERE household_id = ? AND death_date IS NULL AND id != ? ORDER BY age DESC`,
        householdId,
        spouseId ?? "",
      )
    : [];
  const members = [...(spouseMember ? [spouseMember] : []), ...otherMembers].sort(
    (a, b) => Number(b.age ?? 0) - Number(a.age ?? 0),
  );
  // A flat with a resident is never on the market.
  for (const occupied of many(
    "SELECT id FROM home_listings WHERE status = 'available' AND (EXISTS (SELECT 1 FROM characters c WHERE c.household_id = home_listings.id) OR EXISTS (SELECT 1 FROM npcs n WHERE n.household_id = home_listings.id AND n.death_date IS NULL))",
  )) {
    run("UPDATE home_listings SET status = 'occupied' WHERE id = ?", occupied.id);
  }
  for (const freed of many(
    "SELECT id FROM home_listings WHERE status = 'occupied' AND NOT EXISTS (SELECT 1 FROM characters c WHERE c.household_id = home_listings.id) AND NOT EXISTS (SELECT 1 FROM npcs n WHERE n.household_id = home_listings.id AND n.death_date IS NULL)",
  )) {
    run("UPDATE home_listings SET status = 'available' WHERE id = ?", freed.id);
  }
  const listings = many(
    "SELECT * FROM home_listings WHERE status = 'available' ORDER BY annual_rent ASC LIMIT 60",
  ).map((row) => {
    const site = SITES[String(row.location_id)] ?? SITES["ogene-villa"];
    return {
      ...row,
      building: site.name,
      neighbourhood: site.neighbourhood,
      band: site.band,
      purchase_price: Math.round(Number(row.annual_rent) * SIM.purchaseYears),
      mortgage: mortgageQuote(Math.round(Number(row.annual_rent) * SIM.purchaseYears)),
      lease: {
        months: SIM.tenancyFees.leaseMonths,
        advance_months: SIM.tenancyFees.leaseAdvanceMonths,
        advance: Math.round(Number(row.monthly_rent) * SIM.tenancyFees.leaseAdvanceMonths),
        penalty_pct: SIM.tenancyFees.earlyExitPenaltyPct,
      },
    };
  });
  const monthlyCharges = {
    service: Number(tenancy?.service_charge ?? 0),
    security: SIM.homeCharges.security,
    waste: SIM.homeCharges.waste,
    maintenance: SIM.homeCharges.maintenance,
  };
  const pendingRow = one(
    "SELECT * FROM tenancies WHERE player_id = ? AND status = 'awaiting_move_in' ORDER BY started_at DESC LIMIT 1",
    playerId,
  );
  const pendingListing = pendingRow ? one("SELECT * FROM home_listings WHERE id = ?", pendingRow.household_id) : undefined;
  const pendingLocation = pendingListing ? String(pendingListing.location_id) : "";
  return {
    now,
    pendingMoveIn:
      pendingRow && pendingListing
        ? {
            householdId: String(pendingRow.household_id),
            label: String(pendingListing.label),
            locationId: pendingLocation,
            building: SITES[pendingLocation]?.name ?? pendingLocation,
            mode: String(pendingRow.mode),
            monthly_rent: Number(pendingRow.monthly_rent),
          }
        : null,
    home: home
      ? {
          id: home.id,
          label: home.label,
          location_id: home.location_id,
          building: SITES[String(home.location_id)]?.name ?? String(home.location_id),
          kind: home.kind,
          tenancy: home.tenancy,
          monthly_rent: Number(home.monthly_rent),
        }
      : null,
    tenancy: tenancy
      ? {
          ...tenancy,
          monthly_payment: Number(tenancy.monthly_payment) === 1,
          annual_rent: annualRentOf(tenancy),
          months_left: tenancy.ends_at
            ? Math.max(0, Math.ceil((Date.parse(String(tenancy.ends_at)) - Date.parse(now)) / (30 * 86400000)))
            : null,
        }
      : null,
    members: members.map((m) => ({
      ...m,
      relation: spouseId && String(m.id) === spouseId ? (String(m.gender) === "male" ? "Husband" : "Wife") : "Household",
    })),
    monthlyCharges,
    listings,
    chargesNote: "Prices are game values. They are not official market quotations.",
  };
}

/** Mortgage payment for a price, with the set down payment and rate. */
function mortgageQuote(price: number) {
  const down = Math.round(price * SIM.mortgage.downPct);
  const principal = price - down;
  const months = SIM.mortgage.years * 12;
  const monthlyRate = SIM.mortgage.annualRate / 12;
  const payment = Math.round((principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months)));
  return {
    down,
    principal,
    years: SIM.mortgage.years,
    rate: SIM.mortgage.annualRate,
    monthly: payment,
    total: payment * months + down,
  };
}

/** New tenancy costs for one flat and one mode. */
function quoteFor(listing: Row, mode: "rent" | "lease" | "buy" | "mortgage") {
  const annual = Number(listing.annual_rent);
  const monthly = Number(listing.monthly_rent);
  const deposit = Number(listing.deposit);
  const legal = Number(listing.legal_fee);
  const agreement = Number(listing.agreement_fee);
  if (mode === "rent") {
    const advance = Number(listing.monthly_payment) === 1 ? monthly : annual;
    return {
      advance,
      deposit,
      agency: Number(listing.agency_fee),
      legal,
      agreement,
      service: Number(listing.service_charge),
      total: advance + deposit + Number(listing.agency_fee) + legal + agreement + Number(listing.service_charge),
    };
  }
  if (mode === "lease") {
    const advance = monthly * SIM.tenancyFees.leaseAdvanceMonths;
    return { advance, deposit: 0, agency: 0, legal, agreement, service: Number(listing.service_charge), total: advance + legal + agreement + Number(listing.service_charge) };
  }
  const price = Math.round(annual * SIM.purchaseYears);
  if (mode === "buy") {
    const registration = Math.round(price * SIM.purchaseFees.registrationPct);
    const buyLegal = Math.round(price * SIM.purchaseFees.legalPct);
    return { advance: price, deposit: 0, agency: registration, legal: buyLegal, agreement, service: Number(listing.service_charge), total: price + registration + buyLegal + agreement };
  }
  const quote = mortgageQuote(price);
  const registration = Math.round(price * SIM.purchaseFees.registrationPct);
  const buyLegal = Math.round(price * SIM.purchaseFees.legalPct);
  return {
    advance: quote.down,
    deposit: 0,
    agency: registration,
    legal: buyLegal,
    agreement,
    service: Number(listing.service_charge),
    total: quote.down + registration + buyLegal + agreement,
    monthly: quote.monthly,
  };
}

/** End every active tenancy and turn the old flat back into a normal home. */
function vacate(playerId: string, now: string): string {
  const active = many("SELECT * FROM tenancies WHERE player_id = ? AND status = 'active' ORDER BY started_at DESC", playerId);
  let line = "";
  for (const tenancy of active) {
    const started = Date.parse(String(tenancy.started_at));
    const monthsHeld = Number.isFinite(started) ? (Date.parse(now) - started) / (30 * 86400000) : 99;
    if (monthsHeld < 6 && Number(tenancy.deposit) > 0) {
      const kept = Math.round(Number(tenancy.deposit) * SIM.tenancyFees.earlyExitPenaltyPct);
      gameHooks().credit(playerId, Number(tenancy.deposit) - kept, "tenancy", "Security deposit refund after early exit", now);
      line += ` The landlord kept ₦${kept.toLocaleString("en-NG")} of the deposit as an early exit penalty.`;
    } else if (Number(tenancy.deposit) > 0) {
      gameHooks().credit(playerId, Number(tenancy.deposit), "tenancy", "Security deposit refund", now);
      line += " The security deposit was returned in full.";
    }
    run("UPDATE tenancies SET status = 'ended', note = ? WHERE id = ?", `Ended on ${now}.`, tenancy.id);
  }
  const character = one("SELECT household_id FROM characters WHERE player_id = ?", playerId);
  if (character?.household_id) {
    run("UPDATE households SET kind = 'resident', tenancy = NULL, monthly_rent = 0 WHERE id = ?", character.household_id);
    refreshListing(String(character.household_id));
  }
  return line;
}

/** Put a flat back on the market when nobody lives there. */
function refreshListing(householdId: string): void {
  const listing = one("SELECT status FROM home_listings WHERE id = ?", householdId);
  if (!listing) return;
  const occupied =
    Boolean(one("SELECT 1 FROM characters WHERE household_id = ? LIMIT 1", householdId)) ||
    Boolean(one("SELECT 1 FROM npcs WHERE household_id = ? AND death_date IS NULL LIMIT 1", householdId));
  const stamp = new Date().toISOString();
  if (occupied) {
    run("UPDATE home_listings SET status = 'occupied', updated_at = ? WHERE id = ?", stamp, householdId);
  } else if (listing.status !== "reserved") {
    run("UPDATE home_listings SET status = 'available', updated_at = ? WHERE id = ?", stamp, householdId);
  }
}

/** Move every member of the player's household into a new flat. */
function moveHousehold(playerId: string, householdId: string, mode: string, rent: number, now: string): void {
  const character = one("SELECT household_id FROM characters WHERE player_id = ?", playerId);
  const oldHome = character?.household_id ? String(character.household_id) : null;
  const spouseId = spouseNpcId(playerId);
  // Only the player's own children move. A spouse row is shared by every save,
  // so her home is resolved per player and is never written here.
  const members = oldHome
    ? many(
        `SELECT id FROM npcs WHERE household_id = ? AND death_date IS NULL
         AND (mother_id = ? OR father_id = 'player')`,
        oldHome,
        spouseId ?? "",
      )
    : [];
  for (const member of members) run("UPDATE npcs SET household_id = ? WHERE id = ?", householdId, member.id);
  run("UPDATE characters SET household_id = ? WHERE player_id = ?", householdId, playerId);
  run("UPDATE households SET kind = 'player', tenancy = ?, monthly_rent = ? WHERE id = ?", mode, rent, householdId);
  // The old flat becomes a normal home again and returns to the market.
  if (oldHome && oldHome !== householdId) {
    run("UPDATE households SET kind = 'resident', tenancy = NULL, monthly_rent = 0 WHERE id = ?", oldHome);
    refreshListing(oldHome);
  }
  const site = SITES[String(one("SELECT location_id FROM households WHERE id = ?", householdId)?.location_id)] ?? SITES["ogene-villa"];
  run("UPDATE characters SET home_neighbourhood = ? WHERE player_id = ?", site.neighbourhood, playerId);
}

function assertNoPendingMove(playerId: string): void {
  const pending = one("SELECT id FROM tenancies WHERE player_id = ? AND status = 'awaiting_move_in' LIMIT 1", playerId);
  if (pending) throw new RuleError("You already have a home waiting. Move into it from the Housing app first.");
}

/** Rent or lease a flat. The keys are ready; the player chooses when to move in. */
export function rentHome(playerId: string, householdId: unknown, rawMode: unknown) {
  ensureListings();
  if (typeof householdId !== "string") throw new RuleError("Choose a home.");
  const mode = rawMode === "lease" ? "lease" : "rent";
  const listing = one("SELECT * FROM home_listings WHERE id = ?", householdId);
  if (!listing) throw new RuleError("That home is not on the market.");
  if (listing.status !== "available") throw new RuleError("That flat is already taken.");
  assertNoPendingMove(playerId);
  if (mode === "rent" && Number(listing.monthly_payment) !== 1) {
    throw new RuleError("This landlord takes the full year in advance. Choose the yearly rent, a lease or a purchase.");
  }
  const hook = gameHooks();
  const now = hook.getNow(playerId);
  const quote = quoteFor(listing, mode);
  if (!hook.charge(playerId, quote.total, "housing", `${mode === "lease" ? "Lease" : "Rent"} - ${listing.label}`, now)) {
    throw new RuleError(`This move costs ₦${quote.total.toLocaleString("en-NG")}. Your wallet is short.`);
  }
  const endsAt = new Date(Date.parse(now) + SIM.tenancyFees.leaseMonths * 30 * 86400000).toISOString();
  run(
    `INSERT INTO tenancies (id, player_id, household_id, mode, monthly_rent, annual_rent, deposit, service_charge, landlord,
       monthly_payment, started_at, ends_at, status, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_move_in', ?)`,
    randomUUID(),
    playerId,
    householdId,
    mode,
    Number(listing.monthly_rent),
    Number(listing.annual_rent),
    mode === "rent" ? Number(listing.deposit) : 0,
    Number(listing.service_charge),
    String(listing.landlord),
    mode === "rent" ? Number(listing.monthly_payment) : 0,
    now,
    mode === "lease" ? endsAt : new Date(Date.parse(now) + 365 * 86400000).toISOString(),
    `${listing.label}. ${mode === "lease" ? `${SIM.tenancyFees.leaseMonths}-month lease, ${SIM.tenancyFees.leaseAdvanceMonths} months paid in advance.` : Number(listing.monthly_payment) === 1 ? "Monthly rent." : "One year paid in advance."} Keys ready. Move in from the Housing app.`,
  );
  run("UPDATE home_listings SET status = 'reserved' WHERE id = ?", householdId);
  const currentHome = one(
    "SELECT h.label FROM characters c LEFT JOIN households h ON h.id = c.household_id WHERE c.player_id = ?",
    playerId,
  );
  const currentPlace = String(currentHome?.label ?? "your current home");
  const eventId = hook.recordEvent(playerId, "housing.acquired", { householdId, mode, total: quote.total }, "player_action");
  hook.notify(
    playerId,
    "housing",
    `New home ready - ${listing.label}`,
    `You paid ₦${quote.total.toLocaleString("en-NG")} for ${listing.label}. The keys are yours. You still live at ${currentPlace} until you choose Move in from the Housing app.`,
    eventId,
    { sender: "Estate office", action: "/phone/housing", priority: "high" },
  );
  return { message: `You paid ₦${quote.total.toLocaleString("en-NG")} for ${listing.label}. Choose Move in from the Housing app to leave ${currentPlace} and move your family.` };
}

/** Buy a home with cash or with a mortgage. The player chooses when to move in. */
export function buyHome(playerId: string, householdId: unknown, rawMode: unknown) {
  ensureListings();
  if (typeof householdId !== "string") throw new RuleError("Choose a home.");
  const mode = rawMode === "mortgage" ? "mortgage" : "buy";
  const listing = one("SELECT * FROM home_listings WHERE id = ?", householdId);
  if (!listing) throw new RuleError("That home is not on the market.");
  if (listing.status !== "available") throw new RuleError("That flat is already taken.");
  assertNoPendingMove(playerId);
  const hook = gameHooks();
  const now = hook.getNow(playerId);
  const quote = quoteFor(listing, mode);
  if (!hook.charge(playerId, quote.total, "housing", `${mode === "mortgage" ? "Mortgage deposit" : "Purchase"} - ${listing.label}`, now)) {
    throw new RuleError(`This purchase needs ₦${quote.total.toLocaleString("en-NG")} up front. Your wallet is short.`);
  }
  const price = Math.round(Number(listing.annual_rent) * SIM.purchaseYears);
  run(
    `INSERT INTO tenancies (id, player_id, household_id, mode, monthly_rent, annual_rent, deposit, service_charge, landlord,
       monthly_payment, started_at, ends_at, status, note)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'Own title', 1, ?, NULL, 'awaiting_move_in', ?)`,
    randomUUID(),
    playerId,
    householdId,
    mode,
    Number(quote.monthly ?? 0),
    Number(listing.annual_rent),
    Number(listing.service_charge),
    now,
    `Title verified. ${mode === "mortgage" ? `Mortgage: ${SIM.mortgage.downPct * 100}% down, ${SIM.mortgage.years} years at ${SIM.mortgage.annualRate * 100}%.` : "Full cash purchase."} Registration and legal costs paid. Keys ready. Move in from the Housing app.`,
  );
  run("UPDATE home_listings SET status = 'reserved' WHERE id = ?", householdId);
  run(
    `INSERT INTO player_assets (id, player_id, property_id, kind, name, price, value, monthly_income, monthly_upkeep, status, acquired_at, note)
     VALUES (?, ?, ?, 'house', ?, ?, ?, 0, ?, 'owned', ?, ?)`,
    randomUUID(),
    playerId,
    `home-${householdId}`,
    String(listing.label),
    price,
    price,
    SIM.homeCharges.maintenance,
    now,
    `Purchased ${mode === "mortgage" ? "with a mortgage" : "with cash"}.`,
  );
  const currentHome = one(
    "SELECT h.label FROM characters c LEFT JOIN households h ON h.id = c.household_id WHERE c.player_id = ?",
    playerId,
  );
  const currentPlace = String(currentHome?.label ?? "your current home");
  const eventId = hook.recordEvent(playerId, "housing.bought", { householdId, mode, price }, "player_action");
  hook.notify(
    playerId,
    "housing",
    `Title deed - ${listing.label}`,
    `You bought ${listing.label} for ₦${price.toLocaleString("en-NG")}. The title is verified and the deed is in your name. You still live at ${currentPlace} until you choose Move in from the Housing app.`,
    eventId,
    { sender: "Property registry", action: "/phone/housing", priority: "high" },
  );
  return { message: `${listing.label} is yours for ₦${price.toLocaleString("en-NG")}. Choose Move in from the Housing app to leave ${currentPlace} and move your family.` };
}

/** Move into a home the player has already rented, leased or bought. */
export function moveInHome(playerId: string, householdId: unknown) {
  if (typeof householdId !== "string") throw new RuleError("Choose a home to move into.");
  const tenancy = one(
    "SELECT * FROM tenancies WHERE player_id = ? AND household_id = ? AND status = 'awaiting_move_in' ORDER BY started_at DESC LIMIT 1",
    playerId,
    householdId,
  );
  if (!tenancy) throw new RuleError("There is no home waiting for you to move into.");
  const listing = one("SELECT * FROM home_listings WHERE id = ?", householdId);
  if (!listing) throw new RuleError("That home is not on record.");
  const hook = gameHooks();
  const now = hook.getNow(playerId);
  const character = one("SELECT household_id FROM characters WHERE player_id = ?", playerId);
  const oldHomeId = character?.household_id ? String(character.household_id) : null;
  const oldHome = oldHomeId ? one("SELECT label, location_id FROM households WHERE id = ?", oldHomeId) : undefined;
  const oldPlace = oldHome
    ? SITES[String(oldHome.location_id)]?.name ?? String(oldHome.label)
    : "Ogene Villa";
  const sameHome = oldHomeId === householdId;
  if (!sameHome && listing.status !== "reserved") throw new RuleError("That home is no longer reserved for you.");
  // Leave the old flat first: end its rent, clear the tenancy and free the listing.
  const oldLine = sameHome ? "" : vacate(playerId, now);
  if (!sameHome && oldHomeId) {
    run(
      "UPDATE tenancies SET status = 'ended', note = ? WHERE player_id = ? AND household_id = ? AND status IN ('active','awaiting_move_in')",
      `Vacated on ${now}.`,
      playerId,
      oldHomeId,
    );
    run("UPDATE households SET kind = 'resident', tenancy = NULL, monthly_rent = 0 WHERE id = ?", oldHomeId);
    refreshListing(oldHomeId);
  }
  const mode = String(tenancy.mode);
  const label = mode === "lease" ? "Leased" : mode === "rent" ? "Rented" : mode === "mortgage" ? "Mortgaged" : "Owned";
  moveHousehold(playerId, householdId, label, Number(tenancy.monthly_rent), now);
  const targetLocation = String(listing.location_id ?? "ogene-villa");
  const site = SITES[targetLocation] ?? SITES["ogene-villa"];
  run("UPDATE characters SET location_id = ? WHERE player_id = ?", targetLocation, playerId);
  run(
    "UPDATE tenancies SET status = 'active', started_at = ?, ends_at = ?, note = ? WHERE id = ?",
    now,
    tenancy.ends_at ?? null,
    `${listing.label}. Moved in on ${now.slice(0, 10)}.`,
    tenancy.id,
  );
  run("UPDATE home_listings SET status = 'occupied' WHERE id = ?", householdId);
  if (!sameHome && oldHomeId) {
    run("UPDATE households SET kind = 'resident', tenancy = NULL, monthly_rent = 0 WHERE id = ?", oldHomeId);
    refreshListing(oldHomeId);
  }
  const eventId = hook.recordEvent(
    playerId,
    "housing.moved",
    { householdId, mode, movedFrom: oldHome ? String(oldHome.location_id) : null, movedTo: targetLocation },
    "player_action",
  );
  hook.notify(
    playerId,
    "mail",
    `Moved in - ${listing.label}`,
    `You moved from ${oldPlace} to ${listing.label} in ${site.name}. Your spouse and family moved with you.${oldLine}`,
    eventId,
    { sender: "Estate office", action: "/phone/housing", priority: "high" },
  );
  return { message: `You moved from ${oldPlace} to ${listing.label} in ${site.name}. Your household came with you.${oldLine}` };
}

/**
 * The starter flat needs a rent record too, or the landlord never bills.
 * This creates it once for a player who has no tenancy yet.
 */
export function ensureStarterTenancy(playerId: string, now: string): void {
  if (activeTenancy(playerId)) return;
  const character = one("SELECT household_id FROM characters WHERE player_id = ?", playerId);
  const home = character?.household_id ? one("SELECT * FROM households WHERE id = ?", character.household_id) : undefined;
  if (!home || home.kind !== "player") return;
  const site = SITES[String(home.location_id)] ?? SITES["ogene-villa"];
  const rent = Number(home.monthly_rent);
  run(
    `INSERT INTO tenancies (id, player_id, household_id, mode, monthly_rent, annual_rent, deposit, service_charge, landlord,
       monthly_payment, started_at, ends_at, status, note)
     VALUES (?, ?, ?, 'rent', ?, ?, ?, ?, ?, 1, ?, ?, 'active', ?)`,
    randomUUID(),
    playerId,
    home.id,
    rent,
    rent * 12,
    rent,
    SIM.homeCharges.service,
    site.landlord,
    now,
    new Date(Date.parse(now) + 365 * 86400000).toISOString(),
    "Starting tenancy in Ogene Villa. Monthly rent.",
  );
}

/** The monthly home bills for one period, ready for the bill list. */
export function homeBills(playerId: string, period: string) {
  const tenancy = activeTenancy(playerId);
  if (!tenancy) return [] as { kind: string; title: string; provider: string; amount: number; dueAt: string }[];
  const character = one("SELECT household_id FROM characters WHERE player_id = ?", playerId);
  const home = character?.household_id ? one("SELECT label FROM households WHERE id = ?", character.household_id) : undefined;
  const label = String(home?.label ?? "Your home");
  const dueAt = new Date(Date.parse(`${period}-01T00:00:00.000Z`) + 6 * 86400000).toISOString();
  const bills: { kind: string; title: string; provider: string; amount: number; dueAt: string }[] = [];
  if (tenancy.mode === "rent" && Number(tenancy.monthly_payment) === 1) {
    bills.push({ kind: "rent", title: `Rent - ${label}`, provider: String(tenancy.landlord ?? "Landlord"), amount: Number(tenancy.monthly_rent), dueAt });
  }
  if (tenancy.mode === "mortgage") {
    bills.push({ kind: "mortgage", title: `Mortgage - ${label}`, provider: "Lekota Mortgage Bank", amount: Number(tenancy.monthly_rent), dueAt });
  }
  bills.push(
    { kind: "service_charge", title: `Estate service charge - ${label}`, provider: "Estate management", amount: Number(tenancy.service_charge) || SIM.homeCharges.service, dueAt },
    { kind: "security", title: "Security contribution", provider: "Estate security", amount: SIM.homeCharges.security, dueAt },
    { kind: "waste", title: "Waste disposal", provider: "Lekota Environmental Services", amount: SIM.homeCharges.waste, dueAt },
    { kind: "maintenance", title: "Building maintenance", provider: "Estate maintenance fund", amount: SIM.homeCharges.maintenance, dueAt },
  );
  return bills;
}

/** Daily housing work: lease expiry warnings and yearly rent increases. */
export function advanceHousing(playerId: string, now: string): void {
  const tenancy = activeTenancy(playerId);
  if (!tenancy) return;
  const hook = gameHooks();
  if (tenancy.ends_at && String(tenancy.ends_at) > now) {
    const daysLeft = Math.ceil((Date.parse(String(tenancy.ends_at)) - Date.parse(now)) / 86400000);
    if (daysLeft === 30 && !tenancy.note?.toString().includes("renewal notice sent")) {
      run("UPDATE tenancies SET note = note || ' Renewal notice sent 30 days ahead.' WHERE id = ?", tenancy.id);
      hook.notify(playerId, "housing", "Tenancy renewal", `Your ${String(tenancy.mode)} agreement ends in 30 days. Renew it or plan a move.`, null, { sender: "Landlord", action: "/phone/housing", priority: "high" });
    }
  }
  if (tenancy.ends_at && String(tenancy.ends_at) <= now) {
    run("UPDATE tenancies SET status = 'expired' WHERE id = ?", tenancy.id);
          hook.notify(playerId, "housing", "Tenancy ended", "Your agreement has run out. Rent now falls due as a new tenancy.", null, { sender: "Landlord", action: "/phone/housing", priority: "high" });
  }
  // Rent rises once a year for a rental.
  if (tenancy.mode === "rent") {
    const started = Date.parse(String(tenancy.started_at));
    const since = (Date.parse(now) - started) / 86400000;
    if (since >= 365 && !String(tenancy.note ?? "").includes("Rent increased")) {
      const raised = Math.round(Number(tenancy.monthly_rent) * 1.05);
      run("UPDATE tenancies SET monthly_rent = ?, annual_rent = ?, note = note || ' Rent increased 5% after one year.' WHERE id = ?", raised, raised * 12, tenancy.id);
      const character = one("SELECT household_id FROM characters WHERE player_id = ?", playerId);
      if (character?.household_id) run("UPDATE households SET monthly_rent = ? WHERE id = ?", raised, character.household_id);
      hook.notify(playerId, "mail", "Rent increase", `A year has passed. Rent is now ₦${raised.toLocaleString("en-NG")} a month.`, null, { sender: "Landlord", action: "/phone/bills" });
    }
  }
}
