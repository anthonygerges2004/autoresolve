-- =============================================================================
-- AutoResolve — full PostgreSQL schema
-- =============================================================================
-- Matches Nest/TypeORM entities and raw SQL in:
--   api/src/database/entities/*.ts
--   api/src/gateway/app-data.service.ts
--   api/src/gateway/legacy-api.service.ts (dashboard summary queries)
--
-- Usage (example):
--   1. As a superuser: CREATE DATABASE autoresolve OWNER your_app_user;
--   2. Connect:       \c autoresolve
--   3. Run this file: \i database/autoreolve.sql
--      or: psql -U your_app_user -d autoresolve -f database/autoreolve.sql
--
-- Optional clean reinstall (drops data): uncomment the DROP block at the end
-- of the "Optional teardown" section, run it, then run the CREATE section.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Optional teardown (uncomment to wipe existing objects in this database)
-- -----------------------------------------------------------------------------
-- DROP TABLE IF EXISTS "Search" CASCADE;
-- DROP TABLE IF EXISTS "Payment" CASCADE;
-- DROP TABLE IF EXISTS "Ticket" CASCADE;
-- DROP TABLE IF EXISTS "Vehicle" CASCADE;
-- DROP TABLE IF EXISTS "User" CASCADE;

-- -----------------------------------------------------------------------------
-- "User"
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "User" (
    id SERIAL PRIMARY KEY,
    user_email VARCHAR(255) NOT NULL,
    user_password VARCHAR(255) NOT NULL,
    user_first_name VARCHAR(100) NOT NULL,
    user_last_name VARCHAR(100) NOT NULL,
    user_phone VARCHAR(20) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'user',
    account_balance INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_email_lower ON "User" (LOWER(user_email));

COMMENT ON TABLE "User" IS 'Accounts; roles include user, admin, sub_admin';

-- -----------------------------------------------------------------------------
-- "Vehicle"
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Vehicle" (
    vehicle_id SERIAL PRIMARY KEY,
    plate_number VARCHAR(20) NOT NULL,
    vehicle_make VARCHAR(100) NOT NULL,
    vehicle_year INTEGER NOT NULL,
    vehicle_color VARCHAR(50) NOT NULL,
    vehicle_registration_status VARCHAR(50) NOT NULL,
    is_locked BOOLEAN NOT NULL DEFAULT FALSE,
    vehicle_owner_id INTEGER NOT NULL,
    vehicle_owner_name VARCHAR(100) NOT NULL,
    vehicle_owner_number VARCHAR(20) NOT NULL,
    CONSTRAINT fk_vehicle_owner FOREIGN KEY (vehicle_owner_id) REFERENCES "User" (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_vehicle_owner_id ON "Vehicle" (vehicle_owner_id);

COMMENT ON TABLE "Vehicle" IS 'Registered vehicles; plate matching uses REGEXP_REPLACE in app';

-- -----------------------------------------------------------------------------
-- "Ticket"
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Ticket" (
    ticket_id SERIAL PRIMARY KEY,
    vehicle_id INTEGER NOT NULL,
    ticket_description TEXT NOT NULL,
    ticket_location VARCHAR(255) NOT NULL,
    ticket_amount INTEGER NOT NULL,
    ticket_status VARCHAR(32) NOT NULL DEFAULT 'unpaid',
    ticket_due_date DATE NULL,
    ticket_issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_ticket_vehicle FOREIGN KEY (vehicle_id) REFERENCES "Vehicle" (vehicle_id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ticket_vehicle_id ON "Ticket" (vehicle_id);
CREATE INDEX IF NOT EXISTS idx_ticket_issued_at ON "Ticket" (ticket_issued_at DESC);

COMMENT ON COLUMN "Ticket".ticket_status IS 'e.g. unpaid, paid';

-- -----------------------------------------------------------------------------
-- "Payment"
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Payment" (
    payment_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    ticket_id INTEGER NOT NULL,
    payment_amount INTEGER NOT NULL,
    currency VARCHAR(16) NOT NULL DEFAULT 'USD',
    method VARCHAR(64) NOT NULL DEFAULT 'card',
    payment_status VARCHAR(32) NOT NULL DEFAULT 'completed',
    payment_created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    payment_completed_at TIMESTAMPTZ NULL,
    CONSTRAINT fk_payment_user FOREIGN KEY (user_id) REFERENCES "User" (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_payment_ticket FOREIGN KEY (ticket_id) REFERENCES "Ticket" (ticket_id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_payment_user_created ON "Payment" (user_id, payment_created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_ticket ON "Payment" (ticket_id);

COMMENT ON COLUMN "Payment".payment_status IS 'e.g. completed';

-- -----------------------------------------------------------------------------
-- "Search" (plate lookup history; also created at runtime if missing)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "Search" (
    search_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    plate_number VARCHAR(64) NOT NULL,
    vehicle_id INTEGER NULL,
    searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_search_user FOREIGN KEY (user_id) REFERENCES "User" (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_search_vehicle FOREIGN KEY (vehicle_id) REFERENCES "Vehicle" (vehicle_id)
        ON UPDATE CASCADE ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_search_user_searched ON "Search" (user_id, searched_at DESC);
CREATE INDEX IF NOT EXISTS idx_search_vehicle_id ON "Search" (vehicle_id);

COMMENT ON TABLE "Search" IS 'Per-user plate search history for dashboard';

-- =============================================================================
-- End of schema
-- =============================================================================
