export type AttributeKey =
  | "intelligence"
  | "communication"
  | "leadership"
  | "negotiation"
  | "creativity"
  | "networking"
  | "discipline"
  | "professionalism";

export interface AttributeMeta {
  key: AttributeKey;
  label: string;
  effect: string;
}

export const ATTRIBUTES: AttributeMeta[] = [
  { key: "intelligence", label: "Intelligence", effect: "Analysis and complex problem-solving." },
  { key: "communication", label: "Communication", effect: "Presentations, interviews, hard conversations." },
  { key: "leadership", label: "Leadership", effect: "Teams, delegation and execution." },
  { key: "negotiation", label: "Negotiation", effect: "Salary, terms and conflict." },
  { key: "creativity", label: "Creativity", effect: "Products, marketing and alternatives." },
  { key: "networking", label: "Networking", effect: "Introductions and opportunity." },
  { key: "discipline", label: "Discipline", effect: "Deadlines and long-run consistency." },
  { key: "professionalism", label: "Professionalism", effect: "Trust and formal reputation." },
];

export interface PersonalityDef {
  id: string;
  name: string;
  blurb: string;
  bonuses: Partial<Record<AttributeKey, number>>;
}

export interface BackgroundDef {
  id: string;
  name: string;
  blurb: string;
  bonuses: Partial<Record<AttributeKey, number>>;
  network: number;
}

export interface PathDef {
  id: string;
  name: string;
  blurb: string;
  cash: number;
  objective: string;
}

export interface LocationAction {
  id: string;
  name: string;
  detail: string;
}

export interface DistrictDef {
  id: string;
  name: string;
  identity: string;
  primaryDestinations: string[];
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

export interface LocationHoursDef {
  weekday: string;
  weekend: string;
  holiday: string;
}

export interface CommunityDef {
  id: string;
  name: string;
  districtId: string;
  character: string;
  residential: boolean;
}

export interface LocationDef {
  id: string;
  name: string;
  district: string;
  districtId: string | null;
  communityId?: string | null;
  blurb: string;
  actions: LocationAction[];
}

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

export interface PlayerAsset {
  id: string;
  property_id: string;
  kind: string;
  name: string;
  price: number;
  value: number;
  monthly_income: number;
  monthly_upkeep: number;
  level: number;
  status: "owned" | "repossessed" | "sold" | string;
  acquired_at: string;
  note: string | null;
  divorce_half_paid?: number;
}

export interface GameConfig {
  city: string;
  currency: string;
  attributes: AttributeKey[];
  baseAttribute: number;
  allocationPoints: number;
  backgrounds: BackgroundDef[];
  personalities: PersonalityDef[];
  startPaths: PathDef[];
  locations: LocationDef[];
  districts?: DistrictDef[];
  communities?: CommunityDef[];
  neighbourhoods?: NeighbourhoodDef[];
  schools?: SchoolDef[];
  healthFacilities?: HealthFacilityDef[];
  religiousInstitutions?: ReligiousInstitutionDef[];
  sportFacilities?: SportFacilityDef[];
  civicInstitutions?: CivicInstitutionDef[];
  corporateLocations?: CorporateLocationDef[];
  parks?: PublicSpaceDef[];
  businesses?: BusinessDef[];
  businessCategories?: BusinessCategoryDef[];
  timeScale?: number;
  realHoursPerGameDay?: number;
  paydayDay?: number;
  energyStates?: { min: number; label: string }[];
  lifeStages?: { id: string; label: string; minAge: number }[];
  gateways?: GatewayDef[];
  transportRoutes?: TransportRouteDef[];
  properties?: PropertyDef[];
  locationHours?: Record<string, LocationHoursDef>;
  publicHolidays?: string[];
  aiAvailable?: boolean;
  aiModels?: { primary: string; fallbacks?: string[] };
}

export interface Player {
  id: string;
  displayName: string;
  createdAt: string;
  hasPassword?: boolean;
}

export interface SaveInfo {
  id: string;
  worldId: string;
  now: string;
  day: number;
  objective: string;
  version: number;
}

export interface Character {
  id: string;
  player_id: string;
  first_name: string;
  surname: string;
  preferred_name: string | null;
  age: number;
  background: string;
  personality: string;
  start_path: string;
  face: string;
  skin_tone: string;
  hair: string;
  attire: string;
  gender?: string | null;
  portrait_seed?: string | null;
  portrait_version?: number | null;
  intelligence: number;
  communication: number;
  leadership: number;
  negotiation: number;
  creativity: number;
  networking: number;
  discipline: number;
  professionalism: number;
  location_id: string;
  home_neighbourhood?: string;
  xp: number;
  energy?: number;
  food?: number;
  hydration?: number;
  hunger?: number;
  household_id?: string | null;
  cafeteria_meal_on?: string | null;
  hospital_until?: string | null;
  jail_until?: string | null;
  jail_reason?: string | null;
}

export interface Bill {
  id: string;
  kind: string;
  title: string;
  provider: string;
  amount: number;
  period: string;
  due_at: string;
  status: string;
  paid_at: string | null;
  note: string | null;
  overdue: boolean;
}

export interface PlayerSkill {
  skill: string;
  label: string;
  level: number;
  uses: number;
  lastUsedAt: string;
}

export interface WeatherDay {
  date: string;
  label: string;
  icon: string;
  high: number;
  low: number;
  rain: number;
}

export interface WeatherInfo {
  city: string;
  current: WeatherDay & { humidity: number };
  forecast: WeatherDay[];
  advisory: string;
}

export interface SportsFixture {
  id: string;
  date: string;
  kickoff: string;
  home: string;
  away: string;
  venue: string;
  score: string | null;
  ticket: number;
}

export interface SportsInfo {
  league: string;
  table: { name: string; played: number; won: number; drawn: number; lost: number; goals: number; points: number }[];
  fixtures: SportsFixture[];
  results: SportsFixture[];
}

export interface MarketQuote {
  ticker: string;
  name: string;
  price: number;
  change: number;
  changePct: number;
  sector: string;
  hq: string;
  employees: number;
  dividendYield: number;
  marketCap: number;
  volume: number;
  turnover: number;
  prevClose: number;
  dayHigh: number;
  dayLow: number;
  history: number[];
  ownership: { label: string; pct: number }[];
}

export interface Holding {
  id: string;
  ticker: string;
  name: string;
  quantity: number;
  avg_price: number;
  price: number;
  value: number;
  gain: number;
}

export interface JailInfo {
  active: boolean;
  until: string | null;
  reason: string | null;
  daysLeft: number;
}

export interface Account {
  id: string;
  player_id: string;
  label: string;
  kind: "personal" | "bank" | "company";
  currency: string;
  credit_limit: number;
  account_number?: string | null;
  balance: number;
}

export interface Employment {
  id: string;
  company_id: string;
  role: string;
  department: string;
  salary: number;
  start_date: string;
  status: string;
  performance: number;
  career_ladder?: string[];
  career_rung?: number;
  last_review_at: string | null;
  access_card: number;
  onboarding_completed_at: string | null;
  leave_until?: string | null;
  salary_deduction?: number;
  company_name: string;
  industry: string;
  company_reputation: number;
  company_location: string;
}

export interface Company {
  id: string;
  name: string;
  industry: string;
  status: string;
  valuation: number;
  cash: number;
  debt: number;
  reputation: number;
  headquarters: string;
  founded_year: number;
  employees: number;
  player_owned: number;
  category_id?: string | null;
  structure?: string | null;
  ownership?: string | null;
  registered_address?: string | null;
  operating_location?: string | null;
  licence_status?: string | null;
  hiring_approved?: number;
  monthly_revenue?: number;
  monthly_expenses?: number;
  stakeholders?: { id: string; shareholder_id: string; name: string; pct: number; share_class: string; voting_rights: number; position?: string }[];
}

export interface Relationship {
  id: string;
  npc_id: string;
  name: string;
  role: string;
  personality: string;
  bio: string;
  location_id: string;
  neighbourhood_id?: string;
  school_id?: string | null;
  education_level?: string | null;
  health_facility_id?: string | null;
  health_status?: string;
  religion?: string | null;
  religious_institution_id?: string | null;
  sport_facility_id?: string | null;
  sport_interest?: string | null;
  civic_institution_id?: string | null;
  corporate_location_id?: string | null;
  stage?: "stranger" | "acquaintance" | "familiar" | "close";
  last_npc_message_at?: string | null;
  rank: number;
  age?: number;
  birth_date?: string | null;
  life_stage?: string;
  life_stage_label?: string;
  gender?: string | null;
  gender_label?: string;
  stamina?: number;
  household_label?: string | null;
  deceased?: boolean;
  phone: string | null;
  account_number?: string;
  is_contact: boolean;
  extra?: boolean;
  can_talk: boolean;
  online?: boolean;
  busy?: boolean;
  online_label?: string;
  next_online?: string;
  current_location: string;
  current_activity?: string;
  knowledge_scope: string;
  company_id: string | null;
  company_name: string | null;
  trust: number;
  respect: number;
  loyalty: number;
  affection: number;
  fear: number;
  rivalry: number;
  influence: number;
  summary: string;
  updated_at: string;
  kind: string;
}

export interface Transaction {
  id: string;
  account_id: string;
  amount: number;
  currency: string;
  type: string;
  description: string;
  reference: string;
  timestamp: string;
  status: string;
}

export interface LedgerEntry extends Transaction {
  account_label: string;
  account_kind: string;
  balance_after: number;
}

export interface MonthlySpending {
  month: string;
  label: string;
  spent: number;
}

export interface CalendarEvent {
  id: string;
  type: string;
  title: string;
  detail: string;
  start_time: string;
  deadline: string | null;
  location_id: string | null;
  status: string;
  /** Chat action that booked this event, when it came from one. */
  source_id?: string | null;
  reminder_flags?: string | null;
}

export interface NotificationAttachment {
  label: string;
  kind: string;
  ref: string;
}

export interface Notification {
  id: string;
  app: string;
  title: string;
  body: string;
  event_id: string | null;
  read: number;
  created_at: string;
  sender?: string | null;
  attachment?: NotificationAttachment | null;
  action?: string | null;
  priority?: string;
  banner_at?: string | null;
  /** Extra repeats grouped into this notice. 1 repeat shows as ×2. */
  repeat_count?: number;
  /** Calendar entry behind a Calendar reminder. */
  calendar_event_id?: string | null;
}

export interface Post {
  id: string;
  author_name: string;
  author_role: string;
  author_npc_id?: string | null;
  body: string;
  source_event_id: string | null;
  likes: number;
  created_at: string;
  kind: string;
  liked: number;
}

export interface Vacancy {
  id: string;
  company_id: string;
  company_name: string;
  industry: string;
  company_reputation: number;
  title: string;
  department: string;
  salary_min: number;
  salary_max: number;
  requirements: string;
  location_id: string;
  level: number;
  status: string;
}

export interface InterviewOption {
  id: string;
  label: string;
}

export interface InterviewQuestion {
  id: string;
  prompt: string;
  options: InterviewOption[];
}

export interface Application {
  id: string;
  vacancy_id: string;
  vacancy_title: string;
  company_name: string;
  status: string;
  note: string;
  created_at: string;
  interview_at: string | null;
  interviewer_id: string | null;
  interviewer_name: string | null;
  interviewer_role: string | null;
  fit_score: number;
  offer_salary: number | null;
  offer_expires_at: string | null;
  negotiated: number;
  rejection_stage: string | null;
  updated_at: string | null;
  salary_min: number;
  salary_max: number;
  level: number;
  department: string;
  requirements: string;
  location_id: string;
  questions?: InterviewQuestion[];
}

export interface MessageMeta {
  provider?: "ai" | "scripted";
  intent?: string;
  fallback?: boolean;
  uncertainty?: string;
  kind?: string;
  proposedAction?: { type: string; label: string; id?: string; agreementId?: string } | null;
}

export interface NpcAction {
  id: string;
  npc_id: string;
  channel: "phone" | "face_to_face";
  kind: string;
  label: string;
  params: {
    actor?: "player" | "both";
    location_id?: string;
    location_name?: string;
    duration_minutes?: number | null;
    item?: string | null;
    quantity?: number;
    unit_price?: number | null;
    purchase_cost?: number;
    transfer_amount?: number;
    fare?: number;
    total_cost?: number;
    condition?: string | null;
    requires_trust?: number | null;
    record_kind?: "booking" | "meeting" | "contract" | null;
    record_title?: string | null;
    record_start_at?: string | null;
    record_minutes?: number | null;
  };
  created_at: string;
  initiator?: "player" | "npc";
  started_at?: string | null;
  completes_at?: string | null;
}

export interface ActionReceipt {
  id: string;
  npc_id: string;
  channel: string;
  label: string;
  receipt: string;
  created_at: string;
}

export interface ActionOutcome {
  ok: boolean;
  status: "done" | "duplicate" | "insufficient" | "refused" | "unavailable" | "in_progress";
  message: string;
  receipt: string | null;
  duplicate?: boolean;
  moved?: boolean;
  together?: boolean | null;
  locationId?: string;
  cost?: number;
  shortfall?: number;
  balance?: number;
  state: GameState;
}

export interface Message {
  id: string;
  npc_id: string;
  sender: "player" | "npc";
  body: string;
  created_at: string;
  meta: string | null;
  channel?: "phone" | "face_to_face";
  archived_at?: string;
}

export interface PendingReply {
  npc_id: string;
  channel?: "phone" | "face_to_face";
  count: number;
  since: string;
}

export interface RobberyInfo {
  lastAt: string | null;
  lastAmount: number;
  reportStatus: "none" | "pending" | "recovered" | "closed";
  reportAt: string | null;
  reportDueAt: string | null;
  reportPayout: number;
  insuranceUntil: string | null;
  insuranceActive: boolean;
  insurancePremium: number;
  insuranceDays: number;
  insuranceCoverPct: number;
  insurancePayout: number;
}

export interface PoliceCase {
  id: string;
  robberyAt: string;
  amount: number;
  status: "none" | "pending" | "recovered" | "closed";
  reportedAt: string | null;
  dueAt: string | null;
  payout: number;
  canReport: boolean;
  latest: boolean;
}

export interface WorldEvent {
  id: string;
  type: string;
  payload: string;
  source: string;
  created_at: string;
}

export interface WorkTask {
  id: string;
  employment_id: string;
  company_id: string;
  title: string;
  detail: string;
  department: string;
  difficulty: number;
  priority: "low" | "normal" | "high" | "urgent";
  estimate_minutes: number;
  status: "open" | "submitted" | "done" | "failed" | "rejected" | "missed" | "cancelled";
  due_at: string;
  created_at: string;
  completed_at: string | null;
  approach: string | null;
  score: number | null;
  task_type?: string;
  authority?: "self" | "senior" | "manager" | "boss" | "team";
  workflow?: { label: string; who: string }[];
  approver_id?: string | null;
  stage?: number;
  submitted_at?: string | null;
  decision_at?: string | null;
  decision?: string | null;
  rework_count?: number;
  work_mode?: "online" | "office";
  feedback?: string | null;
  score_breakdown?: { label: string; points: number }[];
}

export interface PerformanceReview {
  id: string;
  employment_id: string;
  score: number;
  outcome: string;
  note: string;
  created_at: string;
}

export interface Loan {
  id: string;
  player_id: string;
  amount: number;
  interest_rate: number;
  term_days: number;
  disbursed_at: string;
  due_at: string;
  status: "pending" | "active" | "overdue" | "repaid" | "rejected" | "defaulted" | string;
  repaid_at: string | null;
  review_at?: string | null;
  decision_note?: string | null;
  score?: number | null;
  salary_income?: number | null;
  penalty?: number;
  reminder_flags?: string | null;
  paid?: number;
  installment?: number | null;
  next_due_at?: string | null;
  outstanding?: number;
}

export interface NetWorth {
  cash: number;
  assets: number;
  debts: number;
  total: number;
}

export interface Shareholding {
  id: string;
  company_id: string;
  shareholder_id: string;
  share_class: string;
  quantity: number;
  pct: number;
  voting_rights: number;
}

export interface CompanyDepartment {
  id: string;
  company_id: string;
  name: string;
  headcount: number;
  salary: number;
}

export interface CompanyProject {
  id: string;
  company_id: string;
  name: string;
  department: string;
  cost: number;
  payout: number;
  status: string;
  started_at: string;
  ends_at: string;
  completed_at: string | null;
  result: string | null;
  requirements?: StaffRequirement[];
}

export interface StaffRequirement {
  department: string;
  heads: number;
}

export interface DealOffer {
  id: string;
  name: string;
  client: string;
  detail: string;
  workType: string;
  workTypeLabel: string;
  department: string;
  requirements: StaffRequirement[];
  cost: number;
  payout: number;
  profit: number;
  days: number;
  missing: StaffRequirement[];
}

export interface DealsInfo {
  offers: DealOffer[];
  refreshInDays: number;
  workType: string;
  workTypeLabel: string;
  ownType: boolean;
  totalJobs: number;
  openJobs: number;
  workTypes: { id: string; label: string }[];
}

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
  monthlyProfit: number;
  managerProfit: number;
  owned: boolean;
}

export interface BoughtBusiness {
  id: string;
  listing_id: string;
  name: string;
  category: string;
  location_id: string;
  price: number;
  monthly_revenue: number;
  monthly_cost: number;
  mode: "owner" | "manager" | "staff";
  staff_department: string | null;
  manager_name: string | null;
  manager_fee: number;
  manager_salary: number;
  last_worked_at: string | null;
  last_paid_at: string | null;
  total_income: number;
  total_months: number;
  status: string;
  acquired_at: string;
  ownerProfit: number;
  managerProfit: number;
  monthlyProfit: number;
  workedThisPeriod: boolean;
  coveredByStaff: boolean;
}

export interface BoughtBusinessesInfo {
  listings: BoughtBusinessListing[];
  owned: BoughtBusiness[];
  companyName: string | null;
  staffFree: { department: string; free: number }[];
  totalIncome: number;
  monthlyProfit: number;
}

export interface MealOption {
  id: string;
  name: string;
  price: number;
  nutrition?: number;
  hydration?: number;
  available: boolean;
}

export interface BusinessCategoryDef {
  id: string;
  label: string;
  industry: string;
  registrationFee: number;
  licenceFee: number;
  minCapital: number;
  documents: string[];
}

export interface PayrollInfo {
  payday: string;
  gross: number;
  deduction: number;
  net: number;
  company: string | null;
  role: string;
}

export interface GymMembershipInfo {
  id: string;
  gym_id: string;
  plan: string;
  programme: string;
  plan_label: string;
  programme_label: string;
  monthly_fee: number;
  status: "active" | "overdue" | "suspended" | "cancelled" | string;
  next_due_at: string;
  overdue_since: string | null;
  sessionsThisWeek: number;
  weeklySessions: number;
  maxGain: number;
  suspended: boolean;
}

export interface GymInfo {
  now: string;
  fitness: number;
  maxFitness: number;
  enrolmentFee: number;
  sessionMinutes: number;
  plans: { id: string; label: string; sessions: number; monthlyFee: number }[];
  programmes: { id: string; label: string; maxGain: number }[];
  membership: GymMembershipInfo | null;
  attendance: { gym_id: string; programme: string; minutes: number; gain: number; at: string }[];
  gyms: {
    id: string;
    name: string;
    locationId: string;
    district: string;
    address: string;
    openingHours: string;
    closingHours: string;
    trainers: string[];
    equipment: string[];
    staff: { id: string; name: string; role: string }[];
  }[];
}

export interface HousingListing {
  id: string;
  label: string;
  location_id: string;
  building: string;
  neighbourhood: string;
  band: string;
  category: string;
  bedrooms: number;
  monthly_rent: number;
  annual_rent: number;
  deposit: number;
  agency_fee: number;
  legal_fee: number;
  agreement_fee: number;
  service_charge: number;
  landlord: string;
  monthly_payment: number;
  purchase_price: number;
  mortgage: { down: number; principal: number; years: number; rate: number; monthly: number; total: number };
  lease: { months: number; advance_months: number; advance: number; penalty_pct: number };
}

export interface HousingInfo {
  now: string;
  pendingMoveIn: {
    householdId: string;
    label: string;
    locationId: string;
    building: string;
    mode: string;
    monthly_rent: number;
  } | null;
  home: {
    id: string;
    label: string;
    location_id: string;
    building: string;
    kind: string;
    tenancy: string | null;
    monthly_rent: number;
  } | null;
  tenancy: {
    id: string;
    mode: string;
    monthly_rent: number;
    annual_rent: number;
    deposit: number;
    service_charge: number;
    landlord: string | null;
    monthly_payment: boolean;
    started_at: string;
    ends_at: string | null;
    months_left: number | null;
    note: string | null;
  } | null;
  members: { id: string; name: string; age: number; role: string; relation: string }[];
  monthlyCharges: { service: number; security: number; waste: number; maintenance: number };
  listings: HousingListing[];
  chargesNote: string;
}

export interface FamilyInfo {
  now: string;
  married: boolean;
  single?: boolean;
  spouse?: { id: string; name: string; role: string; onLeave: boolean; balance: number; monthlyIncome: number } | null;
  kemi: { name: string; role: string; onLeave: boolean; balance: number; monthlyIncome: number };
  pregnancy: {
    id: string;
    stage: string;
    number: number;
    weeks: number | null;
    babies: number;
    dueAt: string | null;
    hospitalId: string | null;
    childId: string | null;
    namingPending: boolean;
    planAt: string | null;
  } | null;
  children: { id: string; name: string; gender: string; birth_date: string; life_stage: string; health_status: string }[];
  medicalBills: { id: string; title: string; amount: number; status: string; deadline_at: string; hoursLeft: number; note: string | null }[];
  upcoming: { id: string; type: string; hospital_id: string; scheduled_at: string }[];
}

export interface RomanceCandidateInfo {
  npc_id: string;
  name: string;
  role: string;
  age: number;
  stage: string;
  kind: string;
  trust: number;
  respect: number;
  affection: number;
  wish: number;
  isFriend: boolean;
  isKemi: boolean;
  canAskOut: boolean;
  askReason: string | null;
  canPropose: boolean;
  proposeReason: string | null;
  proposedByHer: boolean;
  canPlanWedding: boolean;
  weddingAt: string | null;
  weddingVenue: string | null;
  datingDays: number;
  missedDays: number;
  availability: string;
  partnerName: string | null;
  partnerStatus: string | null;
  canCompromise: boolean;
  rivalName: string | null;
  rivalDaysLeft: number;
  leftPartner: boolean;
  recentlyRejected: boolean;
  exWife: boolean;
  exDaysLeft: number;
}

export interface CeremonyInfo {
  at: string;
  venueId: string;
  venueName: string;
  bride: string;
  outfit: string;
  vows: string;
  ring: string;
  witnesses: string[];
  absent: { name: string; rsvp: string }[];
  toast: { by: string | null; line: string } | null;
  lines: string[];
  reactions: string[];
}

export interface HoneymoonStoryInfo {
  at: string;
  destinationId: string;
  name: string;
  days: number;
  backAt: string;
  lines: string[];
  reactions: string[];
}

export interface DivorceTalkInfo {
  at: string;
  by: string;
  outcome: string;
  wife: string;
  npcName: string;
  lines: string[];
}

export interface ClosureTalkInfo {
  at: string;
  outcome: string;
  wife: string;
  npcName: string;
  lines: string[];
}

export interface RomanceStoryInfo {
  id: string;
  kind: string;
  title: string;
  at: string;
  lines: string[];
  reactions?: string[];
  images?: string[];
}

export interface PropertyBuyoutInfo {
  assetId: string;
  name: string;
  kind: string;
  currentValue: number;
  cost: number;
}

export interface RomanceInfo {
  now: string;
  gateOpen: boolean;
  gateAt: string;
  gateDaysLeft: number;
  ringCost: number;
  venues: { id: string; name: string; blurb: string }[];
  rings: { id: string; name: string; cost: number; affection: number; blurb: string }[];
  outfits: { id: string; name: string; line: string }[];
  vowStyles: { id: string; name: string }[];
  honeymoons: { id: string; name: string; cost: number; days: number; line: string }[];
  datePlaces: { id: string; name: string; cost: number; affection: number; line: string; detail: string; kind?: "date" | "hangout" }[];
  married: boolean;
  engaged: boolean;
  spouse: {
    id: string;
    name: string;
    role: string;
    marriedAt: string | null;
    weddingVenue: string | null;
    missedDays: number;
    prenupSignedAt?: string | null;
    divorceSuggested?: boolean;
    divorceAttemptPending?: boolean;
  } | null;
  fiance: {
    id: string;
    name: string;
    role: string;
    engagedAt: string | null;
    weddingAt: string | null;
    weddingVenue: string | null;
    proposedByHer: boolean;
  } | null;
  wedding: {
    outfit: string;
    vowStyle: string;
    guests: { npc_id: string; name: string; rsvp: string }[];
    toastNpcId: string | null;
    ceremony: CeremonyInfo | null;
    honeymoon: {
      id: string;
      name: string;
      cost: number;
      at: string | null;
      doneAt: string | null;
      story: HoneymoonStoryInfo | null;
    } | null;
  };
  buyouts: PropertyBuyoutInfo[];
  divorceTalk: DivorceTalkInfo | null;
  closureTalk: ClosureTalkInfo | null;
  stories: RomanceStoryInfo[];
  candidates: RomanceCandidateInfo[];
}

export interface HospitalVisitInfo {
  id: string;
  patient_name: string;
  relationship: string;
  department: string;
  type: string;
  status: string;
  scheduled_at: string;
  attended_at: string | null;
  clinician: string;
  findings: string | null;
  instructions: string | null;
  follow_up_at: string | null;
  bill_id: string | null;
  bill: { id: string; title: string; amount: number; status: string; deadline_at: string } | null;
}

export interface MedicalBillInfo {
  id: string;
  title: string;
  amount: number;
  status: string;
  deadline_at: string;
  issued_at: string;
  items: string[];
  overdue: boolean;
  hoursLeft: number;
  note: string | null;
}

export interface HospitalInfo {
  atHospital: boolean;
  hospitalId: string | null;
  hospitalName: string | null;
  patients: HospitalVisitInfo[];
  bills: MedicalBillInfo[];
  note: string;
  terminalIllnessUntil?: string | null;
  gameOverAt?: string | null;
  finalDaysLeft?: number | null;
  finalCareDoneToday?: boolean;
}

export interface AdoptionInfo {
  now: string;
  atOrphanage: boolean;
  orphanageName: string;
  fees: { application: number; police: number; medical: number; homeInspection: number; legal: number };
  totalFees: number;
  withdrawFine: number;
  capacity: number;
  ageGroups: { id: string; label: string; min: number; max: number }[];
  steps: { id: string; label: string; done: boolean; current: boolean }[];
  adoption: {
    id: string;
    stage: string;
    stageLabel: string;
    childName: string | null;
    childAge: number | null;
    stageAt: string;
    waitUntil: string | null;
    courtAt: string | null;
    nextCourtAt: string | null;
    approved: boolean | null;
    note: string | null;
    preferredAgeGroup: string;
    preferredAgeLabel: string;
    spouseRequired: boolean;
    spouseConsent: string;
    spouseName: string | null;
    availableChildren: { id: string; name: string; age: number; gender: string }[];
  } | null;
  past: { stage: string; child_name: string | null; approved: number | null; started_at: string; note: string | null }[];
}

export interface FacilityGroupInfo {
  key: string;
  label: string;
  target: number;
  count: number;
  names: string[];
  ok: boolean;
}

export interface BusinessDocument {
  id: string;
  label: string;
  agency: string;
  fee: number;
  status: string;
  paidAt?: string;
}

export interface BusinessLicence {
  id: string;
  label: string;
  authority: string;
  fee: number;
  status: string;
  paidAt?: string;
}

export interface BusinessPremises {
  id: string;
  kind: string;
  label: string;
  detail: string;
  locationId: string;
  upfront: number;
  monthlyRent: number;
  capacity: number;
  readyDays: number;
  acquiredAt?: string;
  readyAt?: string;
}

export interface BusinessCategorySetup {
  id: string;
  label: string;
  industry: string;
  minCapital: number;
  documents: BusinessDocument[];
  licences: BusinessLicence[];
}

export interface BusinessRegistration {
  id: string;
  company_id: string | null;
  category_id: string;
  name: string;
  structure: string;
  ownership: string;
  capital: number;
  registered_address: string;
  operating_location: string | null;
  status: string;
  documentList: BusinessDocument[];
  licenceList: BusinessLicence[];
  premisesInfo: BusinessPremises | null;
  equipmentList: { name: string; value: number }[];
  branches: number;
  employees: number;
  customers: number;
  monthly_revenue: number;
  monthly_expenses: number;
  created_at: string;
  opened_at: string | null;
}

export interface BusinessStatement {
  id: string;
  period_from: string;
  period_to: string;
  revenue: number;
  payroll: number;
  rent: number;
  taxes: number;
  other_expenses: number;
  net: number;
  customers: number;
}

export interface BusinessInfo {
  setup: {
    categories: BusinessCategorySetup[];
    structures: { id: string; label: string }[];
    premises: BusinessPremises[];
    addressOptions: { id: string; name: string; district: string }[];
  };
  registration: BusinessRegistration | null;
  statements: BusinessStatement[];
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

export interface BoardParticipant {
  id: string;
  person_id: string;
  person_kind: string;
  name: string;
  role: string;
  required: number;
  response: string;
}

export interface BoardVote {
  id: string;
  voter_id: string;
  voter_name: string;
  vote: string;
  created_at: string;
}

export interface BoardAgendaItem {
  id: string;
  meeting_id: string;
  position: number;
  title: string;
  detail: string;
  proposal_type: string;
  amount: number;
  percent: number;
  target?: string;
  proposed_by: string;
  status: string;
  decision: string | null;
  decision_note: string | null;
  discussion: string[];
  votes: BoardVote[];
  decided_at: string | null;
}

export interface BoardActionItem {
  id: string;
  meeting_id: string;
  agenda_id: string | null;
  title: string;
  owner: string;
  due_at: string;
  status: string;
  created_at: string;
  done_at: string | null;
}

export interface BoardDocument {
  id: string;
  meeting_id: string;
  name: string;
  kind: string;
  summary: string;
  body: string;
  status: string;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface BoardMeeting {
  id: string;
  company_id: string;
  title: string;
  meeting_type: string;
  type_label: string;
  organizer_name: string;
  start_time: string;
  duration_minutes: number;
  status: string;
  my_response: string;
  can_join: boolean;
  participants: BoardParticipant[];
  agenda: BoardAgendaItem[];
  minutes: { id: string; body: string; created_at: string }[];
  action_items?: BoardActionItem[];
  documents?: BoardDocument[];
}

export interface BoardroomInfo {
  available: boolean;
  company: { id: string; name: string; status: string } | null;
  isOwner: boolean;
  meetings: BoardMeeting[];
  restricted: number;
  directors: { person_id: string; name: string; role: string }[];
  financials: {
    cash: number;
    debt: number;
    payroll: number;
    revenue: number;
    expenses: number;
    profit: number;
  } | null;
  meetingTypes: { id: string; label: string }[];
  reason: string | null;
}

export interface WeeklySummary {
  moneyIn: number;
  moneyOut: number;
  net: number;
  tasksDone: number;
  windowDays: number;
}

export interface CrowdPerson {
  id: string;
  name: string;
  role: string;
  activity: string;
}

export interface LocationCrowd {
  location_id: string;
  open: boolean;
  total: number;
  crowd: number;
  people: CrowdPerson[];
}

export interface GameState {
  business?: BusinessInfo;
  boardroom?: BoardroomInfo;
  adoption?: AdoptionInfo;
  facilities?: { groups: FacilityGroupInfo[]; allOk: boolean; note: string };
  payroll?: PayrollInfo | null;
  gym?: GymInfo;
  housing?: HousingInfo;
  family?: FamilyInfo;
  romance?: RomanceInfo;
  hospital?: HospitalInfo;
  gameOver?: string | null;
  terminalIllnessUntil?: string | null;
  player: Player;
  save: SaveInfo;
  character: Character;
  accounts: Account[];
  employment: Employment | null;
  companies: Company[];
  relationships: Relationship[];
  locationPeople?: Relationship[];
  locationCrowd?: LocationCrowd;
  transactions: Transaction[];
  calendar: CalendarEvent[];
  notifications: Notification[];
  posts: Post[];
  vacancies: Vacancy[];
  applications: Application[];
  messages: Message[];
  pendingReplies: PendingReply[];
  npcActions?: NpcAction[];
  inProgressActions?: NpcAction[];
  actionReceipts?: ActionReceipt[];
  workTasks: WorkTask[];
  reviews: PerformanceReview[];
  departments: CompanyDepartment[];
  projects: CompanyProject[];
  deals?: DealsInfo;
  boughtBusinesses?: BoughtBusinessesInfo;
  worldEvents: WorldEvent[];
  loans: Loan[];
  assets: PlayerAsset[];
  netWorth: NetWorth;
  shareholdings: Shareholding[];
  bills: Bill[];
  weekly: WeeklySummary;
  weather: WeatherInfo;
  sports: SportsInfo;
  market: MarketQuote[];
  holdings: Holding[];
  portfolioValue: number;
  skills: PlayerSkill[];
  jail: JailInfo;
  robbery?: RobberyInfo;
  policeCases?: PoliceCase[];
  lifeEvents?: Notification[];
  population?: PopulationSummary;
  story?: StoryInfo;
}

export interface PopulationSummary {
  total: number;
  byStage: { id: string; label: string; count: number }[];
  byHealth: { label: string; count: number }[];
  households: number;
  birthsThisYear: number;
  deathsThisYear: number;
}

export interface StoryInfo {
  year: number;
  phase: string;
  headline: string;
  body: string;
  source: string;
  effect: { cost: number; jobs: number; note: string };
  effectLine: string;
}
