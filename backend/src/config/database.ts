import dotenv from 'dotenv';
dotenv.config();

/**
 * Database connection configuration for PostgreSQL
 * When deployed on VPS with PostgreSQL, this pool connects directly using DATABASE_URL.
 */
export const dbConfig = {
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:password@localhost:5432/spanel_db',
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
};

export default dbConfig;
