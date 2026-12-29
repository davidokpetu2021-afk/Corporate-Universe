// Personal business ownership for CUNIVERSE.
//
// A business is not open because the player picked a name. The player reserves
// the name, pays each registration document, secures premises, pays the sector
// licences, and only then starts trading. Every fee here is a game value. The
// screens label the fees "simulated", never "official government fees".
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { gameHooks, RuleError } from "./hooks.ts";
import { BUSINESS_CATEGORIES, businessCategory, type BusinessCategory } from "./sim.ts";
import { LOCATIONS } from "./world.ts";
import { parseStaffRequirements, workTypeById } from "./workTypes.ts";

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

const REGULATED = new Set(["mining", "healthcare", "transportation", "food", "construction", "manufacturing"]);

const LOCATION_FOOTFALL: Record<string, number> = {
  "market-row": 1.2,
  "civic-square": 1.05,
  "crown-district": 1.25,
  "foundry-belt": 1.1,
  "summit-centre": 1.15,
  "vault-quarter": 1.3,
};

const CATEGORY_REVENUE: Record<string, number> = {
  retail: 650_000,
  food: 800_000,
  logistics: 950_000,
  transportation: 900_000,
  manufacturing: 1_500_000,
  construction: 1_900_000,
  "real-estate": 1_700_000,
  technology: 1_250_000,
  agriculture: 1_000_000,
  mining: 2_300_000,
  "professional-services": 950_000,
  trading: 850_000,
  healthcare: 1_600_000,
  cleaning: 800_000,
  other: 750_000,
};

const PREMISES_FOR: Record<string, string[]> = {
  retail: ["shop", "office"],
  food: ["shop", "office"],
  trading: ["shop", "office"],
  logistics: ["industrial", "land"],
  transportation: ["industrial", "land"],
  manufacturing: ["industrial", "land"],
  mining: ["land", "industrial"],
  agriculture: ["land", "industrial"],
  construction: ["land", "industrial"],
  technology: ["office", "shop"],
  "professional-services": ["office", "shop"],
  "real-estate": ["office", "shop"],
  healthcare: ["office", "shop"],
  other: ["shop", "office"],
};

interface DocDef {
  id: string;
  label: string;
  agency: string;
  fee: number;
}

interface LicenceDef {
  id: string;
  label: string;
  authority: string;
  fee: number;
}

/** Registration documents for one category. Fees differ by category and structure. */
function documentChecklist(category: BusinessCategory, structure: string): DocDef[] {
  const docs: DocDef[] = [
    { id: "name-reservation", label: "CAC name reservation", agency: "CAC", fee: 5_000 },
    {
      id: "cac-registration",
      label: structure === "limited_company" ? "CAC company incorporation" : "CAC business name registration",
      agency: "CAC",
      fee: structure === "limited_company" ? 65_000 : 25_000,
    },
    { id: "registration-certificate", label: "Registration certificate", agency: "CAC", fee: 12_000 },
  ];
  if (structure === "limited_company") {
    docs.push({
      id: "memart",
      label: "Memorandum and Articles of Association",
      agency: "CAC",
      fee: 18_000,
    });
  }
  docs.push(
    { id: "tin", label: "Tax Identification Number", agency: "FIRS", fee: 10_000 },
    { id: "tax-registration", label: "Tax registration", agency: "State Internal Revenue", fee: 8_000 + Math.round(category.minCapital / 100_000) * 500 },
  );
  const sectorFees: Record<string, number> = {
    retail: 15_000,
    food: 35_000,
    logistics: 45_000,
    transportation: 60_000,
    manufacturing: 85_000,
    construction: 95_000,
    "real-estate": 70_000,
    technology: 30_000,
    agriculture: 45_000,
    mining: 120_000,
    "professional-services": 40_000,
    trading: 20_000,
    healthcare: 90_000,
    other: 25_000,
  };
  docs.push({
    id: "state-permit",
    label: "State and local government permit",
    agency: "Lekota State",
    fee: sectorFees[category.id] ?? 30_000,
  });
  // The category's own documents add the sector checks that apply to it.
  for (const label of category.documents) {
    if (/CAC|Tax Identification/i.test(label)) continue;
    const fee = /environmental/i.test(label)
      ? 110_000
      : /insurance/i.test(label)
        ? 75_000
        : /professional|accreditation/i.test(label)
          ? 65_000
          : /health|food/i.test(label)
            ? 55_000
            : 40_000;
    docs.push({
      id: label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40),
      label,
      agency: /insurance/i.test(label) ? "Insurer" : /professional|accreditation/i.test(label) ? "Professional body" : "Regulator",
      fee,
    });
  }
  docs.push({ id: "employer-registration", label: "Employer registration and payroll obligations", agency: "State Labour Office", fee: 15_000 });
  return docs;
}

function licenceChecklist(category: BusinessCategory): LicenceDef[] {
  const licences: LicenceDef[] = [
    {
      id: "sector-licence",
      label: `${category.label} operating licence`,
      authority: "Sector regulator",
      fee: category.licenceFee,
    },
  ];
  if (REGULATED.has(category.id)) {
    licences.push({
      id: "regulatory-approval",
      label:
        category.id === "mining"
          ? "Mineral title and community consent"
          : category.id === "healthcare"
            ? "Health facility inspection approval"
            : category.id === "transportation"
              ? "Vehicle and route approval"
              : category.id === "food"
                ? "Food premises health approval"
                : category.id === "construction"
                  ? "Contractor and site safety approval"
                  : "Factory environmental approval",
      authority: "Regulator",
      fee: Math.round(category.licenceFee * 0.6),
    });
  }
  return licences;
}

function structureLabel(structure: string) {
  return structure === "limited_company" ? "Limited company" : "Business name";
}

interface PremisesOption {
  id: string;
  kind: string;
  label: string;
  detail: string;
  locationId: string;
  upfront: number;
  monthlyRent: number;
  capacity: number;
  readyDays: number;
}

/** Commercial premises the player can rent, lease, buy, build or renovate. */
export function premisesOptions(categoryId: string, locationId: string): PremisesOption[] {
  const location = LOCATIONS.find((l) => l.id === locationId);
  const place = location?.name ?? locationId;
  const tier = LOCATION_FOOTFALL[locationId] ?? 1;
  const allowed = PREMISES_FOR[categoryId] ?? ["shop", "office"];
  const all: PremisesOption[] = [
    {
      id: "rent-shop",
      kind: "shop",
      label: `Rent a shop unit in ${place}`,
      detail: "Small street-front unit. First month and deposit paid now.",
      locationId,
      upfront: Math.round(100_000 + 60_000 * tier),
      monthlyRent: Math.round(120_000 * tier),
      capacity: 0.7,
      readyDays: 0,
    },
    {
      id: "rent-office",
      kind: "office",
      label: `Rent an office in ${place}`,
      detail: "Two rooms and a reception. First month and deposit paid now.",
      locationId,
      upfront: Math.round(200_000 + 90_000 * tier),
      monthlyRent: Math.round(250_000 * tier),
      capacity: 1.1,
      readyDays: 0,
    },
    {
      id: "lease-premises",
      kind: "office",
      label: `Lease commercial premises in ${place}`,
      detail: "A one-year lease paid in full. Lower monthly pressure.",
      locationId,
      upfront: Math.round(2_400_000 * tier),
      monthlyRent: 0,
      capacity: 1.25,
      readyDays: 0,
    },
    {
      id: "rent-industrial",
      kind: "industrial",
      label: `Lease an industrial yard in ${place}`,
      detail: "Yard, store and loading space.",
      locationId,
      upfront: Math.round(450_000 + 150_000 * tier),
      monthlyRent: Math.round(450_000 * tier),
      capacity: 1.9,
      readyDays: 0,
    },
    {
      id: "buy-land",
      kind: "land",
      label: `Buy commercial land in ${place}`,
      detail: "The title is checked and transferred. No monthly rent.",
      locationId,
      upfront: Math.round(3_500_000 * tier),
      monthlyRent: 0,
      capacity: 2.1,
      readyDays: 0,
    },
    {
      id: "construct",
      kind: "industrial",
      label: `Construct a facility in ${place}`,
      detail: "Builders start now. The site is ready in 30 game days.",
      locationId,
      upfront: Math.round(2_500_000 * tier),
      monthlyRent: 0,
      capacity: 2.3,
      readyDays: 30,
    },
    {
      id: "renovate",
      kind: "shop",
      label: `Renovate a unit in ${place}`,
      detail: "Fitters improve an old unit. Ready in 14 game days.",
      locationId,
      upfront: Math.round(600_000 * tier),
      monthlyRent: Math.round(90_000 * tier),
      capacity: 0.95,
      readyDays: 14,
    },
  ];
  return all.filter((option) => allowed.includes(option.kind) || option.id === "construct" || option.id === "buy-land");
}

function parseJson<T>(value: unknown, fallback: T): T {
  try {
    const parsed = JSON.parse(String(value ?? ""));
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

function nowFor(playerId: string) {
  return gameHooks().getNow(playerId);
}

function addDays(iso: string, days: number) {
  return new Date(Date.parse(iso) + days * 86_400_000).toISOString();
}

function daysBetween(from: string, to: string) {
  return Math.floor((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

function registrationRow(playerId: string): Row | undefined {
  return one("SELECT * FROM business_registrations WHERE player_id = ? ORDER BY created_at DESC LIMIT 1", playerId);
}

function personalAccount(playerId: string): string {
  const row = one("SELECT id FROM ledger_accounts WHERE player_id = ? AND kind = 'personal'", playerId);
  if (!row) throw new RuleError("You have no wallet.");
  return String(row.id);
}

function companyFor(playerId: string): Row | undefined {
  // Only the player's own company. The business file names it exactly, and a
  // founder holds shares in the company they created.
  const reg = registrationRow(playerId);
  if (reg?.company_id) {
    const owned = one("SELECT * FROM companies WHERE id = ?", reg.company_id);
    if (owned) return owned;
  }
  return one(
    `SELECT c.* FROM companies c JOIN shareholdings s ON s.company_id = c.id
     WHERE s.shareholder_id = ? AND c.player_owned = 1 AND c.status != 'sold'
     ORDER BY c.rowid LIMIT 1`,
    playerId,
  );
}

function monthlyPayroll(playerId: string, companyId: string) {
  const row = one(
    "SELECT COALESCE(SUM(headcount * salary), 0) AS total FROM company_departments WHERE company_id = ?",
    companyId,
  );
  return Number(row?.total ?? 0);
}

function latestStatement(companyId: string) {
  return one("SELECT * FROM business_statements WHERE company_id = ? ORDER BY period_to DESC LIMIT 1", companyId);
}

/** Estimated monthly revenue before the first statement exists. */
function baseRevenue(reg: Row) {
  return CATEGORY_REVENUE[String(reg.category_id)] ?? 700_000;
}

export type CheckItem<T> = T & { status: string; paidAt?: string };

export interface BusinessOverview {
  setup: {
    categories: {
      id: string;
      label: string;
      industry: string;
      minCapital: number;
      documents: DocDef[];
      licences: LicenceDef[];
    }[];
    structures: { id: string; label: string }[];
    premises: PremisesOption[];
    addressOptions: { id: string; name: string; district: string }[];
  };
  registration: (Row & {
    documentList: CheckItem<DocDef>[];
    licenceList: CheckItem<LicenceDef>[];
    premisesInfo: (PremisesOption & { acquiredAt?: string; readyAt?: string }) | null;
    equipmentList: { name: string; value: number }[];
  }) | null;
  statements: Row[];
  metrics: {
    payroll: number;
    monthlyRevenue: number;
    monthlyExpenses: number;
    net: number;
    valuation: number;
    cash: number;
    debt: number;
    openForBusiness: boolean;
    blockers: string[];
  } | null;
  canScheduleBoard: boolean;
}

/**
 * Give a founder path company its full business file. Old founder saves were
 * seeded as a bare company row, so the business page did not see them and the
 * formation flow could try to reuse the same company id. This backfills the
 * registration, paid documents, paid licences and premises once.
 */
export function ensureFounderBusiness(playerId: string): void {
  const now = nowFor(playerId);
  const reg = registrationRow(playerId);
  const owned = one(
    `SELECT c.* FROM companies c JOIN shareholdings s ON s.company_id = c.id
     WHERE s.shareholder_id = ? AND c.player_owned = 1 AND c.status != 'sold'
     ORDER BY c.rowid LIMIT 1`,
    playerId,
  );
  if (reg) {
    // A formation file from an old build can exist next to the founder company.
    // Link it to that company so incorporation completes the same record.
    if (!reg.company_id && owned) {
      run("UPDATE business_registrations SET company_id = ? WHERE id = ?", owned.id, reg.id);
    }
    return;
  }
  if (!owned) return;
  const categoryId = String(owned.category_id ?? "professional-services");
  const category = businessCategory(categoryId) ?? businessCategory("professional-services")!;
  const locationId = String(owned.operating_location ?? owned.headquarters ?? "market-row");
  const addressId = String(owned.registered_address ?? owned.headquarters ?? "market-row");
  const openedAt = now;
  seedFounderBusiness(playerId, {
    companyId: String(owned.id),
    name: String(owned.name),
    capital: Math.max(0, Number(owned.cash ?? 0)) || 250000,
    categoryId: category.id,
    locationId,
    addressId,
    startedAt: openedAt,
    now,
  });
  run(
    `UPDATE companies SET category_id = ?, structure = COALESCE(structure, 'limited_company'),
       ownership = COALESCE(ownership, 'sole'), registered_address = COALESCE(registered_address, ?),
       operating_location = COALESCE(operating_location, ?), licence_status = COALESCE(licence_status, 'active'),
       status = CASE WHEN status = 'formation' THEN 'active' ELSE status END WHERE id = ?`,
    category.id,
    addressId,
    locationId,
    owned.id,
  );
}

/** Seed the founder path company as a fully registered, operating business. */
export function seedFounderBusiness(
  playerId: string,
  input: {
    companyId: string;
    name: string;
    capital: number;
    categoryId?: string;
    locationId?: string;
    addressId?: string;
    startedAt?: string;
    now: string;
  },
) {
  const existing = one(
    "SELECT id FROM business_registrations WHERE player_id = ? AND company_id = ?",
    playerId,
    input.companyId,
  );
  if (existing) return;
  const category = businessCategory(input.categoryId ?? "professional-services") ?? businessCategory("professional-services")!;
  const locationId = input.locationId ?? "market-row";
  const addressId = input.addressId ?? locationId;
  const structure = "limited_company";
  const startedAt = input.startedAt ?? input.now;
  const documents = documentChecklist(category, structure).map((doc) => ({
    id: doc.id,
    status: "paid",
    paidAt: startedAt,
  }));
  const licences = licenceChecklist(category).map((lic) => ({
    id: lic.id,
    status: "paid",
    paidAt: startedAt,
  }));
  const options = premisesOptions(category.id, locationId);
  const option = options.find((o) => o.id === "rent-office") ?? options.find((o) => o.id === "rent-shop") ?? options[0];
  const premises = {
    ...option,
    locationId,
    acquiredAt: startedAt,
    readyAt: startedAt,
    paidFrom: "company",
  };
  run(
    `INSERT INTO business_registrations
      (id, player_id, company_id, category_id, name, structure, ownership, capital, registered_address, operating_location,
       status, documents, licences, premises, equipment, branches, employees, customers, monthly_revenue, monthly_expenses,
       tax_rate, last_cycle_at, created_at, opened_at)
     VALUES (?, ?, ?, ?, ?, ?, 'sole', ?, ?, ?, 'operating', ?, ?, ?, '[]', 0, 1, 35, 0, 0, 0.075, ?, ?, ?)`,
    randomUUID(),
    playerId,
    input.companyId,
    category.id,
    input.name,
    structure,
    input.capital,
    addressId,
    locationId,
    JSON.stringify(documents),
    JSON.stringify(licences),
    JSON.stringify(premises),
    input.now,
    startedAt,
    startedAt,
  );
}

export function businessOverview(playerId: string): BusinessOverview {
  ensureFounderBusiness(playerId);
  const company = companyFor(playerId);
  const reg = registrationRow(playerId);
  const category = reg ? businessCategory(String(reg.category_id)) : undefined;
  const structure = String(reg?.structure ?? "limited_company");
  const documents = category ? documentChecklist(category, structure) : [];
  const licences = category ? licenceChecklist(category) : [];
  const savedDocs = parseJson<{ id: string; status: string; paidAt?: string }[]>(reg?.documents, []);
  const savedLicences = parseJson<{ id: string; status: string; paidAt?: string }[]>(reg?.licences, []);
  const documentList: CheckItem<DocDef>[] = documents.map((doc) => ({
    ...doc,
    status: savedDocs.find((d) => d.id === doc.id)?.status ?? "pending",
    paidAt: savedDocs.find((d) => d.id === doc.id)?.paidAt,
  }));
  const licenceList: CheckItem<LicenceDef>[] = licences.map((lic) => ({
    ...lic,
    status: savedLicences.find((l) => l.id === lic.id)?.status ?? "pending",
    paidAt: savedLicences.find((l) => l.id === lic.id)?.paidAt,
  }));
  const premises = reg ? (parseJson<Row | null>(reg.premises, null) as (PremisesOption & { acquiredAt: string; readyAt?: string }) | null) : null;
  const equipment = reg ? parseJson<{ name: string; value: number }[]>(reg.equipment, []) : [];
  const statements = company
    ? many("SELECT * FROM business_statements WHERE company_id = ? ORDER BY period_to DESC LIMIT 6", company.id)
    : [];
  const payroll = company ? monthlyPayroll(playerId, String(company.id)) : 0;
  const cash = company ? Number(company.cash) : 0;
  const debt = company ? Number(company.debt) : 0;
  const revenue = Number(reg?.monthly_revenue ?? latestStatement(String(company?.id))?.revenue ?? 0);
  const expenses = Number(reg?.monthly_expenses ?? latestStatement(String(company?.id))?.other_expenses ?? 0);
  const blockers: string[] = [];
  if (reg) {
    if (documentList.some((d) => d.status !== "paid")) blockers.push("Registration documents are not complete.");
    if (!premises) blockers.push("No business premises yet.");
    else if (premises.readyAt && Date.parse(String(premises.readyAt)) > Date.parse(nowFor(playerId)))
      blockers.push("The premises are still being built or renovated.");
    if (licenceList.some((l) => l.status !== "paid")) blockers.push("Licences are not complete.");
  }
  const setup = {
    categories: BUSINESS_CATEGORIES.map((c) => ({
      id: c.id,
      label: c.label,
      industry: c.industry,
      minCapital: c.minCapital,
      documents: documentChecklist(c, structure),
      licences: licenceChecklist(c),
    })),
    structures: [
      { id: "limited_company", label: "Limited company" },
      { id: "business_name", label: "Business name" },
    ],
    premises: reg
      ? premisesOptions(String(reg.category_id), String(reg.operating_location ?? reg.registered_address))
      : [],
    addressOptions: LOCATIONS.filter((l) =>
      ["market-row", "civic-square", "crown-district", "foundry-belt", "summit-centre", "vault-quarter"].includes(l.id),
    ).map((l) => ({ id: l.id, name: l.name, district: l.district })),
  };
  return {
    setup,
    registration: reg
      ? {
          ...reg,
          documents: savedDocs,
          licences: savedLicences,
          documentList,
          licenceList,
          premisesInfo: premises,
          equipmentList: equipment,
        }
      : null,
    statements,
    metrics: reg
      ? {
          payroll,
          monthlyRevenue: revenue,
          monthlyExpenses: expenses,
          net: revenue - expenses - payroll,
          valuation: Number(company?.valuation ?? 0),
          cash,
          debt,
          openForBusiness: String(reg.status) === "operating",
          blockers,
        }
      : null,
    canScheduleBoard: Boolean(company && company.status !== "sold"),
  };
}

/**
 * Reserve the name and open the formation file. This does not open the
 * business. It charges the name reservation fee only.
 */
export function startBusiness(
  playerId: string,
  input: { categoryId?: unknown; name?: unknown; structure?: unknown; ownership?: unknown; capital?: unknown; locationId?: unknown; operatingLocationId?: unknown },
) {
  const now = nowFor(playerId);
  const category = businessCategory(typeof input.categoryId === "string" ? input.categoryId : "");
  if (!category) throw new RuleError("Choose a business category.");
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 3 || name.length > 40) throw new RuleError("Enter a business name of 3 to 40 characters.");
  const structure = typeof input.structure === "string" ? input.structure : "limited_company";
  if (structure !== "business_name" && structure !== "limited_company") throw new RuleError("Choose a business structure.");
  const ownership = typeof input.ownership === "string" && input.ownership ? input.ownership : "sole";
  if (!["sole", "partnership", "limited"].includes(ownership)) throw new RuleError("Choose an ownership structure.");
  const locationId = typeof input.locationId === "string" ? input.locationId : "market-row";
  const address = LOCATIONS.find((l) => l.id === locationId);
  if (!address) throw new RuleError("Choose a registered address from the city map.");
  const operatingLocationId = typeof input.operatingLocationId === "string" ? input.operatingLocationId : locationId;
  if (!LOCATIONS.some((l) => l.id === operatingLocationId)) throw new RuleError("Choose an operating location from the city map.");
  const capital = Math.round(Number(input.capital));
  if (!Number.isFinite(capital) || capital < category.minCapital) {
    throw new RuleError(`Initial capital must be at least ₦${category.minCapital.toLocaleString("en-NG")}.`);
  }
  if (one("SELECT id FROM business_registrations WHERE player_id = ? AND status NOT IN ('closed','sold')", playerId)) {
    throw new RuleError("You already have a business in formation or in operation.");
  }
  if (ownership === "partnership" && structure === "business_name") {
    throw new RuleError("A partnership needs a limited company structure.");
  }
  if (structure === "limited_company" && category.industry === "Mining" && ownership === "sole") {
    // Solo mining is legal in the game only with the extra mineral permissions,
    // which the licence step collects. Nothing else blocks the file.
  }
  const wallet = personalAccount(playerId);
  if (gameHooks().balance(playerId, wallet) < 5_000) {
    throw new RuleError("You need ₦5,000 for the CAC name reservation (simulated fee).");
  }
  gameHooks().post(
    playerId,
    wallet,
    -5_000,
    "business_registration",
    `CAC name reservation (simulated fee) - ${name}`,
    now,
  );
  const id = randomUUID();
  run(
    `INSERT INTO business_registrations
      (id, player_id, category_id, name, structure, ownership, capital, registered_address, operating_location,
       status, documents, licences, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'documents', ?, '[]', ?)`,
    id,
    playerId,
    category.id,
    name,
    structure,
    ownership,
    capital,
    locationId,
    operatingLocationId,
    // The reservation fee is charged above, so it is already filed.
    JSON.stringify([{ id: "name-reservation", status: "paid", paidAt: now }]),
    now,
  );
  gameHooks().recordEvent(playerId, "business.formation_started", { registrationId: id, category: category.id, name }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    `Name reserved - ${name}`,
    `The CAC name reservation is filed (simulated fee ₦5,000). Next: pay each registration document. The business is not open yet.`,
    null,
    {
      sender: "CAC registry",
      action: "/business",
      attachment: { label: "Name reservation slip", kind: "document", ref: `reservation-${id.slice(0, 8)}` },
      priority: "high",
    },
  );
  return { message: `Name reserved. Pay the registration documents to continue. See ${name} on the business page.`, state: null, playerId };
}

/** Pay one registration document from the personal wallet. */
export function payBusinessDocument(playerId: string, documentId: unknown) {
  const now = nowFor(playerId);
  const reg = registrationRow(playerId);
  if (!reg) throw new RuleError("Start a business registration first.");
  if (String(reg.status) !== "documents") throw new RuleError("The registration documents are already settled.");
  const category = businessCategory(String(reg.category_id));
  if (!category) throw new RuleError("The registration has no category.");
  const checklist = documentChecklist(category, String(reg.structure));
  const doc = checklist.find((d) => d.id === documentId);
  if (!doc) throw new RuleError("That document is not on this checklist.", 404);
  const saved = parseJson<{ id: string; status: string; paidAt?: string }[]>(reg.documents, []);
  const paid = saved.find((d) => d.id === doc.id);
  if (paid?.status === "paid") throw new RuleError("That document is already paid for.");
  const wallet = personalAccount(playerId);
  if (gameHooks().balance(playerId, wallet) < doc.fee) {
    throw new RuleError(`The ${doc.label} costs ₦${doc.fee.toLocaleString("en-NG")}. Your wallet is short.`);
  }
  gameHooks().post(playerId, wallet, -doc.fee, "business_registration", `${doc.label} (simulated fee)`, now);
  const nextDocs = [...saved.filter((d) => d.id !== doc.id), { id: doc.id, status: "paid", paidAt: now }];
  run("UPDATE business_registrations SET documents = ? WHERE id = ?", JSON.stringify(nextDocs), reg.id);
  gameHooks().recordEvent(playerId, "business.document_paid", { registrationId: reg.id, document: doc.id, fee: doc.fee }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    `${doc.label} received`,
    `The document is filed with ${doc.agency}. Simulated fee ₦${doc.fee.toLocaleString("en-NG")}.`,
    null,
    {
      sender: doc.agency,
      action: "/business",
      attachment: { label: doc.label, kind: "document", ref: `doc-${doc.id}` },
    },
  );
  const allPaid = checklist.every((d) => d.id === doc.id || nextDocs.some((n) => n.id === d.id && n.status === "paid"));
  if (!allPaid) {
    return { message: `${doc.label} paid. Continue with the next document.`, state: null, playerId };
  }
  // Every document is paid for. Incorporate and move the opening capital.
  const walletBalance = gameHooks().balance(playerId, wallet);
  if (walletBalance < Number(reg.capital)) {
    throw new RuleError(
      `All documents are filed. You now need ₦${Number(reg.capital).toLocaleString("en-NG")} of opening capital in your wallet. It is short by ₦${Math.round(Number(reg.capital) - walletBalance).toLocaleString("en-NG")}.`,
    );
  }
  // Link the registration to the company it already owns, or use a fresh id
  // so two businesses never clash on the old fixed company id.
  const linked = reg.company_id ? one("SELECT id FROM companies WHERE id = ?", reg.company_id) : undefined;
  const companyId = linked ? String(linked.id) : `co-player-${playerId.slice(0, 8)}-${randomUUID().slice(0, 6)}`;
  if (linked) {
    run(
      `UPDATE companies SET name = ?, industry = ?, status = 'formation', valuation = 0, cash = 0, debt = 0,
         headquarters = ?, founded_year = ?, category_id = ?, structure = ?, ownership = ?, registered_address = ?,
         operating_location = ?, licence_status = 'pending', monthly_revenue = 0, monthly_expenses = 0 WHERE id = ?`,
      String(reg.name),
      category.industry,
      String(reg.registered_address),
      new Date(now).getUTCFullYear(),
      category.id,
      String(reg.structure),
      String(reg.ownership),
      String(reg.registered_address),
      String(reg.operating_location),
      companyId,
    );
  } else {
    run(
      `INSERT INTO companies (id, name, industry, status, valuation, cash, debt, reputation, headquarters, founded_year, employees, player_owned,
         category_id, structure, ownership, registered_address, operating_location, licence_status, monthly_revenue, monthly_expenses)
       VALUES (?, ?, ?, 'formation', 0, 0, 0, 40, ?, ?, 0, 1, ?, ?, ?, ?, ?, 'pending', 0, 0)`,
      companyId,
      String(reg.name),
      category.industry,
      String(reg.registered_address),
      new Date(now).getUTCFullYear(),
      category.id,
      String(reg.structure),
      String(reg.ownership),
      String(reg.registered_address),
      String(reg.operating_location),
    );
  }
  // Departments for the sector. A trading firm needs sales and delivery, not
  // the same set as a clinic.
  seedSectorDepartments(companyId, category.id);
  const accountId = randomUUID();
  run(
    `INSERT INTO ledger_accounts (id, player_id, label, kind, currency, credit_limit, account_number)
     VALUES (?, ?, ?, 'company', 'NGN', 0, ?)`,
    accountId,
    playerId,
    `${String(reg.name)} - operating account`,
    `02${String(Math.floor(10000000 + Math.random() * 89999999))}`,
  );
  gameHooks().post(playerId, wallet, -Number(reg.capital), "capital_contribution", `Opening capital - ${String(reg.name)}`, now);
  gameHooks().post(playerId, accountId, Number(reg.capital), "capital_contribution", "Founder capital contribution", now);
  run("UPDATE companies SET cash = ? WHERE id = ?", Number(reg.capital), companyId);
  const existingShare = one("SELECT id FROM shareholdings WHERE company_id = ? AND shareholder_id = ?", companyId, playerId);
  if (!existingShare) {
    run(
      `INSERT INTO shareholdings (id, company_id, shareholder_id, share_class, quantity, pct, voting_rights)
       VALUES (?, ?, ?, 'ordinary', 1000, 100, 100)`,
      randomUUID(),
      companyId,
      playerId,
    );
  }
  run("UPDATE business_registrations SET company_id = ?, status = 'premises' WHERE id = ?", companyId, reg.id);
  gameHooks().recordEvent(playerId, "company.registered", { companyId, category: category.id, capital: Number(reg.capital) }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    `${String(reg.name)} is incorporated`,
    `The registration certificate is issued. Opening capital ₦${Number(reg.capital).toLocaleString("en-NG")} is in the business account. Next: secure premises. The business is not open yet.`,
    null,
    {
      sender: "CAC registry",
      action: "/business",
      attachment: { label: "Certificate of incorporation", kind: "certificate", ref: `rc-${companyId}` },
      priority: "high",
    },
  );
  return { message: `${String(reg.name)} is incorporated. Choose premises next.`, state: null, playerId };
}

const FALLBACK_DEPARTMENTS = [
  { name: "Operations", salary: 180_000 },
  { name: "Sales", salary: 160_000 },
  { name: "Finance", salary: 200_000 },
];

/**
 * Add the work departments of a company's sector. The names match the jobs in
 * the DealRoom, so a construction firm hires Roofing and Plumbing staff and a
 * cleaning agency hires Deep cleaning and Window cleaning staff.
 */
export function seedSectorDepartments(companyId: string, categoryId: string, firstHeadcount = 0) {
  const departments = workTypeById(categoryId)?.departments ?? FALLBACK_DEPARTMENTS;
  departments.forEach((dept, index) => {
    run(
      `INSERT OR IGNORE INTO company_departments (id, company_id, name, headcount, salary, budget_limit)
       VALUES (?, ?, ?, ?, ?, 0)`,
      randomUUID(),
      companyId,
      dept.name,
      index === 0 ? Math.max(0, firstHeadcount) : 0,
      dept.salary,
    );
  });
  ensureSecretaryDepartment(companyId);
}

/** Make sure an older company has the departments of its sector. */
export function ensureSectorDepartments(companyId: string, categoryId: string) {
  seedSectorDepartments(companyId, categoryId, 0);
}

/** Every company can keep a secretary. Contracts that need one check this department. */
export function ensureSecretaryDepartment(companyId: string): void {
  if (!companyId) return;
  run(
    `INSERT OR IGNORE INTO company_departments (id, company_id, name, headcount, salary, budget_limit)
     VALUES (?, ?, 'Secretary', 0, 120000, 0)`,
    `dept-secretary-${companyId}`,
    companyId,
  );
}

/** Secure premises. Rent, lease, buy, build or renovate. */
export function acquireBusinessPremises(playerId: string, optionId: unknown) {
  const now = nowFor(playerId);
  const reg = registrationRow(playerId);
  if (!reg) throw new RuleError("Start a business registration first.");
  if (String(reg.status) !== "premises" && String(reg.status) !== "licensing") {
    throw new RuleError("The business is not at the premises step.");
  }
  if (reg.premises) throw new RuleError("The business already has premises.");
  const options = premisesOptions(String(reg.category_id), String(reg.operating_location));
  const option = options.find((o) => o.id === optionId);
  if (!option) throw new RuleError("That premises option is not open to this business.", 404);
  const companyId = String(reg.company_id ?? "");
  const account = gameHooks().companyAccount(playerId);
  if (!account) throw new RuleError("The business has no operating account.", 500);
  const wallet = personalAccount(playerId);
  const balance = gameHooks().balance(playerId, account);
  const fromWallet = balance < option.upfront;
  const payer = fromWallet ? wallet : account;
  if (gameHooks().balance(playerId, payer) < option.upfront) {
    throw new RuleError(
      `This premises needs ₦${option.upfront.toLocaleString("en-NG")} now. Fund the business account or your wallet.`,
    );
  }
  gameHooks().post(
    playerId,
    payer,
    -option.upfront,
    "business_premises",
    `${option.label}${option.kind === "land" ? " - purchase" : option.readyDays ? " - works" : " - first payment"}`,
    now,
  );
  const premises = {
    ...option,
    acquiredAt: now,
    readyAt: option.readyDays ? addDays(now, option.readyDays) : now,
    paidFrom: fromWallet ? "wallet" : "company",
  };
  run("UPDATE business_registrations SET premises = ?, status = 'licensing' WHERE id = ?", JSON.stringify(premises), reg.id);
  if (companyId) {
    run(
      "UPDATE companies SET headquarters = ?, operating_location = ?, cash = ? WHERE id = ?",
      option.locationId,
      option.locationId,
      gameHooks().balance(playerId, account),
      companyId,
    );
  }
  gameHooks().recordEvent(playerId, "business.premises", { registrationId: reg.id, option: option.id, cost: option.upfront }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    `Premises secured - ${String(reg.name)}`,
    `${option.label}. Paid ₦${option.upfront.toLocaleString("en-NG")} (simulated).${option.readyDays ? ` Ready in ${option.readyDays} game days.` : ""} Next: pay the sector licences.`,
    null,
    {
      sender: "Property agent",
      action: "/business",
      attachment: { label: option.kind === "land" ? "Land title" : "Premises agreement", kind: "agreement", ref: `premises-${reg.id}` },
      priority: "high",
    },
  );
  return { message: `${option.label} is secured. Pay the licences next.`, state: null, playerId };
}

/** Pay one sector licence from the business account. */
export function payBusinessLicence(playerId: string, licenceId: unknown) {
  const now = nowFor(playerId);
  const reg = registrationRow(playerId);
  if (!reg) throw new RuleError("Start a business registration first.");
  if (String(reg.status) !== "licensing" && String(reg.status) !== "operating") {
    throw new RuleError("Secure the premises before you pay for licences.");
  }
  const category = businessCategory(String(reg.category_id));
  if (!category) throw new RuleError("The registration has no category.");
  const checklist = licenceChecklist(category);
  const licence = checklist.find((l) => l.id === licenceId);
  if (!licence) throw new RuleError("That licence is not needed for this business.", 404);
  const saved = parseJson<{ id: string; status: string; paidAt?: string }[]>(reg.licences, []);
  if (saved.find((l) => l.id === licence.id)?.status === "paid") throw new RuleError("That licence is already paid for.");
  const account = gameHooks().companyAccount(playerId);
  if (!account) throw new RuleError("The business has no operating account.", 500);
  if (gameHooks().balance(playerId, account) < licence.fee) {
    throw new RuleError(
      `The ${licence.label} needs ₦${licence.fee.toLocaleString("en-NG")} from the business account. Fund it first.`,
    );
  }
  gameHooks().post(playerId, account, -licence.fee, "business_licence", `${licence.label} (simulated fee)`, now);
  const nextLicences = [...saved.filter((l) => l.id !== licence.id), { id: licence.id, status: "paid", paidAt: now }];
  run(
    "UPDATE business_registrations SET licences = ? WHERE id = ?",
    JSON.stringify(nextLicences),
    reg.id,
  );
  if (reg.company_id) run("UPDATE companies SET cash = ? WHERE id = ?", gameHooks().balance(playerId, account), reg.company_id);
  gameHooks().recordEvent(playerId, "business.licence_paid", { registrationId: reg.id, licence: licence.id, fee: licence.fee }, "player_action");
  gameHooks().notify(
    playerId,
    "mail",
    `${licence.label} issued`,
    `${licence.authority} issued the licence. Simulated fee ₦${licence.fee.toLocaleString("en-NG")}.`,
    null,
    {
      sender: licence.authority,
      action: "/business",
      attachment: { label: licence.label, kind: "licence", ref: `licence-${licence.id}` },
    },
  );
  const allPaid = checklist.every((l) => l.id === licence.id || nextLicences.some((n) => n.id === l.id && n.status === "paid"));
  if (!allPaid) return { message: `${licence.label} paid. Pay the remaining licence.`, state: null, playerId };
  const premises = parseJson<Row | null>(reg.premises, null);
  const ready = !premises?.readyAt || Date.parse(String(premises.readyAt)) <= Date.parse(now);
  run("UPDATE companies SET licence_status = 'active' WHERE id = ?", reg.company_id);
  if (!ready) {
    run("UPDATE business_registrations SET status = 'licensing' WHERE id = ?", reg.id);
    return {
      message: "All licences are paid. The business opens when the premises are ready.",
      state: null,
      playerId,
    };
  }
  openBusiness(playerId, String(reg.id), now, "All licences and premises are in place.");
  return { message: `${String(reg.name)} is now open for business.`, state: null, playerId };
}

function openBusiness(playerId: string, registrationId: string, now: string, reason: string) {
  const reg = one("SELECT * FROM business_registrations WHERE id = ?", registrationId);
  if (!reg || String(reg.status) === "operating") return;
  run(
    "UPDATE business_registrations SET status = 'operating', opened_at = COALESCE(opened_at, ?), last_cycle_at = ? WHERE id = ?",
    now,
    now,
    registrationId,
  );
  if (reg.company_id) {
    run("UPDATE companies SET status = 'active', licence_status = 'active' WHERE id = ?", reg.company_id);
    // A first trading month gives the business a starting reputation.
    run("UPDATE companies SET reputation = MAX(reputation, 42) WHERE id = ?", reg.company_id);
  }
  gameHooks().recordEvent(
    playerId,
    "business.opened",
    { registrationId, companyId: reg.company_id, category: reg.category_id },
    "simulation",
  );
  gameHooks().notify(
    playerId,
    "mail",
    `${String(reg.name)} is open`,
    `${reason} The business starts trading. Statements arrive each game month in the mail.`,
    null,
    {
      sender: "Business registry",
      action: "/business",
      priority: "high",
    },
  );
}

/** Run one trading month. Safe to call on every state read. */
export function runBusinessCycle(playerId: string, now: string): void {
  const reg = registrationRow(playerId);
  if (!reg) return;
  const company = reg.company_id ? one("SELECT * FROM companies WHERE id = ?", reg.company_id) : undefined;
  if (!company) return;
  if (String(reg.status) === "licensing") {
    const premises = parseJson<Row | null>(reg.premises, null);
    const ready = premises?.readyAt && Date.parse(String(premises.readyAt)) <= Date.parse(now);
    const licencesDone = parseJson<{ id: string; status: string }[]>(reg.licences, []).every((l) => l.status === "paid");
    if (ready && licencesDone && reg.premises) {
      openBusiness(playerId, String(reg.id), now, "The premises are ready.");
    }
    return;
  }
  if (String(reg.status) !== "operating") return;
  const last = String(reg.last_cycle_at ?? reg.opened_at ?? now);
  if (daysBetween(last, now) < 30) return;
  const premises = parseJson<Row | null>(reg.premises, null);
  if (!premises) return;
  const monthStart = last;
  const account = gameHooks().companyAccount(playerId);
  if (!account) return;
  const payroll = monthlyPayroll(playerId, String(company.id));
  const staff = many("SELECT * FROM company_departments WHERE company_id = ?", company.id);
  const employees = staff.reduce((sum, d) => sum + Number(d.headcount), 0);
  const managers = staff.filter((d) => d.manager_name).length;
  const equipment = parseJson<{ name: string; value: number }[]>(reg.equipment, []);
  const capacity =
    Number(premises.capacity ?? 1) * (1 + Math.min(0.6, equipment.length * 0.06) + Number(reg.branches ?? 0) * 0.25);
  const staffFactor = 1 + Math.min(0.5, employees * 0.04) + managers * 0.05;
  const footfall = LOCATION_FOOTFALL[String(reg.operating_location ?? reg.registered_address)] ?? 1;
  const reputationFactor = 0.6 + Number(company.reputation) / 100;
  // A small seasonal movement keeps the statements from looking copied.
  const season = 0.94 + ((new Date(now).getUTCMonth() * 7) % 13) / 100;
  const revenue = Math.round(baseRevenue(reg) * capacity * staffFactor * footfall * reputationFactor * season);
  const rent = Number(premises.monthlyRent ?? 0);
  const utilities = Math.round(revenue * 0.08);
  const compliance = Math.round(revenue * 0.04);
  const interest = Math.round(Number(company.debt) * 0.02);
  const costs = payroll + rent + utilities + compliance + interest;
  const taxable = Math.max(0, revenue - costs);
  const tax = Math.round(taxable * Number(reg.tax_rate ?? 0.075));
  const otherExpenses = rent + utilities + compliance + interest;
  const net = revenue - payroll - otherExpenses - tax;
  const customers = Math.round(35 + capacity * 130 * footfall);
  const periodFrom = monthStart;
  const periodTo = now;
  gameHooks().post(playerId, account, revenue, "business_revenue", `Trading revenue - ${String(reg.name)}`, periodTo);
  if (payroll > 0) gameHooks().post(playerId, account, -payroll, "business_payroll", `Staff payroll - ${String(reg.name)}`, periodTo);
  if (otherExpenses > 0) {
    gameHooks().post(playerId, account, -otherExpenses, "business_expenses", `Rent, utilities, compliance and interest - ${String(reg.name)}`, periodTo);
  }
  if (tax > 0) gameHooks().post(playerId, account, -tax, "business_tax", `Company tax (simulated) - ${String(reg.name)}`, periodTo);
  const statementId = randomUUID();
  run(
    `INSERT INTO business_statements
      (id, player_id, company_id, period_from, period_to, revenue, payroll, rent, taxes, other_expenses, net, customers, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    statementId,
    playerId,
    company.id,
    periodFrom,
    periodTo,
    revenue,
    payroll,
    rent,
    tax,
    otherExpenses,
    net,
    customers,
    periodTo,
  );
  const cash = gameHooks().balance(playerId, account);
  const valuation = Math.max(0, Math.round(cash + Math.max(0, net) * 12));
  run(
    `UPDATE companies SET cash = ?, valuation = ?, monthly_revenue = ?, monthly_expenses = ?,
       reputation = MAX(0, MIN(100, reputation + ?)), status = ? WHERE id = ?`,
    cash,
    valuation,
    revenue,
    payroll + otherExpenses + tax,
    net > 0 ? 1 : -2,
    cash < 0 ? "distressed" : String(company.status),
    company.id,
  );
  run(
    `UPDATE business_registrations SET monthly_revenue = ?, monthly_expenses = ?, customers = ?,
       employees = ?, last_cycle_at = ? WHERE id = ?`,
    revenue,
    payroll + otherExpenses + tax,
    customers,
    employees,
    periodTo,
    reg.id,
  );
  gameHooks().recordEvent(
    playerId,
    "business.statement",
    { statementId, revenue, net, tax, payroll },
    "simulation",
  );
  gameHooks().notify(
    playerId,
    "mail",
    `Monthly statement - ${String(reg.name)}`,
    `Revenue ₦${revenue.toLocaleString("en-NG")}. Payroll ₦${payroll.toLocaleString("en-NG")}. Rent and other costs ₦${otherExpenses.toLocaleString("en-NG")}. Tax ₦${tax.toLocaleString("en-NG")} (simulated). Net ₦${net.toLocaleString("en-NG")}.`,
    null,
    {
      sender: "Business accounts",
      action: "/business",
      attachment: { label: "Monthly statement", kind: "statement", ref: statementId },
      priority: "normal",
    },
  );
  if (net < 0 && cash < 0) {
    // A second bad month closes the business. The player keeps the debt record.
    if (String(company.status) === "distressed") {
      run("UPDATE companies SET status = 'failed' WHERE id = ?", company.id);
      run("UPDATE business_registrations SET status = 'closed', closed_at = ? WHERE id = ?", now, reg.id);
      gameHooks().notify(
        playerId,
        "mail",
        `${String(reg.name)} has failed`,
        `Two loss-making months left the business account in deficit. Trading stopped. The company debts stay on the record.`,
        null,
        { sender: "Business registry", action: "/business", priority: "high" },
      );
    } else {
      run("UPDATE companies SET status = 'distressed' WHERE id = ?", company.id);
      gameHooks().notify(
        playerId,
        "mail",
        `${String(reg.name)} is in trouble`,
        `The business made a loss and the account is in deficit. One more loss-making month will close it.`,
        null,
        { sender: "Business accounts", action: "/business", priority: "high" },
      );
    }
  }
}

function requireOperatingBusiness(playerId: string) {
  const reg = registrationRow(playerId);
  if (!reg) throw new RuleError("You do not own a business.");
  if (String(reg.status) !== "operating") throw new RuleError("The business is not open yet.");
  const company = companyFor(playerId);
  const account = gameHooks().companyAccount(playerId);
  if (!company || !account) throw new RuleError("The business has no operating account.", 500);
  return { reg, company, account };
}

const GROWTH = {
  branch: 350_000,
  equipment: 250_000,
  audit: 80_000,
  inspection: 0,
};

/** Growth, financing, staffing, compliance and sale. */
export function businessAction(playerId: string, action: unknown, payload: Record<string, unknown> = {}) {
  const now = nowFor(playerId);
  const kind = typeof action === "string" ? action : "";
  const { reg, company, account } = requireOperatingBusiness(playerId);
  const name = String(reg.name);
  switch (kind) {
    case "expand-branch": {
      const cost = GROWTH.branch * (Number(reg.branches ?? 0) + 1);
      if (gameHooks().balance(playerId, account) < cost) throw new RuleError(`A new branch needs ₦${cost.toLocaleString("en-NG")} from the business account.`);
      gameHooks().post(playerId, account, -cost, "business_expansion", `New branch - ${name}`, now);
      run("UPDATE business_registrations SET branches = branches + 1 WHERE id = ?", reg.id);
      run("UPDATE companies SET cash = ?, valuation = valuation + ? WHERE id = ?", gameHooks().balance(playerId, account), Math.round(cost * 1.2), company.id);
      gameHooks().recordEvent(playerId, "business.branch", { registrationId: reg.id, cost }, "player_action");
      gameHooks().notify(playerId, "mail", `New branch - ${name}`, `A second trading point opened. Cost ₦${cost.toLocaleString("en-NG")}.`, null, { sender: "Business operations", action: "/business" });
      return { message: `Branch opened. Cost ₦${cost.toLocaleString("en-NG")}.` };
    }
    case "buy-equipment": {
      const label = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim().slice(0, 40) : "Equipment";
      if (gameHooks().balance(playerId, account) < GROWTH.equipment) throw new RuleError(`Equipment needs ₦${GROWTH.equipment.toLocaleString("en-NG")} from the business account.`);
      gameHooks().post(playerId, account, -GROWTH.equipment, "business_equipment", `${label} - ${name}`, now);
      const equipment = parseJson<{ name: string; value: number }[]>(reg.equipment, []);
      equipment.push({ name: label, value: GROWTH.equipment });
      run("UPDATE business_registrations SET equipment = ? WHERE id = ?", JSON.stringify(equipment), reg.id);
      run("UPDATE companies SET cash = ? WHERE id = ?", gameHooks().balance(playerId, account), company.id);
      gameHooks().recordEvent(playerId, "business.equipment", { registrationId: reg.id, label, cost: GROWTH.equipment }, "player_action");
      return { message: `${label} bought for ₦${GROWTH.equipment.toLocaleString("en-NG")}. Capacity rises.` };
    }
    case "hire": {
      const deptName = typeof payload.department === "string" ? payload.department : "";
      const dept = one("SELECT * FROM company_departments WHERE company_id = ? AND name = ?", company.id, deptName);
      if (!dept) throw new RuleError("Choose a department to hire into.");
      const approved = Number(company.hiring_approved ?? 0);
      const fee = approved > 0 ? 0 : 40_000;
      if (gameHooks().balance(playerId, account) < fee) throw new RuleError("The business account cannot cover the hiring fee.");
      if (fee) gameHooks().post(playerId, account, -fee, "hiring_fee", `Hiring fee - ${deptName}`, now);
      if (approved > 0) run("UPDATE companies SET hiring_approved = hiring_approved - 1 WHERE id = ?", company.id);
      run("UPDATE company_departments SET headcount = headcount + 1 WHERE id = ?", dept.id);
      run("UPDATE companies SET employees = employees + 1, cash = ? WHERE id = ?", gameHooks().balance(playerId, account), company.id);
      run("UPDATE business_registrations SET employees = employees + 1 WHERE id = ?", reg.id);
      gameHooks().recordEvent(playerId, "company.hire", { companyId: company.id, department: deptName, approved: approved > 0 }, "player_action");
      gameHooks().notify(playerId, "business", `New hire - ${deptName}`, `One person joined ${deptName}. Salary ₦${Number(dept.salary).toLocaleString("en-NG")} a month.${approved > 0 ? " The board had approved this recruitment." : ""}`, null, { sender: "Human resources", action: "/business" });
      return { message: `Hired one person in ${deptName}.` };
    }
    case "dismiss": {
      const deptName = typeof payload.department === "string" ? payload.department : "";
      const dept = one("SELECT * FROM company_departments WHERE company_id = ? AND name = ?", company.id, deptName);
      if (!dept) throw new RuleError("Choose a department.");
      if (Number(dept.headcount) <= 0) throw new RuleError("That department has no staff to release.");
      const severance = Math.round(Number(dept.salary) * 0.3);
      if (gameHooks().balance(playerId, account) < severance) throw new RuleError(`Severance of ₦${severance.toLocaleString("en-NG")} is due first. Fund the business account.`);
      gameHooks().post(playerId, account, -severance, "severance", `Severance - ${deptName}`, now);
      run("UPDATE company_departments SET headcount = headcount - 1 WHERE id = ?", dept.id);
      run("UPDATE companies SET employees = MAX(0, employees - 1), cash = MAX(0, ?), reputation = MAX(0, reputation - 1) WHERE id = ?", gameHooks().balance(playerId, account), company.id);
      gameHooks().recordEvent(playerId, "company.dismiss", { companyId: company.id, department: deptName, severance }, "player_action");
      return { message: `One person left ${deptName}. Severance ₦${severance.toLocaleString("en-NG")} paid.` };
    }
    case "promote-manager": {
      const deptName = typeof payload.department === "string" ? payload.department : "";
      const nameInput = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim().slice(0, 40) : null;
      const dept = one("SELECT * FROM company_departments WHERE company_id = ? AND name = ?", company.id, deptName);
      if (!dept) throw new RuleError("Choose a department.");
      if (Number(dept.headcount) <= 0) throw new RuleError("Hire staff before you promote a manager.");
      if (dept.manager_name) throw new RuleError("That department already has a manager.");
      run("UPDATE company_departments SET manager_name = ?, salary = ? WHERE id = ?", nameInput ?? "Department manager", Math.round(Number(dept.salary) * 1.15), dept.id);
      run("UPDATE companies SET reputation = MIN(100, reputation + 1) WHERE id = ?", company.id);
      gameHooks().recordEvent(playerId, "company.manager", { companyId: company.id, department: deptName }, "player_action");
      gameHooks().notify(playerId, "business", `Manager appointed - ${deptName}`, `${nameInput ?? "A senior staff member"} now leads ${deptName}. Productivity rises.`, null, { sender: "Human resources", action: "/business" });
      return { message: `${deptName} has a manager now.` };
    }
    case "business-loan": {
      const amount = Math.max(100_000, Math.min(5_000_000, Math.round(Number(payload.amount ?? 0))));
      if (!Number.isFinite(amount)) throw new RuleError("Enter a loan amount.");
      const revenue = Number(company.monthly_revenue ?? 0);
      if (amount > Math.max(500_000, revenue * 3)) throw new RuleError("The bank will not lend more than three months of revenue.");
      gameHooks().post(playerId, account, amount, "business_loan", `Business loan - ${name}`, now);
      run("UPDATE companies SET debt = debt + ?, cash = ? WHERE id = ?", amount, gameHooks().balance(playerId, account), company.id);
      gameHooks().recordEvent(playerId, "business.loan", { companyId: company.id, amount }, "player_action");
      gameHooks().notify(playerId, "mail", `Business loan approved - ${name}`, `₦${amount.toLocaleString("en-NG")} entered the business account. Interest is charged in each monthly statement.`, null, { sender: "Lekota Commercial Bank", action: "/business", attachment: { label: "Loan agreement", kind: "agreement", ref: `loan-${company.id}` }, priority: "high" });
      return { message: `Business loan of ₦${amount.toLocaleString("en-NG")} received.` };
    }
    case "bring-investor": {
      const valuation = Math.max(500_000, Number(company.valuation ?? 0));
      const amount = Math.round(valuation * 0.25);
      const investor = "Lagos Growth Partners";
      gameHooks().post(playerId, account, amount, "business_investment", `Investor injection - ${investor}`, now);
      run("UPDATE companies SET cash = ?, valuation = ?, debt = debt WHERE id = ?", gameHooks().balance(playerId, account), Math.round(valuation * 1.15), company.id);
      const playerShare = one("SELECT * FROM shareholdings WHERE company_id = ? AND shareholder_id = ?", company.id, playerId);
      if (playerShare) {
        run("UPDATE shareholdings SET pct = MAX(1, pct - 15), voting_rights = MAX(1, voting_rights - 15) WHERE id = ?", playerShare.id);
        run(
          `INSERT INTO shareholdings (id, company_id, shareholder_id, share_class, quantity, pct, voting_rights)
           VALUES (?, ?, ?, 'ordinary', 150, 15, 15)`,
          randomUUID(),
          company.id,
          investor,
        );
      }
      gameHooks().recordEvent(playerId, "business.investment", { companyId: company.id, amount, investor }, "player_action");
      gameHooks().notify(playerId, "mail", `${investor} invests in ${name}`, `₦${amount.toLocaleString("en-NG")} for 15% of the company. Your share is now ${Math.max(1, Number(playerShare?.pct ?? 100) - 15)}%.`, null, { sender: investor, action: "/business", attachment: { label: "Investment agreement", kind: "agreement", ref: `investment-${company.id}` }, priority: "high" });
      return { message: `${investor} put ₦${amount.toLocaleString("en-NG")} into the business for 15%.` };
    }
    case "audit": {
      if (gameHooks().balance(playerId, account) < GROWTH.audit) throw new RuleError(`The audit costs ₦${GROWTH.audit.toLocaleString("en-NG")}.`);
      gameHooks().post(playerId, account, -GROWTH.audit, "business_audit", `External audit - ${name}`, now);
      const good = String(reg.status) === "operating" && Number(company.cash) >= 0;
      run("UPDATE companies SET reputation = MAX(0, MIN(100, reputation + ?)), cash = ? WHERE id = ?", good ? 2 : -2, gameHooks().balance(playerId, account), company.id);
      gameHooks().recordEvent(playerId, "business.audit", { companyId: company.id, good }, "player_action");
      gameHooks().notify(playerId, "mail", `Audit report - ${name}`, good ? "The auditor found clean books and filed a positive report." : "The auditor raised concerns about the accounts. Fix the cash position.", null, { sender: "External auditor", action: "/business", attachment: { label: "Audit report", kind: "report", ref: `audit-${company.id}-${Date.now()}` } });
      return { message: good ? "Audit passed. Reputation rose." : "Audit found problems. Reputation fell." };
    }
    case "inspection": {
      const licenceList = parseJson<{ status: string }[]>(reg.licences, []);
      const complete = licenceList.length > 0 && licenceList.every((l) => l.status === "paid");
      if (!complete) {
        const fine = 250_000;
        run("UPDATE companies SET debt = debt + ?, reputation = MAX(0, reputation - 4) WHERE id = ?", fine, company.id);
        gameHooks().notify(playerId, "mail", `Inspection failed - ${name}`, `A regulator found missing permissions and issued a ₦${fine.toLocaleString("en-NG")} penalty.`, null, { sender: "Sector regulator", action: "/business", priority: "high" });
        return { message: "Inspection failed. A fine was added to the company debt." };
      }
      run("UPDATE companies SET reputation = MIN(100, reputation + 2) WHERE id = ?", company.id);
      gameHooks().notify(playerId, "mail", `Inspection passed - ${name}`, "The regulator checked the licences and premises. No issues were found.", null, { sender: "Sector regulator", action: "/business", attachment: { label: "Inspection certificate", kind: "certificate", ref: `inspection-${company.id}-${Date.now()}` } });
      return { message: "Inspection passed." };
    }
    case "dividend": {
      const cash = gameHooks().balance(playerId, account);
      const reserve = monthlyPayroll(playerId, String(company.id)) + 300_000;
      const available = Math.max(0, cash - reserve);
      if (available < 100_000) throw new RuleError("The business must keep enough cash for payroll. No dividend is available.");
      const payout = Math.round(available * 0.5);
      gameHooks().post(playerId, account, -payout, "dividend", `Dividend - ${name}`, now);
      gameHooks().post(playerId, personalAccount(playerId), payout, "dividend", `Dividend from ${name}`, now);
      run("UPDATE companies SET cash = ?, valuation = MAX(0, valuation - ?) WHERE id = ?", gameHooks().balance(playerId, account), payout, company.id);
      gameHooks().recordEvent(playerId, "business.dividend", { companyId: company.id, payout }, "player_action");
      gameHooks().notify(playerId, "bank", `Dividend paid - ${name}`, `₦${payout.toLocaleString("en-NG")} moved from the business account to your wallet.`, null, { sender: "Business accounts", action: "/phone/bank", priority: "high" });
      return { message: `Dividend of ₦${payout.toLocaleString("en-NG")} paid to your wallet.` };
    }
    case "sell-business": {
      const valuation = Number(company.valuation ?? 0);
      const cash = gameHooks().balance(playerId, account);
      const salePrice = Math.max(0, Math.round((valuation * 0.75 + cash * 0.9) - Number(company.debt ?? 0)));
      if (salePrice <= 0) throw new RuleError("No buyer will take a business with more debt than value.");
      gameHooks().post(playerId, personalAccount(playerId), salePrice, "business_sale", `Sale of ${name}`, now);
      run("UPDATE companies SET status = 'sold', player_owned = 0, valuation = 0 WHERE id = ?", company.id);
      run("UPDATE business_registrations SET status = 'sold', closed_at = ?, sale_price = ? WHERE id = ?", now, salePrice, reg.id);
      gameHooks().recordEvent(playerId, "business.sold", { companyId: company.id, salePrice }, "player_action");
      gameHooks().notify(playerId, "mail", `${name} is sold`, `The buyer paid ₦${salePrice.toLocaleString("en-NG")} after debts. The business is closed and the company record is marked sold.`, null, { sender: "Business registry", action: "/business", attachment: { label: "Sale transfer", kind: "agreement", ref: `sale-${company.id}` }, priority: "high" });
      return { message: `${name} sold for ₦${salePrice.toLocaleString("en-NG")}.` };
    }
    default:
      throw new RuleError("Unknown business action.", 404);
  }
}

/** Companies that employ the player can also run board meetings. */
export function employedCompany(playerId: string) {
  return one(
    `SELECT c.* FROM employments e JOIN companies c ON c.id = e.company_id
     WHERE e.person_id = ? AND e.person_kind = 'player' AND e.status IN ('active','probation')
     ORDER BY e.start_date DESC LIMIT 1`,
    playerId,
  );
}

// ---------------------------------------------------------------------------
// Businesses bought from the market. A bought business pays a monthly profit
// into the wallet. The player can run it in person (full profit, one shift a
// month) or hire a manager (passive, manager salary each month).
// ---------------------------------------------------------------------------

export interface BoughtBusinessListing {
  id: string;
  name: string;
  category: string;
  locationId: string;
  blurb: string;
  price: number;
  monthlyRevenue: number;
  monthlyCost: number;
  managerSalary: number;
}

const BOUGHT_BUSINESS_LISTINGS: BoughtBusinessListing[] = [
  {
    id: "biz-laundry",
    name: "Laundry and dry cleaning, New Market Gardens",
    category: "Laundry",
    locationId: "new-market-gardens",
    blurb: "A small laundry with steady neighbourhood custom.",
    price: 1_500_000,
    monthlyRevenue: 430_000,
    monthlyCost: 310_000,
    managerSalary: 80_000,
  },
  {
    id: "biz-corner-shop",
    name: "Corner shop, Market Row",
    category: "Retail",
    locationId: "market-row",
    blurb: "A busy street shop selling daily goods.",
    price: 1_800_000,
    monthlyRevenue: 520_000,
    monthlyCost: 390_000,
    managerSalary: 90_000,
  },
  {
    id: "biz-cyber-cafe",
    name: "Cyber cafe, Civic Square",
    category: "Technology",
    locationId: "civic-square",
    blurb: "Printing, browsing and passport photos for office workers.",
    price: 2_100_000,
    monthlyRevenue: 600_000,
    monthlyCost: 430_000,
    managerSalary: 100_000,
  },
  {
    id: "biz-salon",
    name: "Palm Grove hair salon",
    category: "Beauty",
    locationId: "palm-grove-estate",
    blurb: "A salon with a regular client list and weekend queues.",
    price: 2_600_000,
    monthlyRevenue: 700_000,
    monthlyCost: 520_000,
    managerSalary: 120_000,
  },
  {
    id: "biz-kitchen",
    name: "Mama Put kitchen, Market Row",
    category: "Food",
    locationId: "market-row",
    blurb: "Cooked meals for the lunch crowd. High sales, high food cost.",
    price: 3_200_000,
    monthlyRevenue: 950_000,
    monthlyCost: 720_000,
    managerSalary: 150_000,
  },
  {
    id: "biz-pharmacy",
    name: "Community pharmacy, Unity Park",
    category: "Health",
    locationId: "unity-park",
    blurb: "A licensed pharmacy with steady repeat customers.",
    price: 4_200_000,
    monthlyRevenue: 1_150_000,
    monthlyCost: 860_000,
    managerSalary: 180_000,
  },
  {
    id: "biz-depot",
    name: "Mini logistics depot, Foundry Belt",
    category: "Logistics",
    locationId: "foundry-belt",
    blurb: "Two vans and a small warehouse on a supply route.",
    price: 5_500_000,
    monthlyRevenue: 1_500_000,
    monthlyCost: 1_150_000,
    managerSalary: 220_000,
  },
];

const BOUGHT_MANAGERS = [
  "Ngozi Balogun",
  "Tunde Adeyemi",
  "Sadiq Bello",
  "Amara Obi",
  "Femi Ogunleye",
  "Hauwa Lawal",
  "Chidi Nwosu",
  "Bisi Adeleke",
];

function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Staff promised to active contracts and to staffed bought businesses, by department. */
export function committedCompanyStaff(companyId: string): Map<string, number> {
  const map = new Map<string, number>();
  const add = (department: string, heads: number) => {
    if (department) map.set(department, (map.get(department) ?? 0) + heads);
  };
  for (const row of many("SELECT requirements FROM company_projects WHERE company_id = ? AND status = 'active'", companyId)) {
    for (const req of parseStaffRequirements(row.requirements)) add(req.department, req.heads);
  }
  const owner = one(
    `SELECT s.shareholder_id FROM shareholdings s JOIN companies c ON c.id = s.company_id
     WHERE c.id = ? AND c.player_owned = 1 ORDER BY s.rowid LIMIT 1`,
    companyId,
  );
  if (owner) {
    for (const row of many(
      "SELECT staff_department FROM acquired_businesses WHERE player_id = ? AND mode = 'staff' AND status = 'operating'",
      owner.shareholder_id,
    )) {
      add(String(row.staff_department ?? ""), 1);
    }
  }
  return map;
}

/** Departments with staff that no contract and no bought business has claimed yet. */
export function freeCompanyStaff(playerId: string): { department: string; free: number }[] {
  const company = one(
    `SELECT c.id FROM companies c JOIN shareholdings s ON s.company_id = c.id
     WHERE s.shareholder_id = ? AND c.player_owned = 1 AND c.status != 'sold'
     ORDER BY c.rowid LIMIT 1`,
    playerId,
  );
  if (!company) return [];
  const committed = committedCompanyStaff(String(company.id));
  return many("SELECT name, headcount FROM company_departments WHERE company_id = ? ORDER BY name", company.id)
    .map((row) => ({
      department: String(row.name),
      free: Math.max(0, Number(row.headcount) - (committed.get(String(row.name)) ?? 0)),
    }))
    .filter((row) => row.free > 0);
}

function staffCompany(playerId: string): Row | undefined {
  return one(
    `SELECT c.id, c.name FROM companies c JOIN shareholdings s ON s.company_id = c.id
     WHERE s.shareholder_id = ? AND c.player_owned = 1 AND c.status != 'sold'
     ORDER BY c.rowid LIMIT 1`,
    playerId,
  );
}

/**
 * A bought business pays full profit when the owner worked a shift this month
 * or when hired staff from the personal company cover the shift.
 */
function workedThisPeriod(row: Row): boolean {
  if (String(row.mode) === "staff") return true;
  if (String(row.mode) === "manager") return false;
  if (!row.last_worked_at) return false;
  const since = Date.parse(String(row.last_paid_at ?? row.acquired_at));
  return Number.isFinite(since) && Date.parse(String(row.last_worked_at)) >= since;
}

export function boughtBusinessesOverview(playerId: string) {
  const rows = many(
    "SELECT * FROM acquired_businesses WHERE player_id = ? AND status = 'operating' ORDER BY acquired_at DESC",
    playerId,
  );
  const ownedIds = new Set(rows.map((r) => String(r.listing_id)));
  const listings = BOUGHT_BUSINESS_LISTINGS.map((l) => {
    const monthlyProfit = l.monthlyRevenue - l.monthlyCost;
    return {
      ...l,
      monthlyProfit,
      managerProfit: monthlyProfit - l.managerSalary,
      owned: ownedIds.has(l.id),
    };
  });
  const owned = rows.map((row) => {
    const revenue = Number(row.monthly_revenue);
    const cost = Number(row.monthly_cost);
    const salary = Number(row.manager_salary);
    const ownerProfit = Math.round(revenue - cost);
    const managerProfit = Math.round(revenue - cost - salary);
    const isManager = String(row.mode) === "manager";
    const isStaff = String(row.mode) === "staff";
    return {
      ...row,
      staff_department: row.staff_department ?? null,
      ownerProfit,
      managerProfit,
      monthlyProfit: isManager ? managerProfit : ownerProfit,
      workedThisPeriod: workedThisPeriod(row),
      coveredByStaff: isStaff,
    };
  });
  return {
    listings,
    owned,
    companyName: staffCompany(playerId)?.name ? String(staffCompany(playerId)!.name) : null,
    staffFree: freeCompanyStaff(playerId),
    totalIncome: Math.round(rows.reduce((sum, r) => sum + Number(r.total_income ?? 0), 0)),
    monthlyProfit: Math.round(owned.reduce((sum, r) => sum + Number(r.monthlyProfit ?? 0), 0)),
  };
}

export function buyBoughtBusiness(playerId: string, listingId: unknown) {
  const listing = typeof listingId === "string" ? BOUGHT_BUSINESS_LISTINGS.find((l) => l.id === listingId) : undefined;
  if (!listing) throw new RuleError("That business is not for sale.", 404);
  const existing = one(
    "SELECT id FROM acquired_businesses WHERE player_id = ? AND listing_id = ? AND status = 'operating'",
    playerId,
    listing.id,
  );
  if (existing) throw new RuleError("You already own this business.");
  const wallet = personalAccount(playerId);
  const balance = gameHooks().balance(playerId, wallet);
  if (balance < listing.price) {
    throw new RuleError(
      `You need ₦${listing.price.toLocaleString("en-NG")} to buy ${listing.name}. Your wallet has ₦${balance.toLocaleString("en-NG")}.`,
    );
  }
  const now = nowFor(playerId);
  gameHooks().post(playerId, wallet, -listing.price, "business_purchase", `Bought business - ${listing.name}`, now);
  const id = randomUUID();
  run(
    `INSERT INTO acquired_businesses
       (id, player_id, listing_id, name, category, location_id, price, monthly_revenue, monthly_cost, mode, manager_salary, status, acquired_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'owner', ?, 'operating', ?)`,
    id,
    playerId,
    listing.id,
    listing.name,
    listing.category,
    listing.locationId,
    listing.price,
    listing.monthlyRevenue,
    listing.monthlyCost,
    listing.managerSalary,
    now,
  );
  gameHooks().recordEvent(playerId, "business.bought", { acquiredBusinessId: id, listingId: listing.id, price: listing.price }, "player_action");
  gameHooks().notify(
    playerId,
    "business",
    `Business bought - ${listing.name}`,
    `₦${listing.price.toLocaleString("en-NG")} paid from your wallet. You run it yourself for now. Work one shift a month for full profit, or hire a manager so it runs without you.`,
    null,
    { sender: "Business broker", action: "/phone/mybusiness", priority: "high" },
  );
  return { message: `${listing.name} is yours. You run it yourself for now.` };
}

export function setBoughtBusinessMode(playerId: string, businessId: unknown, mode: unknown) {
  if (typeof businessId !== "string") throw new RuleError("Choose a business.");
  if (mode !== "owner" && mode !== "manager" && mode !== "staff") throw new RuleError("Choose how to run this business.");
  const row = one(
    "SELECT * FROM acquired_businesses WHERE id = ? AND player_id = ? AND status = 'operating'",
    businessId,
    playerId,
  );
  if (!row) throw new RuleError("Business not found.", 404);
  if (String(row.mode) === mode) {
    return {
      message:
        mode === "manager"
          ? "A manager already runs this business."
          : mode === "staff"
            ? "Your hired staff already cover this business."
            : "You already run this business yourself.",
    };
  }
  const now = nowFor(playerId);
  const name = String(row.name);
  if (mode === "staff") {
    const company = staffCompany(playerId);
    if (!company) {
      throw new RuleError("Register a company first. Its hired staff can cover the shift at your bought business.", 400);
    }
    const free = freeCompanyStaff(playerId);
    const chosen =
      free
        .filter((s) => s.department !== "Secretary")
        .sort((a, b) => b.free - a.free)[0] ?? free[0];
    if (!chosen) {
      throw new RuleError(
        "Your company has no free staff. Hire staff, or finish a contract to free them up.",
        400,
      );
    }
    run(
      "UPDATE acquired_businesses SET mode = 'staff', staff_department = ?, manager_name = NULL, last_worked_at = NULL WHERE id = ?",
      chosen.department,
      row.id,
    );
    gameHooks().recordEvent(
      playerId,
      "bought_business.staff",
      { acquiredBusinessId: row.id, department: chosen.department },
      "player_action",
    );
    gameHooks().notify(
      playerId,
      "business",
      `Staff cover set - ${name}`,
      `One ${chosen.department} staff member from ${String(company.name)} now covers the monthly shift at ${name}. You get the full profit without working there.`,
      null,
      { sender: "Business broker", action: "/phone/mybusiness" },
    );
    return {
      message: `${chosen.department} staff from ${String(company.name)} now cover the shift at ${name}. Full profit is unlocked.`,
    };
  }
  if (mode === "manager") {
    const fee = Number(row.manager_salary);
    const wallet = personalAccount(playerId);
    const balance = gameHooks().balance(playerId, wallet);
    if (balance < fee) {
      throw new RuleError(
        `Hiring a manager costs ₦${fee.toLocaleString("en-NG")} for the first month. Your wallet has ₦${balance.toLocaleString("en-NG")}.`,
      );
    }
    gameHooks().post(playerId, wallet, -fee, "business_manager_fee", `Manager hire - ${name}`, now);
    const managerName = BOUGHT_MANAGERS[hashText(String(row.id)) % BOUGHT_MANAGERS.length];
    run(
      "UPDATE acquired_businesses SET mode = 'manager', manager_name = ?, manager_fee = manager_fee + ?, staff_department = NULL, last_worked_at = NULL WHERE id = ?",
      managerName,
      fee,
      row.id,
    );
    gameHooks().recordEvent(playerId, "bought_business.manager", { acquiredBusinessId: row.id, fee, managerName }, "player_action");
    gameHooks().notify(
      playerId,
      "business",
      `Manager hired - ${name}`,
      `${managerName} now runs ${name}. Salary ₦${fee.toLocaleString("en-NG")} a month is paid from the profit. You do no work there.`,
      null,
      { sender: "Business broker", action: "/phone/mybusiness" },
    );
    return { message: `${managerName} now manages ${name}. The business runs without you.` };
  }
  run("UPDATE acquired_businesses SET mode = 'owner', manager_name = NULL, staff_department = NULL, last_worked_at = NULL WHERE id = ?", row.id);
  gameHooks().recordEvent(playerId, "bought_business.owner", { acquiredBusinessId: row.id }, "player_action");
  gameHooks().notify(
    playerId,
    "business",
    `You now run ${name}`,
    `The manager has left. Work one shift a month at ${name} to keep the full profit.`,
    null,
    { sender: "Business broker", action: "/phone/mybusiness" },
  );
  return { message: `You now run ${name} yourself. Work a shift each month for full profit.` };
}

export function workBoughtBusiness(playerId: string, businessId: unknown) {
  if (typeof businessId !== "string") throw new RuleError("Choose a business.");
  const row = one(
    "SELECT * FROM acquired_businesses WHERE id = ? AND player_id = ? AND status = 'operating'",
    businessId,
    playerId,
  );
  if (!row) throw new RuleError("Business not found.", 404);
  if (String(row.mode) === "manager") throw new RuleError("Your manager runs this business. You do not need to work there.");
  if (String(row.mode) === "staff") {
    return {
      message: `${String(row.staff_department ?? "Your")} staff already cover the shift at ${String(row.name)}. You do not need to work there.`,
    };
  }
  if (workedThisPeriod(row)) return { message: `You already worked at ${String(row.name)} this month.` };
  const start = nowFor(playerId);
  const workedAt = new Date(Date.parse(start) + 120 * 60_000).toISOString();
  run("UPDATE acquired_businesses SET last_worked_at = ? WHERE id = ?", workedAt, row.id);
  gameHooks().advanceMinutes(playerId, 120);
  gameHooks().recordEvent(playerId, "bought_business.worked", { acquiredBusinessId: row.id, minutes: 120 }, "player_action");
  return { message: `You worked 2 hours at ${String(row.name)}. This month's full profit is unlocked.` };
}

/** Pay each bought business once a game month, on the 5th. */
export function runBoughtBusinessCycle(playerId: string, accountId: string, now: string): void {
  const rows = many("SELECT * FROM acquired_businesses WHERE player_id = ? AND status = 'operating'", playerId);
  if (rows.length === 0) return;
  const month = now.slice(0, 7);
  for (const row of rows) {
    if (row.last_paid_at && String(row.last_paid_at).slice(0, 7) === month) continue;
    const revenue = Number(row.monthly_revenue);
    const cost = Number(row.monthly_cost);
    const grossNet = revenue - cost;
    const isManager = String(row.mode) === "manager";
    let pay: number;
    let note: string;
    const isStaff = String(row.mode) === "staff";
    if (isManager) {
      const salary = Number(row.manager_salary);
      pay = Math.max(0, Math.round(grossNet - salary));
      note = `${String(row.manager_name ?? "Your manager")} runs it. Profit after ₦${salary.toLocaleString("en-NG")} manager salary.`;
    } else if (isStaff) {
      pay = Math.max(0, Math.round(grossNet));
      note = `Your ${String(row.staff_department ?? "company")} staff covered this month's shift. Full profit is yours.`;
    } else if (workedThisPeriod(row)) {
      pay = Math.max(0, Math.round(grossNet));
      note = "You worked here this month, so the full profit is yours.";
    } else {
      pay = Math.max(0, Math.round(grossNet * 0.6));
      note = "You did not work here this month. A relief hand covered at extra cost, so you get 60%.";
    }
    if (pay > 0) {
      gameHooks().post(
        playerId,
        accountId,
        pay,
        "bought_business_income",
        `Bought business profit - ${String(row.name)}`,
        now,
        `bought-biz-${String(row.id)}-${month}`,
      );
    }
    run(
      "UPDATE acquired_businesses SET total_income = total_income + ?, total_months = total_months + 1, last_paid_at = ? WHERE id = ?",
      pay,
      now,
      row.id,
    );
    gameHooks().recordEvent(playerId, "bought_business.month", { acquiredBusinessId: row.id, pay, mode: row.mode }, "simulation");
    gameHooks().notify(
      playerId,
      "bank",
      `Bought business profit - ${String(row.name)}`,
      `₦${pay.toLocaleString("en-NG")} paid to your wallet from ${String(row.name)}. ${note}`,
      null,
      { sender: "Business accounts", action: "/phone/mybusiness" },
    );
  }
}

export { structureLabel };
