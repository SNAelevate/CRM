-- ─────────────────────────────────────────────────────────────────────────────
-- SMB Connect CRM — schema
-- Export-led medical-device sales: enquiry → qualification → sample → quote →
-- country registration → tender/PO → shipment → service.
-- ─────────────────────────────────────────────────────────────────────────────

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  name            TEXT NOT NULL,
  role            TEXT NOT NULL CHECK (role IN ('admin','manager','agent','client')),
  title           TEXT,
  phone           TEXT,
  initials        TEXT,
  account_id      TEXT REFERENCES accounts(id),
  territory       TEXT,
  languages       TEXT DEFAULT '["English"]',
  active          INTEGER NOT NULL DEFAULT 1,
  last_login_at   TEXT,
  created_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
  id                  TEXT PRIMARY KEY,
  name                TEXT NOT NULL,
  type                TEXT NOT NULL CHECK (type IN ('distributor','ministry','ngo','hospital','dealer','prospect')),
  country             TEXT NOT NULL,
  country_code        TEXT,
  region              TEXT NOT NULL,
  city                TEXT,
  tier                TEXT CHECK (tier IN ('key','growth','standard','watch')),
  currency            TEXT DEFAULT 'USD',
  registration_status TEXT,          -- Registered / Dossier submitted / Not started
  registration_note   TEXT,
  owner_id            TEXT REFERENCES users(id),
  website             TEXT,
  phone               TEXT,
  email               TEXT,
  incoterm            TEXT,
  payment_terms       TEXT,
  credit_limit_usd    INTEGER DEFAULT 0,
  lifetime_value_usd  INTEGER DEFAULT 0,
  health              INTEGER DEFAULT 70,
  onboarded_at        TEXT,
  created_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id          TEXT PRIMARY KEY,
  account_id  TEXT REFERENCES accounts(id),
  name        TEXT NOT NULL,
  title       TEXT,
  email       TEXT,
  phone       TEXT,
  whatsapp    TEXT,
  country     TEXT,
  language    TEXT DEFAULT 'English',
  is_primary  INTEGER DEFAULT 0,
  opt_in      INTEGER DEFAULT 1,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leads (
  id               TEXT PRIMARY KEY,
  ref              TEXT NOT NULL UNIQUE,
  account_id       TEXT REFERENCES accounts(id),
  contact_id       TEXT REFERENCES contacts(id),
  contact_name     TEXT NOT NULL,
  company          TEXT,
  email            TEXT,
  phone            TEXT,
  country          TEXT NOT NULL,
  region           TEXT NOT NULL,
  buyer_type       TEXT,              -- distributor / ministry / ngo / hospital
  channel          TEXT NOT NULL CHECK (channel IN ('whatsapp','email','webform','phone','exhibition','referral','portal')),
  source_detail    TEXT,
  subject          TEXT,
  requirement      TEXT,
  products         TEXT DEFAULT '[]', -- JSON array of SKUs
  quantity         INTEGER,
  value_usd        INTEGER DEFAULT 0,
  stage            TEXT NOT NULL,     -- new / qualified / sample / quotation / registration / negotiation / won / lost
  status           TEXT NOT NULL DEFAULT 'open',  -- open / won / lost / parked
  lost_reason      TEXT,
  score            INTEGER DEFAULT 0,
  intent           TEXT,              -- classified intent
  priority         TEXT DEFAULT 'normal',
  owner_id         TEXT REFERENCES users(id),
  regulatory_note  TEXT,
  incoterm         TEXT,
  tags             TEXT DEFAULT '[]',
  ai_handled       INTEGER DEFAULT 0,
  ai_confidence    REAL DEFAULT 0,
  escalated        INTEGER DEFAULT 0,
  created_at       TEXT NOT NULL,
  first_response_at TEXT,
  sla_due_at       TEXT,
  last_activity_at TEXT,
  next_action      TEXT,
  next_action_at   TEXT,
  closed_at        TEXT
);
CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage);
CREATE INDEX IF NOT EXISTS idx_leads_owner ON leads(owner_id);
CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at);

CREATE TABLE IF NOT EXISTS messages (
  id            TEXT PRIMARY KEY,
  lead_id       TEXT REFERENCES leads(id) ON DELETE CASCADE,
  ticket_id     TEXT REFERENCES tickets(id) ON DELETE CASCADE,
  channel       TEXT NOT NULL,
  direction     TEXT NOT NULL CHECK (direction IN ('in','out')),
  author_type   TEXT NOT NULL CHECK (author_type IN ('contact','agent','ai','system')),
  author_name   TEXT,
  subject       TEXT,
  body          TEXT NOT NULL,
  language      TEXT DEFAULT 'English',
  attachments   TEXT DEFAULT '[]',
  delivery      TEXT DEFAULT 'delivered',  -- queued / sent / delivered / read / failed
  ai_generated  INTEGER DEFAULT 0,
  ai_confidence REAL,
  approved_by   TEXT,
  template_id   TEXT,
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_lead ON messages(lead_id, created_at);

CREATE TABLE IF NOT EXISTS activities (
  id          TEXT PRIMARY KEY,
  lead_id     TEXT,
  account_id  TEXT,
  ticket_id   TEXT,
  type        TEXT NOT NULL,     -- stage_change / note / call / assignment / automation / ai_reply / document / order / sla
  actor_type  TEXT NOT NULL,     -- user / ai / system / contact
  actor_name  TEXT,
  summary     TEXT NOT NULL,
  detail      TEXT,
  meta        TEXT DEFAULT '{}',
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activities_lead ON activities(lead_id, created_at);

CREATE TABLE IF NOT EXISTS tickets (
  id           TEXT PRIMARY KEY,
  ref          TEXT NOT NULL UNIQUE,
  account_id   TEXT REFERENCES accounts(id),
  lead_id      TEXT REFERENCES leads(id),
  contact_name TEXT,
  subject      TEXT NOT NULL,
  description  TEXT,
  category     TEXT NOT NULL,   -- product_complaint / documentation / logistics / regulatory / order / training
  severity     TEXT NOT NULL,   -- critical / high / normal / low
  status       TEXT NOT NULL,   -- open / in_progress / awaiting_customer / resolved / closed
  channel      TEXT,
  assignee_id  TEXT REFERENCES users(id),
  batch_ref    TEXT,
  capa_ref     TEXT,
  qms_flag     INTEGER DEFAULT 0,
  sla_due_at   TEXT,
  breached     INTEGER DEFAULT 0,
  created_at   TEXT NOT NULL,
  updated_at   TEXT,
  resolved_at  TEXT
);

CREATE TABLE IF NOT EXISTS products (
  id              TEXT PRIMARY KEY,
  sku             TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  family          TEXT NOT NULL,
  description     TEXT,
  unit            TEXT DEFAULT 'piece',
  moq             INTEGER,
  lead_time_days  INTEGER,
  list_price_usd  REAL,
  shelf_life      TEXT,
  sterilisation   TEXT,
  approvals       TEXT DEFAULT '[]',
  hs_code         TEXT,
  active          INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS orders (
  id            TEXT PRIMARY KEY,
  ref           TEXT NOT NULL UNIQUE,
  account_id    TEXT REFERENCES accounts(id),
  lead_id       TEXT REFERENCES leads(id),
  type          TEXT NOT NULL DEFAULT 'order',  -- quotation / proforma / order
  status        TEXT NOT NULL,                  -- draft / sent / accepted / in_production / shipped / delivered / closed
  items         TEXT DEFAULT '[]',
  total_usd     INTEGER DEFAULT 0,
  incoterm      TEXT,
  payment_terms TEXT,
  po_ref        TEXT,
  carrier       TEXT,
  awb           TEXT,
  port_of_loading TEXT,
  destination   TEXT,
  eta           TEXT,
  shipped_at    TEXT,
  created_at    TEXT NOT NULL,
  valid_until   TEXT
);

CREATE TABLE IF NOT EXISTS documents (
  id          TEXT PRIMARY KEY,
  account_id  TEXT REFERENCES accounts(id),
  order_id    TEXT REFERENCES orders(id),
  name        TEXT NOT NULL,
  type        TEXT NOT NULL,   -- coa / ifu / certificate / dossier / invoice / packing_list / catalogue
  product_sku TEXT,
  size_kb     INTEGER,
  issued_at   TEXT,
  expires_at  TEXT,
  visible_to_client INTEGER DEFAULT 1,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS automations (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  description  TEXT,
  trigger      TEXT NOT NULL,
  conditions   TEXT DEFAULT '[]',
  actions      TEXT DEFAULT '[]',
  channel      TEXT,
  enabled      INTEGER DEFAULT 1,
  runs         INTEGER DEFAULT 0,
  success      INTEGER DEFAULT 0,
  last_run_at  TEXT,
  sort_order   INTEGER DEFAULT 0,
  created_by   TEXT,
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS automation_runs (
  id            TEXT PRIMARY KEY,
  automation_id TEXT REFERENCES automations(id),
  lead_id       TEXT,
  ticket_id     TEXT,
  outcome       TEXT NOT NULL,   -- executed / skipped / escalated / failed
  detail        TEXT,
  duration_ms   INTEGER,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS templates (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  channel    TEXT NOT NULL,
  language   TEXT DEFAULT 'English',
  intent     TEXT,
  subject    TEXT,
  body       TEXT NOT NULL,
  variables  TEXT DEFAULT '[]',
  usage_count INTEGER DEFAULT 0,
  approved   INTEGER DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         TEXT PRIMARY KEY,
  actor      TEXT,
  actor_role TEXT,
  action     TEXT NOT NULL,
  entity     TEXT,
  entity_id  TEXT,
  meta       TEXT DEFAULT '{}',
  ip         TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS metrics_daily (
  day              TEXT PRIMARY KEY,
  leads_new        INTEGER DEFAULT 0,
  leads_won        INTEGER DEFAULT 0,
  leads_lost       INTEGER DEFAULT 0,
  whatsapp_in      INTEGER DEFAULT 0,
  email_in         INTEGER DEFAULT 0,
  webform_in       INTEGER DEFAULT 0,
  ai_replies       INTEGER DEFAULT 0,
  human_replies    INTEGER DEFAULT 0,
  avg_first_response_mins REAL DEFAULT 0,
  sla_met          INTEGER DEFAULT 0,
  sla_total        INTEGER DEFAULT 0,
  pipeline_usd     INTEGER DEFAULT 0,
  won_usd          INTEGER DEFAULT 0
);
