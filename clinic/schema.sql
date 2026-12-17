CREATE TABLE IF NOT EXISTS clinic(id INTEGER PRIMARY KEY CHECK(id=1),name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS staff(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,name TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('Admin','Reception','Doctor','Billing')),salt TEXT NOT NULL,secret TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)));
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,staff_id TEXT NOT NULL REFERENCES staff(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS patients(id TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS appointments(id TEXT PRIMARY KEY,patient_id TEXT NOT NULL REFERENCES patients(id),doctor_id TEXT NOT NULL REFERENCES staff(id),slot TEXT NOT NULL,note TEXT,status TEXT NOT NULL DEFAULT 'Booked' CHECK(status IN ('Booked','Completed')),UNIQUE(doctor_id,slot));
CREATE TABLE IF NOT EXISTS invoices(id TEXT PRIMARY KEY,patient_id TEXT NOT NULL REFERENCES patients(id),total INTEGER NOT NULL CHECK(total>0),paid INTEGER NOT NULL DEFAULT 0 CHECK(paid>=0 AND paid<=total),created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS payments(id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES invoices(id),amount INTEGER NOT NULL CHECK(amount>0),created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,at TEXT NOT NULL,actor TEXT REFERENCES staff(id),event TEXT NOT NULL,subject TEXT);
CREATE INDEX IF NOT EXISTS appointments_doctor ON appointments(doctor_id,slot);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS beds(id TEXT PRIMARY KEY,label TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS admissions(id TEXT PRIMARY KEY,patient_id TEXT NOT NULL REFERENCES patients(id),doctor_id TEXT NOT NULL REFERENCES staff(id),bed_id TEXT NOT NULL REFERENCES beds(id),reason TEXT NOT NULL,admitted_at TEXT NOT NULL,discharged_at TEXT,summary TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS current_admission_by_bed ON admissions(bed_id) WHERE discharged_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS current_admission_by_patient ON admissions(patient_id) WHERE discharged_at IS NULL;
CREATE TABLE IF NOT EXISTS admission_invoices(admission_id TEXT NOT NULL REFERENCES admissions(id),invoice_id TEXT PRIMARY KEY REFERENCES invoices(id));
INSERT OR IGNORE INTO beds VALUES('101-a','General · 101-A'),('101-b','General · 101-B'),('201-a','Observation · 201-A');
CREATE TABLE IF NOT EXISTS invoice_items(id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES invoices(id),category TEXT NOT NULL,description TEXT NOT NULL,quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100),unit_price INTEGER NOT NULL CHECK(unit_price>0));
CREATE INDEX IF NOT EXISTS invoice_items_by_invoice ON invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS payments_by_invoice ON payments(invoice_id);

-- Display identifiers remain stable while existing UUID joins stay intact.
CREATE TABLE IF NOT EXISTS patient_numbers (
  serial INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id TEXT NOT NULL UNIQUE REFERENCES patients(id)
);

-- Fictional prescription workflow; each finalized version is preserved.
CREATE TABLE IF NOT EXISTS prescriptions (
  id TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL REFERENCES appointments(id),
  author_id TEXT NOT NULL REFERENCES staff(id),
  revision INTEGER NOT NULL CHECK(revision>0),
  supersedes_id TEXT REFERENCES prescriptions(id),
  status TEXT NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Final')),
  medications TEXT NOT NULL DEFAULT '[]',
  instructions TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  finalized_at TEXT,
  UNIQUE(appointment_id,revision),
  CHECK((status='Draft' AND finalized_at IS NULL) OR (status='Final' AND finalized_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_prescription_draft_per_appointment ON prescriptions(appointment_id) WHERE status='Draft';
