-- MasterTech Connect initial schema for Cloudflare D1.
-- Derived from actual Base44 API exports (app ID: 6a1c741fd48b351a9eb746ea).

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'fieldtech',  -- admin | mastertech | fieldtech
  created_date TEXT NOT NULL DEFAULT (datetime('now')),
  updated_date TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);

CREATE TABLE work_orders (
  id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL,
  customer_address TEXT,
  customer_city_state_zip TEXT,
  customer_phone TEXT,
  appliance_type TEXT,
  appliance_brand TEXT,
  appliance_model TEXT,
  appliance_serial TEXT,
  scheduled_date TEXT,
  scheduled_time TEXT,
  status TEXT NOT NULL DEFAULT 'Upcoming',     -- Upcoming | In Progress | Completed | Cancelled
  priority TEXT DEFAULT 'Normal',              -- Normal | Urgent | Follow-up
  assigned_field_tech TEXT,
  assigned_master_tech TEXT,
  notes TEXT,
  checklist TEXT,                              -- JSON array of {task, completed}
  file_urls TEXT,                              -- JSON array of strings
  external_job_id TEXT,
  source_software TEXT,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_by_id TEXT,
  created_date TEXT NOT NULL DEFAULT (datetime('now')),
  updated_date TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_wo_status ON work_orders(status);
CREATE INDEX idx_wo_customer ON work_orders(customer_name);
CREATE INDEX idx_wo_date ON work_orders(scheduled_date);
CREATE INDEX idx_wo_created ON work_orders(created_date DESC);

CREATE TABLE damage_reports (
  id TEXT PRIMARY KEY,
  work_order_id TEXT,
  work_order_ref TEXT,
  customer_name TEXT,
  damage_description TEXT,
  affected_items TEXT,
  severity TEXT DEFAULT 'Medium',
  status TEXT NOT NULL DEFAULT 'Submitted',    -- Submitted | Reviewed | Resolved
  root_cause TEXT,
  additional_notes TEXT,
  photo_urls TEXT,                             -- JSON array
  reported_by TEXT,
  visit_date TEXT,
  notion_page_id TEXT,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_by_id TEXT,
  created_date TEXT NOT NULL DEFAULT (datetime('now')),
  updated_date TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_dr_wo ON damage_reports(work_order_id);

CREATE TABLE learning_reports (
  id TEXT PRIMARY KEY,
  work_order_id TEXT,
  work_order_ref TEXT,
  customer_name TEXT,
  appliance_type TEXT,
  resolution_summary TEXT,
  root_cause TEXT,
  steps_taken TEXT,
  key_takeaways TEXT,
  sent_by TEXT,
  sent_to TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  read_at TEXT,
  photo_urls TEXT,                             -- JSON array
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_by_id TEXT,
  created_date TEXT NOT NULL DEFAULT (datetime('now')),
  updated_date TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_lr_created ON learning_reports(created_date DESC);

CREATE TABLE assist_requests (
  id TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open',         -- Open | In Progress | Resolved
  requester_id TEXT,
  assigned_to_id TEXT,
  sent_to TEXT,
  created_by TEXT,
  created_by_id TEXT,
  created_date TEXT NOT NULL DEFAULT (datetime('now')),
  updated_date TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_ar_status ON assist_requests(status);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  recipient_email TEXT NOT NULL,
  message TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  related_entity TEXT,
  related_id TEXT,
  created_by TEXT,
  created_by_id TEXT,
  created_date TEXT NOT NULL DEFAULT (datetime('now')),
  updated_date TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_notif_recipient ON notifications(recipient_email);
