-- ========================================================
-- Production Wallet, Transactions & Auth Migration
-- PostgreSQL 14+
-- ========================================================

-- Ensure users table has zero default balance and telegram_username
ALTER TABLE users 
  ALTER COLUMN balance SET DEFAULT 0.0000;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS telegram_username VARCHAR(100) NULL;

-- Production transactions table
CREATE TABLE IF NOT EXISTS transactions (
  id BIGSERIAL PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bill_number VARCHAR(64) UNIQUE NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  currency VARCHAR(4) NOT NULL DEFAULT 'USD',
  payment_method VARCHAR(32) NOT NULL,
  md5_hash VARCHAR(64),
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending, success, expired, failed
  created_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() AT TIME ZONE 'UTC'),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  completed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_txn_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_txn_bill ON transactions(bill_number);
CREATE INDEX IF NOT EXISTS idx_txn_status ON transactions(status);
