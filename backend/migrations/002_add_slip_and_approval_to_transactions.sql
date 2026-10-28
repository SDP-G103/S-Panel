-- ========================================================
-- Module: Payment Slips & Admin Review Workflow
-- Database Migration: PostgreSQL 14+
-- ========================================================

ALTER TABLE transactions 
  ADD COLUMN IF NOT EXISTS slip_url TEXT,
  ADD COLUMN IF NOT EXISTS reviewer_note TEXT,
  ADD COLUMN IF NOT EXISTS approved_by BIGINT REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE;

CREATE INDEX IF NOT EXISTS idx_txn_approved_by ON transactions(approved_by);
