-- ========================================================
-- Module: FB-REPORT (Case Management System)
-- Database Migration: MySQL / MariaDB Compatibility
-- ========================================================

CREATE TABLE IF NOT EXISTS reporting_cases (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    case_number VARCHAR(32) NOT NULL UNIQUE,
    user_id VARCHAR(64) NOT NULL,
    target_url TEXT NOT NULL,
    report_type ENUM('impersonation', 'policy_violation', 'intellectual_property') NOT NULL,
    description TEXT NOT NULL,
    impersonated_entity VARCHAR(255) NULL,
    violation_category VARCHAR(100) NULL,
    infringement_type VARCHAR(50) NULL,
    original_work_url TEXT NULL,
    fee DECIMAL(10, 4) NOT NULL DEFAULT 5.0000,
    status ENUM('submitted', 'under_review', 'action_required', 'referred_to_meta', 'resolved', 'rejected') NOT NULL DEFAULT 'submitted',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL,
    
    INDEX idx_cases_case_number (case_number),
    INDEX idx_cases_user_id (user_id),
    INDEX idx_cases_status (status),
    INDEX idx_cases_created_at (created_at),
    
    CONSTRAINT fk_reporting_cases_user 
        FOREIGN KEY (user_id) 
        REFERENCES users(id) 
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reporting_evidence (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    case_id BIGINT NOT NULL,
    evidence_type ENUM('url', 'screenshot', 'document') NOT NULL,
    secure_storage_key TEXT NOT NULL,
    description TEXT,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_evidence_case_id (case_id),
    
    CONSTRAINT fk_reporting_evidence_case 
        FOREIGN KEY (case_id) 
        REFERENCES reporting_cases(id) 
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reporting_case_events (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    case_id BIGINT NOT NULL,
    actor_id VARCHAR(64) NOT NULL,
    event_type ENUM('case_created', 'evidence_added', 'status_changed', 'referred', 'resolved') NOT NULL,
    event_note TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_events_case_id (case_id),
    
    CONSTRAINT fk_case_events_case 
        FOREIGN KEY (case_id) 
        REFERENCES reporting_cases(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_case_events_actor 
        FOREIGN KEY (actor_id) 
        REFERENCES users(id) 
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reporting_reviews (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    case_id BIGINT NOT NULL,
    reviewer_id VARCHAR(64) NOT NULL,
    review_result ENUM('valid_basis', 'insufficient_evidence', 'out_of_scope') NOT NULL,
    review_note TEXT,
    reviewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_reviews_case_id (case_id),
    
    CONSTRAINT fk_case_reviews_case 
        FOREIGN KEY (case_id) 
        REFERENCES reporting_cases(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_case_reviews_reviewer 
        FOREIGN KEY (reviewer_id) 
        REFERENCES users(id) 
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
