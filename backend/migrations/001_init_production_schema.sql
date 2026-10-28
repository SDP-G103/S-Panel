-- ========================================================
-- Project S-Panel: Production Schema Migration
-- Database: PostgreSQL 14+
-- ========================================================

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    telegram_username VARCHAR(100),
    balance DECIMAL(12, 4) NOT NULL DEFAULT 0.0000,
    role VARCHAR(20) NOT NULL DEFAULT 'user',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() AT TIME ZONE 'UTC'),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() AT TIME ZONE 'UTC')
);

-- 2. Transactions Table
CREATE TABLE IF NOT EXISTS transactions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    bill_number VARCHAR(64) UNIQUE NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    currency VARCHAR(4) NOT NULL DEFAULT 'USD',
    payment_method VARCHAR(32) NOT NULL DEFAULT 'KHQR',
    md5_hash VARCHAR(64),
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending', 'success', 'expired', 'failed'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() AT TIME ZONE 'UTC'),
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_txn_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_txn_bill ON transactions(bill_number);
CREATE INDEX IF NOT EXISTS idx_txn_status ON transactions(status);
