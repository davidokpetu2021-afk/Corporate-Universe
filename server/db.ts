// Relational persistence for THE CORPORATE UNIVERSE.
// Uses the SQLite engine that ships with Node, so there is no native build step.
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { RuleError } from "./hooks.ts";
import { dirname, resolve } from "node:path";

const DB_PATH = resolve(process.env.DB_PATH ?? "server/data/corporate-universe.db");
mkdirSync(dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

db.exec(`
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  player_key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS saves (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  world_id TEXT NOT NULL,
  now TEXT NOT NULL,
  day INTEGER NOT NULL DEFAULT 1,
  objective TEXT NOT NULL,
  settings TEXT NOT NULL DEFAULT '{}',
  save_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  surname TEXT NOT NULL,
  preferred_name TEXT,
  age INTEGER NOT NULL,
  background TEXT NOT NULL,
  personality TEXT NOT NULL,
  start_path TEXT NOT NULL,
  face TEXT NOT NULL,
  skin_tone TEXT NOT NULL,
  hair TEXT NOT NULL,
  attire TEXT NOT NULL,
  intelligence INTEGER NOT NULL,
  communication INTEGER NOT NULL,
  leadership INTEGER NOT NULL,
  negotiation INTEGER NOT NULL,
  creativity INTEGER NOT NULL,
  networking INTEGER NOT NULL,
  discipline INTEGER NOT NULL,
  professionalism INTEGER NOT NULL,
  location_id TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  industry TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  valuation REAL NOT NULL,
  cash REAL NOT NULL,
  debt REAL NOT NULL,
  reputation INTEGER NOT NULL,
  headquarters TEXT NOT NULL,
  founded_year INTEGER NOT NULL,
  employees INTEGER NOT NULL,
  player_owned INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  centre_id TEXT NOT NULL,
  owner_npc_id TEXT,
  employee_ids TEXT NOT NULL DEFAULT '[]',
  opening_hours TEXT NOT NULL,
  rest_day INTEGER,
  holiday_open INTEGER NOT NULL DEFAULT 0,
  inventory TEXT NOT NULL DEFAULT '[]',
  condition TEXT NOT NULL DEFAULT 'healthy',
  reputation INTEGER NOT NULL DEFAULT 50,
  revenue REAL NOT NULL DEFAULT 0,
  expenses REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS employments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  person_id TEXT NOT NULL,
  person_kind TEXT NOT NULL,
  role TEXT NOT NULL,
  department TEXT NOT NULL,
  salary REAL NOT NULL,
  start_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'probation'
);

CREATE TABLE IF NOT EXISTS npcs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  company_id TEXT,
  age INTEGER NOT NULL,
  personality TEXT NOT NULL,
  bio TEXT NOT NULL,
  location_id TEXT NOT NULL,
  knowledge_scope TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relationships (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL REFERENCES npcs(id),
  trust INTEGER NOT NULL,
  respect INTEGER NOT NULL,
  loyalty INTEGER NOT NULL,
  affection INTEGER NOT NULL,
  fear INTEGER NOT NULL,
  rivalry INTEGER NOT NULL,
  influence INTEGER NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  UNIQUE (player_id, npc_id)
);

CREATE TABLE IF NOT EXISTS ledger_accounts (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  kind TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  credit_limit REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES ledger_accounts(id),
  amount REAL NOT NULL,
  currency TEXT NOT NULL,
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  reference TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  timestamp TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'posted'
);

CREATE TABLE IF NOT EXISTS shareholdings (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  shareholder_id TEXT NOT NULL,
  share_class TEXT NOT NULL DEFAULT 'ordinary',
  quantity INTEGER NOT NULL,
  pct REAL NOT NULL,
  voting_rights INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  start_time TEXT NOT NULL,
  deadline TEXT,
  location_id TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled'
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  app TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  event_id TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_events (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  payload TEXT NOT NULL,
  source TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'player',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL,
  body TEXT NOT NULL,
  source_event_id TEXT,
  likes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS post_likes (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, post_id)
);

CREATE TABLE IF NOT EXISTS vacancies (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  title TEXT NOT NULL,
  department TEXT NOT NULL,
  salary_min REAL NOT NULL,
  salary_max REAL NOT NULL,
  requirements TEXT NOT NULL,
  location_id TEXT NOT NULL,
  level INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  posted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  vacancy_id TEXT NOT NULL REFERENCES vacancies(id),
  company_id TEXT NOT NULL REFERENCES companies(id),
  status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL REFERENCES npcs(id),
  sender TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL REFERENCES npcs(id),
  event_id TEXT,
  memory_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  importance INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_tasks (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  employment_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  department TEXT NOT NULL,
  difficulty INTEGER NOT NULL DEFAULT 1,
  priority TEXT NOT NULL DEFAULT 'normal',
  estimate_minutes INTEGER NOT NULL DEFAULT 60,
  status TEXT NOT NULL DEFAULT 'open',
  due_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  approach TEXT,
  score INTEGER
);

CREATE TABLE IF NOT EXISTS performance_reviews (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  employment_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  outcome TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS company_departments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  name TEXT NOT NULL,
  headcount INTEGER NOT NULL DEFAULT 0,
  salary REAL NOT NULL DEFAULT 0,
  UNIQUE (company_id, name)
);

CREATE TABLE IF NOT EXISTS company_projects (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  name TEXT NOT NULL,
  department TEXT NOT NULL,
  cost REAL NOT NULL,
  payout REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  started_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  completed_at TEXT,
  result TEXT
);
`);

// Small forward-only migrations for saves created by earlier builds.
function ensureColumn(table: string, column: string, definition: string) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!columns.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn("players", "password_salt", "TEXT");
ensureColumn("players", "password_hash", "TEXT");
ensureColumn("messages", "meta", "TEXT");
ensureColumn("messages", "channel", "TEXT NOT NULL DEFAULT 'phone'");
ensureColumn("saves", "last_seen_at", "TEXT");
ensureColumn("applications", "interview_at", "TEXT");
ensureColumn("applications", "interviewer_id", "TEXT");

// Backfill legacy untagged memories with a default channel tag so they no longer leak across channels.
db.exec(`UPDATE memories SET summary = '[in person] ' || summary WHERE summary NOT LIKE '[in person] %' AND summary NOT LIKE '[phone] %'`);
ensureColumn("applications", "fit_score", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("applications", "offer_salary", "REAL");
ensureColumn("applications", "offer_expires_at", "TEXT");
ensureColumn("applications", "answers", "TEXT");
ensureColumn("applications", "negotiated", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("applications", "updated_at", "TEXT");
ensureColumn("applications", "rejection_stage", "TEXT");
ensureColumn("employments", "performance", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("employments", "last_review_at", "TEXT");
ensureColumn("employments", "access_card", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("employments", "onboarding_completed_at", "TEXT");
ensureColumn("employments", "leave_until", "TEXT");
ensureColumn("employments", "salary_deduction", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("characters", "hospital_until", "TEXT");
ensureColumn("work_tasks", "score", "INTEGER");
// Work tasks follow a workflow with a named approver and a decision.
ensureColumn("work_tasks", "task_type", "TEXT NOT NULL DEFAULT 'individual'");
ensureColumn("work_tasks", "authority", "TEXT NOT NULL DEFAULT 'self'");
ensureColumn("work_tasks", "workflow", "TEXT");
ensureColumn("work_tasks", "approver_id", "TEXT");
ensureColumn("work_tasks", "stage", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("work_tasks", "submitted_at", "TEXT");
ensureColumn("work_tasks", "decision_at", "TEXT");
ensureColumn("work_tasks", "decision", "TEXT");
ensureColumn("work_tasks", "rework_count", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("work_tasks", "feedback", "TEXT");
ensureColumn("work_tasks", "score_breakdown", "TEXT");
ensureColumn("employments", "promotion_points", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("employments", "warnings", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("work_tasks", "priority", "TEXT NOT NULL DEFAULT 'normal'");
ensureColumn("work_tasks", "estimate_minutes", "INTEGER NOT NULL DEFAULT 60");
ensureColumn("work_tasks", "work_mode", "TEXT NOT NULL DEFAULT 'online'");
ensureColumn("posts", "kind", "TEXT NOT NULL DEFAULT 'world'");
ensureColumn("relationships", "kind", "TEXT NOT NULL DEFAULT 'colleague'");
ensureColumn("relationships", "stage", "TEXT NOT NULL DEFAULT 'stranger'");
ensureColumn("relationships", "last_npc_message_at", "TEXT");
ensureColumn("relationships", "phone_shared", "INTEGER NOT NULL DEFAULT 0");
// Close circle already has your number in their phone.
db.prepare("UPDATE relationships SET phone_shared = 1 WHERE phone_shared = 0 AND kind IN ('friend','partner','spouse','family','mother','father','sibling')").run();
ensureColumn("characters", "energy", "INTEGER NOT NULL DEFAULT 100");
ensureColumn("characters", "hunger", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("characters", "food", "INTEGER NOT NULL DEFAULT 100");
ensureColumn("characters", "home_neighbourhood", "TEXT NOT NULL DEFAULT 'new-market-gardens'");
ensureColumn("characters", "cafeteria_meal_on", "TEXT");
ensureColumn("npcs", "neighbourhood_id", "TEXT NOT NULL DEFAULT 'new-market-gardens'");
ensureColumn("npcs", "school_id", "TEXT");
ensureColumn("npcs", "education_level", "TEXT");
ensureColumn("npcs", "health_facility_id", "TEXT");
ensureColumn("npcs", "health_status", "TEXT NOT NULL DEFAULT 'healthy'");
ensureColumn("npcs", "religion", "TEXT");
ensureColumn("npcs", "religious_institution_id", "TEXT");
ensureColumn("npcs", "sport_facility_id", "TEXT");
ensureColumn("npcs", "sport_interest", "TEXT");
ensureColumn("npcs", "civic_institution_id", "TEXT");
ensureColumn("npcs", "corporate_location_id", "TEXT");
// Each person carries their own routine and sleep window on their row.
ensureColumn("npcs", "routine_kind", "TEXT");
// Palm Heights is now a community. The old single home location becomes
// Ogene Villa, the residential facility where the player's flat is.
db.prepare("UPDATE characters SET location_id = 'ogene-villa' WHERE location_id = 'palm-heights'").run();
db.prepare("UPDATE npcs SET location_id = 'ogene-villa' WHERE location_id = 'palm-heights'").run();
ensureColumn("npcs", "shift_start", "INTEGER");
ensureColumn("npcs", "shift_end", "INTEGER");
ensureColumn("npcs", "sleep_start", "INTEGER");
ensureColumn("npcs", "sleep_end", "INTEGER");

// businesses: older volumes predate the business-hours and stock columns.
ensureColumn("businesses", "owner_npc_id", "TEXT");
ensureColumn("businesses", "employee_ids", "TEXT NOT NULL DEFAULT '[]'");
ensureColumn("businesses", "opening_hours", "TEXT NOT NULL DEFAULT '10:00-21:00'");
ensureColumn("businesses", "rest_day", "INTEGER");
ensureColumn("businesses", "holiday_open", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("businesses", "inventory", "TEXT NOT NULL DEFAULT '[]'");
ensureColumn("businesses", "condition", "TEXT NOT NULL DEFAULT 'healthy'");
ensureColumn("businesses", "reputation", "INTEGER NOT NULL DEFAULT 50");
ensureColumn("businesses", "revenue", "REAL NOT NULL DEFAULT 0");
ensureColumn("businesses", "expenses", "REAL NOT NULL DEFAULT 0");
ensureColumn("businesses", "status", "TEXT NOT NULL DEFAULT 'active'");

db.exec(`
CREATE TABLE IF NOT EXISTS player_assets (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  price REAL NOT NULL,
  value REAL NOT NULL,
  monthly_income REAL NOT NULL DEFAULT 0,
  monthly_upkeep REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'owned',
  acquired_at TEXT NOT NULL,
  note TEXT
);

CREATE TABLE IF NOT EXISTS loans (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  interest_rate REAL NOT NULL DEFAULT 0.12,
  term_days INTEGER NOT NULL DEFAULT 90,
  disbursed_at TEXT NOT NULL,
  due_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  repaid_at TEXT
);
`);

// Loans now wait for a review. People and accounts get their own numbers.
ensureColumn("loans", "review_at", "TEXT");
ensureColumn("loans", "decision_note", "TEXT");
ensureColumn("loans", "score", "INTEGER");
ensureColumn("loans", "salary_income", "REAL");
ensureColumn("loans", "penalty", "REAL NOT NULL DEFAULT 0");
ensureColumn("loans", "reminder_flags", "TEXT NOT NULL DEFAULT ''");
ensureColumn("loans", "paid", "REAL NOT NULL DEFAULT 0");
ensureColumn("loans", "installment", "REAL");
ensureColumn("loans", "next_due_at", "TEXT");
ensureColumn("player_assets", "level", "INTEGER NOT NULL DEFAULT 1");
ensureColumn("player_assets", "divorce_half_paid", "REAL NOT NULL DEFAULT 0");
ensureColumn("characters", "birth_year", "INTEGER");
ensureColumn("ledger_accounts", "account_number", "TEXT");
ensureColumn("messages", "deliver_at", "TEXT");
ensureColumn("saves", "last_bank_maintenance_at", "TEXT");
ensureColumn("saves", "last_robbery_check", "TEXT");
ensureColumn("saves", "last_robbery_at", "TEXT");
ensureColumn("saves", "last_robbery_amount", "REAL NOT NULL DEFAULT 0");
ensureColumn("saves", "police_report_status", "TEXT");
ensureColumn("saves", "police_report_at", "TEXT");
ensureColumn("saves", "police_report_due_at", "TEXT");
ensureColumn("saves", "police_report_payout", "REAL NOT NULL DEFAULT 0");
ensureColumn("saves", "wallet_insurance_until", "TEXT");
ensureColumn("saves", "wallet_insurance_payout", "REAL NOT NULL DEFAULT 0");
ensureColumn("saves", "wallet_insurance_reminded_until", "TEXT");

// One row for each robbery. The notification centre shows them as police cases.
db.exec(`
CREATE TABLE IF NOT EXISTS police_cases (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  robbery_at TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'none',
  reported_at TEXT,
  due_at TEXT,
  payout REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
`);
ensureColumn("messages", "answered_at", "TEXT");
// Older and cleared chat messages move here instead of being lost.
db.exec(`
CREATE TABLE IF NOT EXISTS messages_archive (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  sender TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  meta TEXT,
  channel TEXT,
  deliver_at TEXT,
  answered_at TEXT,
  archived_at TEXT NOT NULL
);
`);
ensureColumn("npcs", "extra", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("characters", "jail_until", "TEXT");
ensureColumn("characters", "jail_reason", "TEXT");
// The body also carries water. A dry player tires faster.
ensureColumn("characters", "hydration", "INTEGER NOT NULL DEFAULT 100");

// NPC life cycle: date of birth, life stage, parents, spouse and household.
// The portrait seed keeps each NPC's illustrated face stable.
ensureColumn("npcs", "portrait_seed", "TEXT");
ensureColumn("npcs", "portrait_version", "INTEGER NOT NULL DEFAULT 1");
// The player character has a portrait too. The look comes from the picks.
ensureColumn("characters", "portrait_seed", "TEXT");
ensureColumn("characters", "portrait_version", "INTEGER NOT NULL DEFAULT 1");
ensureColumn("characters", "gender", "TEXT");
ensureColumn("npcs", "birth_date", "TEXT");
ensureColumn("npcs", "gender", "TEXT");
ensureColumn("npcs", "life_stage", "TEXT NOT NULL DEFAULT 'adult'");
ensureColumn("npcs", "mother_id", "TEXT");
ensureColumn("npcs", "father_id", "TEXT");
ensureColumn("npcs", "spouse_id", "TEXT");
ensureColumn("npcs", "household_id", "TEXT");
ensureColumn("npcs", "death_date", "TEXT");
ensureColumn("npcs", "stamina", "INTEGER NOT NULL DEFAULT 100");
ensureColumn("characters", "household_id", "TEXT");
ensureColumn("characters", "marital_status", "TEXT NOT NULL DEFAULT 'Single'");
ensureColumn("relationships", "last_interaction_at", "TEXT");
// Gym training raises fitness. Fitness cuts energy drain up to 30%.
ensureColumn("characters", "fitness", "REAL NOT NULL DEFAULT 0");
ensureColumn("characters", "fitness_updated_at", "TEXT");
ensureColumn("characters", "married_at", "TEXT");
ensureColumn("characters", "terminal_illness_until", "TEXT");
ensureColumn("characters", "final_care_day", "TEXT");
ensureColumn("characters", "game_over_at", "TEXT");
ensureColumn("characters", "romance_reset_v2", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("employments", "maternity_until", "TEXT");
ensureColumn("employments", "leave_reason", "TEXT");

// Homes, gyms, pregnancies and hospital care the player keeps between sessions.
db.exec(`
CREATE TABLE IF NOT EXISTS home_listings (
  id TEXT PRIMARY KEY,
  location_id TEXT NOT NULL,
  label TEXT NOT NULL,
  category TEXT NOT NULL,
  bedrooms INTEGER NOT NULL DEFAULT 1,
  monthly_rent REAL NOT NULL,
  annual_rent REAL NOT NULL,
  deposit REAL NOT NULL,
  agency_fee REAL NOT NULL,
  legal_fee REAL NOT NULL,
  agreement_fee REAL NOT NULL,
  service_charge REAL NOT NULL DEFAULT 0,
  landlord TEXT NOT NULL,
  monthly_payment INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'available',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tenancies (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  household_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  monthly_rent REAL NOT NULL DEFAULT 0,
  annual_rent REAL NOT NULL DEFAULT 0,
  deposit REAL NOT NULL DEFAULT 0,
  service_charge REAL NOT NULL DEFAULT 0,
  landlord TEXT,
  monthly_payment INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ends_at TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  note TEXT
);

CREATE TABLE IF NOT EXISTS gym_memberships (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  gym_id TEXT NOT NULL,
  plan TEXT NOT NULL,
  programme TEXT NOT NULL,
  monthly_fee REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  started_at TEXT NOT NULL,
  next_due_at TEXT NOT NULL,
  overdue_since TEXT,
  suspended_at TEXT,
  sessions_total INTEGER NOT NULL DEFAULT 0,
  last_session_at TEXT
);

CREATE TABLE IF NOT EXISTS gym_sessions (
  id TEXT PRIMARY KEY,
  membership_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  gym_id TEXT NOT NULL,
  programme TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  gain REAL NOT NULL,
  at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS family_pregnancies (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  mother_id TEXT NOT NULL,
  father_id TEXT NOT NULL,
  household_id TEXT,
  stage TEXT NOT NULL,
  conceived_at TEXT,
  due_at TEXT,
  labour_at TEXT,
  delivered_at TEXT,
  hospital_id TEXT,
  child_id TEXT,
  number INTEGER NOT NULL DEFAULT 1,
  plan_at TEXT,
  babies INTEGER NOT NULL DEFAULT 1,
  naming_pending INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hospital_visits (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  patient_name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  hospital_id TEXT NOT NULL,
  department TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  scheduled_at TEXT NOT NULL,
  admitted_at TEXT,
  attended_at TEXT,
  clinician TEXT NOT NULL,
  findings TEXT,
  instructions TEXT,
  follow_up_at TEXT,
  pregnancy_id TEXT,
  bill_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS medical_bills (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  visit_id TEXT,
  patient_id TEXT NOT NULL,
  title TEXT NOT NULL,
  hospital_id TEXT NOT NULL,
  items TEXT NOT NULL,
  amount REAL NOT NULL,
  player_share REAL NOT NULL DEFAULT 0,
  employer_share REAL NOT NULL DEFAULT 0,
  issued_at TEXT NOT NULL,
  deadline_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  paid_at TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS adoptions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  stage TEXT NOT NULL,
  child_id TEXT,
  child_name TEXT,
  child_age INTEGER,
  child_gender TEXT,
  started_at TEXT NOT NULL,
  stage_at TEXT NOT NULL,
  wait_until TEXT,
  court_at TEXT,
  approved INTEGER,
  note TEXT
);

CREATE TABLE IF NOT EXISTS kemi_accounts (
  player_id TEXT PRIMARY KEY,
  balance REAL NOT NULL DEFAULT 0,
  monthly_income REAL NOT NULL DEFAULT 0,
  last_paid_period TEXT,
  created_at TEXT NOT NULL
);
`);

// The adoptions table must exist before older saves get the new columns.
ensureColumn("adoptions", "dismissed", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("adoptions", "preferred_age_group", "TEXT");
ensureColumn("adoptions", "spouse_consent", "TEXT");
ensureColumn("adoptions", "spouse_npc_id", "TEXT");
ensureColumn("adoptions", "consent_at", "TEXT");

db.exec(`
CREATE TABLE IF NOT EXISTS households (
  id TEXT PRIMARY KEY,
  location_id TEXT NOT NULL,
  label TEXT NOT NULL,
  block TEXT NOT NULL,
  flat INTEGER NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 7,
  kind TEXT NOT NULL DEFAULT 'resident',
  tenancy TEXT,
  monthly_rent REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS npc_pregnancies (
  id TEXT PRIMARY KEY,
  mother_id TEXT NOT NULL,
  father_id TEXT,
  household_id TEXT NOT NULL,
  conceived_at TEXT NOT NULL,
  due_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'expecting',
  child_id TEXT
);

CREATE TABLE IF NOT EXISTS npc_life_events (
  id TEXT PRIMARY KEY,
  npc_id TEXT NOT NULL,
  type TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);

// Bills, skills and share trades the phone apps read and write.
db.exec(`
CREATE TABLE IF NOT EXISTS player_bills (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  provider TEXT NOT NULL,
  amount REAL NOT NULL,
  period TEXT NOT NULL,
  due_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  paid_at TEXT,
  note TEXT,
  UNIQUE (player_id, kind, period)
);

CREATE TABLE IF NOT EXISTS player_skills (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  skill TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 30,
  uses INTEGER NOT NULL DEFAULT 0,
  last_used_at TEXT NOT NULL,
  PRIMARY KEY (player_id, skill)
);

CREATE TABLE IF NOT EXISTS player_trades (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  ticker TEXT NOT NULL,
  name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  avg_price REAL NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (player_id, ticker)
);

CREATE TABLE IF NOT EXISTS pending_replies (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL REFERENCES npcs(id),
  body TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'phone',
  created_at TEXT NOT NULL,
  real_created_at TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_try_at TEXT,
  UNIQUE (player_id, npc_id, body, created_at)
);

CREATE TABLE IF NOT EXISTS pending_hr_complaints (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  employment_id TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT 'general',
  detail TEXT,
  created_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_try_at TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS pending_trainings (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  program_id TEXT NOT NULL,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  boost TEXT NOT NULL,
  apply_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hustle_trainings (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_score INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hustle_licenses (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL,
  licensed_at TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  UNIQUE (player_id, job_id)
);

-- Suggested actions an NPC offers in a conversation. The player's click is approval.
CREATE TABLE IF NOT EXISTS npc_actions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  message_id TEXT,
  channel TEXT NOT NULL DEFAULT 'phone',
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  params TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'proposed',
  agreement_id TEXT,
  created_at TEXT NOT NULL,
  executed_at TEXT,
  receipt TEXT,
  result TEXT,
  initiator TEXT NOT NULL DEFAULT 'npc',
  started_at TEXT,
  completes_at TEXT,
  plan TEXT
);

-- Hidden agreement ledger: promises, debts, appointments and deals with status.
CREATE TABLE IF NOT EXISTS agreements (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  action_id TEXT,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'agreement',
  amount REAL,
  status TEXT NOT NULL DEFAULT 'pending',
  due_at TEXT,
  detail TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Money the player sent to an NPC, with the purpose and agreed amount.
CREATE TABLE IF NOT EXISTS npc_transfers (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  amount REAL NOT NULL,
  purpose TEXT,
  agreed_amount REAL,
  coverage TEXT NOT NULL DEFAULT 'none',
  agreement_id TEXT,
  channel TEXT NOT NULL DEFAULT 'phone',
  acknowledged INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- Places an NPC agreed to be for this player, for a limited game time.
CREATE TABLE IF NOT EXISTS npc_overrides (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  location_id TEXT NOT NULL,
  activity TEXT NOT NULL DEFAULT '',
  until TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, npc_id)
);
`);

ensureColumn("npc_actions", "archived_at", "TEXT");
ensureColumn("npc_actions", "initiator", "TEXT NOT NULL DEFAULT 'npc'");
ensureColumn("npc_actions", "started_at", "TEXT");
ensureColumn("npc_actions", "completes_at", "TEXT");
ensureColumn("npc_actions", "plan", "TEXT");

db.exec(`
CREATE TABLE IF NOT EXISTS pending_action_replies (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  action_id TEXT,
  channel TEXT NOT NULL DEFAULT 'phone',
  kind TEXT NOT NULL DEFAULT 'done',
  label TEXT NOT NULL DEFAULT '',
  receipt TEXT,
  detail TEXT,
  created_at TEXT NOT NULL,
  done_at TEXT
);
`);
ensureColumn("pending_action_replies", "done_at", "TEXT");
ensureColumn("pending_action_replies", "claimed_at", "TEXT");
// Set once when a scripted line is posted while AI is off. The row stays
// pending so the AI follow-up and its suggested action land when AI is back.
ensureColumn("pending_action_replies", "scripted_at", "TEXT");
// A booking, meeting or contract from chat links to its chat action and keeps
// its own reminder flags (3 game days before, then 3 hours before).
ensureColumn("calendar_events", "source_id", "TEXT");
ensureColumn("calendar_events", "reminder_flags", "TEXT NOT NULL DEFAULT ''");

// Tango (the PG code word for sex) history. Each id is a hash of the player,
// the NPC and the moment, so the server can find the last time it happened.
db.exec(`
CREATE TABLE IF NOT EXISTS tango_memory (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  day TEXT NOT NULL,
  happened_at TEXT NOT NULL
);
`);

// Romance ladder per player and woman: friend -> dating -> engaged -> married.
// Old saves with a Kemi spouse tie are read as married courtships.
db.exec(`
CREATE TABLE IF NOT EXISTS courtships (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'friend',
  started_at TEXT,
  engaged_at TEXT,
  married_at TEXT,
  wedding_at TEXT,
  wedding_venue TEXT,
  proposed_at TEXT,
  proposed_by TEXT,
  pushed_at TEXT,
  ring_paid REAL NOT NULL DEFAULT 0,
  last_interaction_at TEXT,
  miss_steps INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (player_id, npc_id)
);
`);
// Ring choice, an attached woman choosing the player, a hurt answer, a rival
// suitor and the pregnancy reveal flag.
ensureColumn("courtships", "ring_id", "TEXT");
ensureColumn("courtships", "partner_left_at", "TEXT");
ensureColumn("courtships", "rejected_at", "TEXT");
ensureColumn("courtships", "rival_at", "TEXT");
ensureColumn("courtships", "rival_name", "TEXT");
ensureColumn("courtships", "rival_accepted_at", "TEXT");
ensureColumn("courtships", "prenup_signed_at", "TEXT");
ensureColumn("courtships", "divorce_suggested_at", "TEXT");
ensureColumn("courtships", "divorce_declined_at", "TEXT");
ensureColumn("courtships", "divorce_attempt_at", "TEXT");
ensureColumn("courtships", "divorced_at", "TEXT");
ensureColumn("courtships", "divorce_talk", "TEXT");
ensureColumn("courtships", "closure_talk", "TEXT");
// Affection grows with consistent days, not one big gesture.
ensureColumn("relationships", "affection_day", "TEXT");
ensureColumn("relationships", "affection_today", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("relationships", "affection_streak", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("relationships", "affection_days", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("family_pregnancies", "reveal_at", "TEXT");

// The wedding planner: outfit, vows, guests and their answers, toast, the
// ceremony record and the honeymoon. One row per player.
db.exec(`
CREATE TABLE IF NOT EXISTS wedding_plans (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  ring_id TEXT,
  outfit TEXT NOT NULL DEFAULT 'classic',
  vow_style TEXT NOT NULL DEFAULT 'memories',
  guest_ids TEXT NOT NULL DEFAULT '[]',
  rsvps TEXT NOT NULL DEFAULT '{}',
  toast_npc_id TEXT,
  ceremony_at TEXT,
  ceremony TEXT,
  honeymoon_id TEXT,
  honeymoon_at TEXT,
  honeymoon_done_at TEXT,
  honeymoon_story TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`);
ensureColumn("wedding_plans", "honeymoon_story", "TEXT");

// Dates, anniversaries and in-law visits that come due on a game day.
db.exec(`
CREATE TABLE IF NOT EXISTS romance_schedule (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  ref TEXT,
  at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`);
ensureColumn("romance_schedule", "story", "TEXT");

// ---------------------------------------------------------------------------
// Personal business ownership (section 12) and BOARDROOM (section 13).
// These tables keep the formation file, licences, premises and the decisions
// of every board meeting, so the data survives a reload.
// ---------------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS business_registrations (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  company_id TEXT,
  category_id TEXT NOT NULL,
  name TEXT NOT NULL,
  structure TEXT NOT NULL,
  ownership TEXT NOT NULL DEFAULT 'sole',
  capital REAL NOT NULL,
  registered_address TEXT NOT NULL,
  operating_location TEXT,
  status TEXT NOT NULL DEFAULT 'documents',
  documents TEXT NOT NULL DEFAULT '[]',
  licences TEXT NOT NULL DEFAULT '[]',
  premises TEXT,
  equipment TEXT NOT NULL DEFAULT '[]',
  branches INTEGER NOT NULL DEFAULT 0,
  employees INTEGER NOT NULL DEFAULT 0,
  customers INTEGER NOT NULL DEFAULT 0,
  monthly_revenue REAL NOT NULL DEFAULT 0,
  monthly_expenses REAL NOT NULL DEFAULT 0,
  tax_rate REAL NOT NULL DEFAULT 0.075,
  last_cycle_at TEXT,
  created_at TEXT NOT NULL,
  opened_at TEXT,
  closed_at TEXT,
  sale_price REAL
);

CREATE TABLE IF NOT EXISTS acquired_businesses (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  listing_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  location_id TEXT NOT NULL,
  price REAL NOT NULL,
  monthly_revenue REAL NOT NULL,
  monthly_cost REAL NOT NULL,
  mode TEXT NOT NULL DEFAULT 'owner',
  manager_name TEXT,
  manager_fee REAL NOT NULL DEFAULT 0,
  manager_salary REAL NOT NULL DEFAULT 0,
  last_worked_at TEXT,
  last_paid_at TEXT,
  total_income REAL NOT NULL DEFAULT 0,
  total_months INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'operating',
  acquired_at TEXT NOT NULL,
  sold_at TEXT
);

CREATE TABLE IF NOT EXISTS business_statements (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL,
  period_from TEXT NOT NULL,
  period_to TEXT NOT NULL,
  revenue REAL NOT NULL DEFAULT 0,
  payroll REAL NOT NULL DEFAULT 0,
  rent REAL NOT NULL DEFAULT 0,
  taxes REAL NOT NULL DEFAULT 0,
  other_expenses REAL NOT NULL DEFAULT 0,
  net REAL NOT NULL DEFAULT 0,
  customers INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS board_meetings (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL,
  title TEXT NOT NULL,
  meeting_type TEXT NOT NULL,
  organizer_id TEXT NOT NULL,
  organizer_name TEXT NOT NULL,
  start_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  status TEXT NOT NULL DEFAULT 'scheduled',
  access_roles TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  joined_at TEXT,
  ended_at TEXT
);

CREATE TABLE IF NOT EXISTS board_participants (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES board_meetings(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL,
  person_kind TEXT NOT NULL DEFAULT 'npc',
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  required INTEGER NOT NULL DEFAULT 1,
  response TEXT NOT NULL DEFAULT 'invited'
);

CREATE TABLE IF NOT EXISTS board_agenda_items (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES board_meetings(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  proposal_type TEXT NOT NULL DEFAULT 'other',
  amount REAL NOT NULL DEFAULT 0,
  percent REAL NOT NULL DEFAULT 0,
  proposed_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  decision TEXT,
  decision_note TEXT,
  discussion TEXT NOT NULL DEFAULT '[]',
  decided_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS board_votes (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES board_meetings(id) ON DELETE CASCADE,
  agenda_id TEXT NOT NULL REFERENCES board_agenda_items(id) ON DELETE CASCADE,
  voter_id TEXT NOT NULL,
  voter_name TEXT NOT NULL,
  vote TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (agenda_id, voter_id)
);

CREATE TABLE IF NOT EXISTS board_minutes (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES board_meetings(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS board_action_items (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES board_meetings(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  agenda_id TEXT,
  title TEXT NOT NULL,
  owner TEXT NOT NULL,
  due_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  done_at TEXT
);

CREATE TABLE IF NOT EXISTS board_documents (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES board_meetings(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  agenda_id TEXT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'report',
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'circulated',
  review_note TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL
);
`);

ensureColumn("companies", "category_id", "TEXT");
ensureColumn("companies", "structure", "TEXT");
ensureColumn("companies", "ownership", "TEXT");
ensureColumn("companies", "registered_address", "TEXT");
ensureColumn("companies", "operating_location", "TEXT");
ensureColumn("companies", "licence_status", "TEXT DEFAULT 'pending'");
ensureColumn("companies", "hiring_approved", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("companies", "monthly_revenue", "REAL NOT NULL DEFAULT 0");
ensureColumn("companies", "monthly_expenses", "REAL NOT NULL DEFAULT 0");
ensureColumn("companies", "board_minutes_at", "TEXT");
ensureColumn("company_departments", "budget_limit", "REAL NOT NULL DEFAULT 0");
ensureColumn("board_agenda_items", "target", "TEXT NOT NULL DEFAULT ''");
ensureColumn("company_departments", "manager_name", "TEXT");
ensureColumn("company_projects", "requirements", "TEXT NOT NULL DEFAULT '[]'");
ensureColumn("company_projects", "offer_id", "TEXT");
ensureColumn("acquired_businesses", "staff_department", "TEXT");
ensureColumn("notifications", "sender", "TEXT");
ensureColumn("notifications", "attachment", "TEXT");
ensureColumn("notifications", "action", "TEXT");
ensureColumn("notifications", "priority", "TEXT NOT NULL DEFAULT 'normal'");
ensureColumn("notifications", "banner_at", "TEXT");
ensureColumn("notifications", "repeat_count", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("notifications", "calendar_event_id", "TEXT");
ensureColumn("pending_replies", "real_created_at", "TEXT");

// Move older notice rows to the phone apps and links that replaced the old
// cards. Safe to run on every start.
db.exec(`
  UPDATE notifications SET action = '/phone/hospital' WHERE action = '/life?focus=hospital';
  UPDATE notifications SET action = '/phone/gym' WHERE action = '/life?focus=gym';
  UPDATE notifications SET app = 'hospital',
    action = CASE WHEN action LIKE '/life?focus=%' OR action LIKE '/world/%' THEN '/phone/hospital' ELSE action END
  WHERE app = 'mail' AND (
    sender IN ('Hospital', 'Hospital billing', 'Family clinic', 'Antenatal clinic', 'Hospital records', 'Meridian General Hospital')
    OR title LIKE 'Hospital bill%'
    OR title IN (
      'A baby at the hospital', 'Twins at the hospital', 'Kemi has arrived at the hospital',
      'Kemi may be pregnant', 'Pregnancy confirmed', 'Medical debt recorded',
      'Court order - unpaid hospital bill', 'Birth registered', 'Collapse'
    )
  );
  UPDATE notifications SET app = 'gym' WHERE app = 'mail' AND sender = 'Gym desk';
  UPDATE notifications SET app = 'housing' WHERE app = 'mail' AND sender IN ('Estate office', 'Property registry', 'Landlord');
`);

// ---- Automatic database backups -------------------------------------------
// One SQLite file holds every player. Copy a consistent snapshot on start and
// every 12 hours, and keep the newest 14 files (about one week of copies).
const BACKUP_DIR = resolve(process.env.BACKUP_DIR ?? resolve(dirname(DB_PATH), "backups"));
const rawBackupKeep = Number(process.env.BACKUP_KEEP ?? 14);
const BACKUP_KEEP = Number.isFinite(rawBackupKeep) && rawBackupKeep >= 1 ? Math.floor(rawBackupKeep) : 14;
const BACKUP_INTERVAL_MS = 12 * 60 * 60 * 1000;
/** The admin page warns when the newest backup is older than two days. */
const BACKUP_STALE_MS = 2 * 24 * 60 * 60 * 1000;
const BACKUP_NAME = /^corporate-universe-\d{8}T\d{6}(-\d+)?\.db$/;

export interface BackupFile {
  name: string;
  bytes: number;
  createdAt: string;
}

export function backupDatabase(): string | null {
  try {
    mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "");
    let target = resolve(BACKUP_DIR, `corporate-universe-${stamp}.db`);
    let suffix = 1;
    while (existsSync(target)) {
      target = resolve(BACKUP_DIR, `corporate-universe-${stamp}-${suffix++}.db`);
    }
    db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
    const files = readdirSync(BACKUP_DIR)
      .filter((name) => BACKUP_NAME.test(name))
      .sort();
    while (files.length > BACKUP_KEEP) {
      const old = files.shift()!;
      try {
        unlinkSync(resolve(BACKUP_DIR, old));
      } catch {
        // A locked old copy can be removed on the next pass.
      }
    }
    return target;
  } catch (error) {
    console.error("Database backup failed:", error);
    return null;
  }
}

export function listBackups(): BackupFile[] {
  if (!existsSync(BACKUP_DIR)) return [];
  const order = (name: string) => {
    const match = /^corporate-universe-(\d{8}T\d{6})(?:-(\d+))?\.db$/.exec(name);
    if (!match) return name;
    return `${match[1]}-${String(Number(match[2] ?? 0)).padStart(6, "0")}`;
  };
  return readdirSync(BACKUP_DIR)
    .filter((name) => BACKUP_NAME.test(name))
    .map((name) => {
      const info = statSync(resolve(BACKUP_DIR, name));
      return { name, bytes: info.size, createdAt: info.mtime.toISOString() };
    })
    .sort((a, b) => order(b.name).localeCompare(order(a.name)));
}

/** True when there is no backup or the newest one is older than two days. */
export function backupStale(lastBackupAt: string | null, now = Date.now()): boolean {
  if (!lastBackupAt) return true;
  const time = Date.parse(lastBackupAt);
  return !Number.isFinite(time) || now - time > BACKUP_STALE_MS;
}

export function backupStatus() {
  const backups = listBackups();
  let databaseBytes = 0;
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      databaseBytes += statSync(DB_PATH + suffix).size;
    } catch {
      // The side files may not exist.
    }
  }
  const lastBackupAt = backups[0]?.createdAt ?? null;
  return {
    databaseBytes,
    backupCount: backups.length,
    lastBackupAt,
    stale: backupStale(lastBackupAt),
    backups,
  };
}

/** Open a backup file read-only and test that it holds a healthy game database. */
export function checkBackup(rawName: unknown): { ok: true; name: string; tables: number; players: number; saves: number } {
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!BACKUP_NAME.test(name)) throw new RuleError("Choose a valid backup file.");
  const source = resolve(BACKUP_DIR, name);
  if (!existsSync(source)) throw new RuleError("That backup file was not found.", 404);
  let copy: DatabaseSync | null = null;
  try {
    copy = new DatabaseSync(source, { readOnly: true });
    const verdict = copy.prepare("PRAGMA integrity_check").get() as Record<string, unknown> | undefined;
    if (String(Object.values(verdict ?? {})[0] ?? "").toLowerCase() !== "ok") {
      throw new RuleError("The backup failed its integrity check.", 422);
    }
    const tables = (
      copy.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]
    ).map((row) => row.name);
    if (!tables.includes("players") || !tables.includes("saves")) {
      throw new RuleError("This file is not a game backup.", 422);
    }
    const count = (table: "players" | "saves") =>
      Number((copy!.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n);
    return { ok: true, name, tables: tables.length, players: count("players"), saves: count("saves") };
  } catch (error) {
    if (error instanceof RuleError) throw error;
    throw new RuleError("This backup file cannot be opened.", 422);
  } finally {
    try {
      copy?.close();
    } catch {
      // The test connection is already closed or was never opened.
    }
  }
}

/** Copy a backup snapshot back into the live database. Admin login stays as is. */
export function restoreBackup(rawName: unknown): { ok: true; restored: string; safetyBackup: string | null } {
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (!BACKUP_NAME.test(name)) throw new RuleError("Choose a valid backup file.");
  const source = resolve(BACKUP_DIR, name);
  if (!existsSync(source)) throw new RuleError("That backup file was not found.", 404);
  const safetyBackup = backupDatabase();
  if (!safetyBackup) throw new RuleError("Could not save a safety backup. Restore cancelled.", 500);
  const quote = (id: string) => `"${id.replace(/"/g, '""')}"`;
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec(`ATTACH DATABASE '${source.replace(/'/g, "''")}' AS restore_db`);
  try {
    db.exec("BEGIN IMMEDIATE");
    const mainTables = (
      db.prepare("SELECT name FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]
    ).map((r) => r.name);
    const sourceTables = new Set(
      (
        db.prepare("SELECT name FROM restore_db.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as {
          name: string;
        }[]
      ).map((r) => r.name),
    );
    const keep = new Set(["admin_settings", "admin_sessions"]);
    for (const table of mainTables) {
      if (keep.has(table) || !sourceTables.has(table)) continue;
      const mainCols = (
        db.prepare(`PRAGMA main.table_info(${quote(table)})`).all() as { name: string }[]
      ).map((c) => c.name);
      const sourceCols = new Set(
        (db.prepare(`PRAGMA restore_db.table_info(${quote(table)})`).all() as { name: string }[]).map((c) => c.name),
      );
      const shared = mainCols.filter((col) => sourceCols.has(col));
      db.exec(`DELETE FROM main.${quote(table)}`);
      if (shared.length > 0) {
        const cols = shared.map(quote).join(", ");
        db.exec(`INSERT INTO main.${quote(table)} (${cols}) SELECT ${cols} FROM restore_db.${quote(table)}`);
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // The original error is the useful one.
    }
    throw error;
  } finally {
    try {
      db.exec("DETACH DATABASE restore_db");
    } catch {
      // The restore may have failed before the attach finished.
    }
    try {
      db.exec("PRAGMA foreign_keys = ON");
    } catch {
      // Connection state is fine for the next query.
    }
  }
  return { ok: true, restored: name, safetyBackup };
}

backupDatabase();
setInterval(backupDatabase, BACKUP_INTERVAL_MS).unref();

export function resetPlayerData(playerId: string) {
  const tables = [
    "pending_replies",
    "pending_hr_complaints",
    "pending_trainings",
    "hustle_trainings",
    "hustle_licenses",
    "business_statements",
    "business_registrations",
    "board_minutes",
    "board_documents",
    "board_action_items",
    "board_agenda_items",
    "board_participants",
    "board_meetings",
    "messages",
    "memories",
    "work_tasks",
    "performance_reviews",
    "post_likes",
    "posts",
    "game_events",
    "notifications",
    "calendar_events",
    "applications",
    "transactions",
    "ledger_accounts",
    "relationships",
    "employments",
    "shareholdings",
    "player_assets",
    "player_bills",
    "player_skills",
    "player_trades",
    "loans",
    "saves",
    "characters",
  ];
  for (const t of tables) {
    try {
      db.prepare(`DELETE FROM ${t} WHERE player_id = ?`).run(playerId);
    } catch {
      // table may not have a player_id column (shareholdings)
    }
  }
  db.prepare("DELETE FROM players WHERE id = ?").run(playerId);
}
