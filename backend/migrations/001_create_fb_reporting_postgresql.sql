-- ========================================================
-- Module: FB-REPORT (Case Management System)
-- Database Migration: PostgreSQL (Production Ready)
-- ========================================================

-- ១. បង្កើត ENUM Types សម្រាប់ជម្រើសថេរ
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'report_category_type') THEN
        CREATE TYPE report_category_type AS ENUM (
            'impersonation',
            'policy_violation',
            'intellectual_property'
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'case_status_type') THEN
        CREATE TYPE case_status_type AS ENUM (
            'submitted',
            'under_review',
            'action_required',
            'referred_to_meta',
            'resolved',
            'rejected'
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'evidence_format_type') THEN
        CREATE TYPE evidence_format_type AS ENUM (
            'url',
            'screenshot',
            'document'
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'case_event_type') THEN
        CREATE TYPE case_event_type AS ENUM (
            'case_created',
            'evidence_added',
            'status_changed',
            'referred',
            'resolved'
        );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'review_result_type') THEN
        CREATE TYPE review_result_type AS ENUM (
            'valid_basis',
            'insufficient_evidence',
            'out_of_scope'
        );
    END IF;
END $$;

-- ២. តារាង reporting_cases (តារាងមេសម្រាប់រក្សាទុកករណី)
CREATE TABLE IF NOT EXISTS reporting_cases (
    id BIGSERIAL PRIMARY KEY,
    case_number VARCHAR(32) NOT NULL UNIQUE,
    user_id VARCHAR(64) NOT NULL,
    target_url TEXT NOT NULL,
    report_type report_category_type NOT NULL,
    description TEXT NOT NULL,
    impersonated_entity VARCHAR(255) NULL,
    violation_category VARCHAR(100) NULL,
    infringement_type VARCHAR(50) NULL,
    original_work_url TEXT NULL,
    fee DECIMAL(10, 4) NOT NULL DEFAULT 5.0000,
    status case_status_type NOT NULL DEFAULT 'submitted',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() AT TIME ZONE 'UTC'),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() AT TIME ZONE 'UTC'),
    resolved_at TIMESTAMP WITH TIME ZONE NULL,
    
    -- កំណត់ Foreign Key ទៅកាន់តារាង users
    CONSTRAINT fk_reporting_cases_user 
        FOREIGN KEY (user_id) 
        REFERENCES users(id) 
        ON DELETE CASCADE
);

-- បង្កើត Indexes សម្រាប់ queries រត់បានលឿន
CREATE INDEX IF NOT EXISTS idx_cases_case_number ON reporting_cases(case_number);
CREATE INDEX IF NOT EXISTS idx_cases_user_id ON reporting_cases(user_id);
CREATE INDEX IF NOT EXISTS idx_cases_status ON reporting_cases(status);
CREATE INDEX IF NOT EXISTS idx_cases_created_at ON reporting_cases(created_at);

-- ៣. តារាង reporting_evidence (សម្រាប់រក្សាទុកឯកសារភស្តុតាង)
CREATE TABLE IF NOT EXISTS reporting_evidence (
    id BIGSERIAL PRIMARY KEY,
    case_id BIGINT NOT NULL,
    evidence_type evidence_format_type NOT NULL,
    secure_storage_key TEXT NOT NULL,
    description TEXT,
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() AT TIME ZONE 'UTC'),
    
    CONSTRAINT fk_reporting_evidence_case 
        FOREIGN KEY (case_id) 
        REFERENCES reporting_cases(id) 
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_evidence_case_id ON reporting_evidence(case_id);

-- ៤. តារាង reporting_case_events (សម្រាប់កត់ត្រាប្រវត្តិ Audit Trail)
CREATE TABLE IF NOT EXISTS reporting_case_events (
    id BIGSERIAL PRIMARY KEY,
    case_id BIGINT NOT NULL,
    actor_id VARCHAR(64) NOT NULL,
    event_type case_event_type NOT NULL,
    event_note TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() AT TIME ZONE 'UTC'),
    
    CONSTRAINT fk_case_events_case 
        FOREIGN KEY (case_id) 
        REFERENCES reporting_cases(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_case_events_actor 
        FOREIGN KEY (actor_id) 
        REFERENCES users(id) 
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_events_case_id ON reporting_case_events(case_id);

-- ៥. តារាង reporting_reviews (សម្រាប់ Admin/Support ពិនិត្យករណី)
CREATE TABLE IF NOT EXISTS reporting_reviews (
    id BIGSERIAL PRIMARY KEY,
    case_id BIGINT NOT NULL,
    reviewer_id VARCHAR(64) NOT NULL,
    review_result review_result_type NOT NULL,
    review_note TEXT,
    reviewed_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() AT TIME ZONE 'UTC'),
    
    CONSTRAINT fk_case_reviews_case 
        FOREIGN KEY (case_id) 
        REFERENCES reporting_cases(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_case_reviews_reviewer 
        FOREIGN KEY (reviewer_id) 
        REFERENCES users(id) 
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_reviews_case_id ON reporting_reviews(case_id);
