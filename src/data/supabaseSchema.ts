export const SUPABASE_SQL_SCHEMA = `-- =========================================================
-- JOB CARD – FIELD SERVICES: SUPABASE POSTGRESQL SCHEMA (IDEMPOTENT & SAFE)
-- Office: No.27, Somathalagala Mawatha, Gangodawila, Nugegoda | Tel: 0112866836
-- =========================================================

-- 1. Create Enums Safely
DO $$ BEGIN
  CREATE TYPE lifecycle_status AS ENUM (
    'IN_PROGRESS',
    'PENDING_CUSTOMER_DOC',
    'PENDING_CUSTOMER_APPROVAL',
    'PENDING_SPARE_PARTS',
    'CLOSED'
  );
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE job_mode AS ENUM (
    'PURE_DIGITAL',
    'HYBRID_HARD_COPY'
  );
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE gdrive_sync_status AS ENUM (
    'NOT_SYNCED',
    'PENDING',
    'SYNCED'
  );
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- 2. Customers Table
CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Customer Contacts Table
CREATE TABLE IF NOT EXISTS customer_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  contact_person TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  designation TEXT,
  is_primary BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Engineers Table
CREATE TABLE IF NOT EXISTS engineers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  phone TEXT,
  email TEXT,
  specialization TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. Job Cards Table
CREATE TABLE IF NOT EXISTS job_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sequence_number INT NOT NULL,
  year INT NOT NULL,
  month VARCHAR(2) NOT NULL,
  job_card_number TEXT UNIQUE NOT NULL,
  status lifecycle_status NOT NULL DEFAULT 'IN_PROGRESS',
  mode job_mode NOT NULL DEFAULT 'PURE_DIGITAL',
  
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_address TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  contact_email TEXT,
  
  complaint_nature TEXT NOT NULL,
  logged_date DATE NOT NULL DEFAULT CURRENT_DATE,
  logged_time TIME NOT NULL DEFAULT CURRENT_TIME,
  attended_date DATE,
  attended_time TIME,
  completed_date DATE,
  completed_time TIME,
  
  status_summary TEXT,
  spare_parts_required TEXT,
  spare_parts_status TEXT DEFAULT 'NOT_REQUIRED',
  
  -- Customer Confirmation (Digital Copy)
  confirmation_person_name TEXT,
  confirmation_designation TEXT,
  confirmation_remarks TEXT,
  confirmed_at TIMESTAMPTZ,
  
  -- Hard-Copy Mode Metadata
  hard_copy_file_name TEXT,
  hard_copy_file_url TEXT,
  hard_copy_file_size INT,
  hard_copy_mime_type TEXT,
  hard_copy_uploaded_at TIMESTAMPTZ,
  
  -- Google Drive Folder Mapping
  drive_folder_path TEXT NOT NULL,
  drive_folder_id TEXT,
  drive_file_id TEXT,
  drive_sync_status gdrive_sync_status DEFAULT 'PENDING',
  drive_synced_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 6. Job Card Engineers (M:N Allocation)
CREATE TABLE IF NOT EXISTS job_card_engineers (
  job_card_id UUID NOT NULL REFERENCES job_cards(id) ON DELETE CASCADE,
  engineer_id UUID NOT NULL REFERENCES engineers(id) ON DELETE CASCADE,
  allocated_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (job_card_id, engineer_id)
);

-- 7. Job Card Work Steps
CREATE TABLE IF NOT EXISTS job_card_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_card_id UUID NOT NULL REFERENCES job_cards(id) ON DELETE CASCADE,
  step_order INT NOT NULL,
  description TEXT NOT NULL,
  completed BOOLEAN DEFAULT true,
  logged_at TIMESTAMPTZ DEFAULT now()
);

-- 8. Enable Row Level Security (RLS) and Safe Policies
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE engineers ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_card_engineers ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_card_steps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access" ON customers;
DROP POLICY IF EXISTS "Allow public write access" ON customers;
CREATE POLICY "Allow public read access" ON customers FOR SELECT USING (true);
CREATE POLICY "Allow public write access" ON customers FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow public read access" ON engineers;
DROP POLICY IF EXISTS "Allow public write access" ON engineers;
CREATE POLICY "Allow public read access" ON engineers FOR SELECT USING (true);
CREATE POLICY "Allow public write access" ON engineers FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow public read access" ON job_cards;
DROP POLICY IF EXISTS "Allow public write access" ON job_cards;
CREATE POLICY "Allow public read access" ON job_cards FOR SELECT USING (true);
CREATE POLICY "Allow public write access" ON job_cards FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow public read access" ON job_card_engineers;
DROP POLICY IF EXISTS "Allow public write access" ON job_card_engineers;
CREATE POLICY "Allow public read access" ON job_card_engineers FOR SELECT USING (true);
CREATE POLICY "Allow public write access" ON job_card_engineers FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow public read access" ON job_card_steps;
DROP POLICY IF EXISTS "Allow public write access" ON job_card_steps;
CREATE POLICY "Allow public read access" ON job_card_steps FOR SELECT USING (true);
CREATE POLICY "Allow public write access" ON job_card_steps FOR ALL USING (true);
`;
