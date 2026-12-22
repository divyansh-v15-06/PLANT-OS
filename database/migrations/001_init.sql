-- PLANT//OS Initial PostgreSQL Schema
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS plants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS zones (
    id TEXT PRIMARY KEY,
    plant_id TEXT NOT NULL REFERENCES plants(id),
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    plc_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plc_devices (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    zone_id TEXT NOT NULL REFERENCES zones(id),
    host TEXT NOT NULL,
    port INT NOT NULL,
    unit_id INT NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'DISCONNECTED',
    last_seen_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS machines (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    zone_id TEXT NOT NULL REFERENCES zones(id),
    plc_id TEXT NOT NULL REFERENCES plc_devices(id),
    type TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'STOPPED',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    machine_id TEXT NOT NULL REFERENCES machines(id),
    description TEXT NOT NULL DEFAULT '',
    logical_type TEXT NOT NULL,
    data_type TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT '',
    read_only BOOLEAN NOT NULL DEFAULT TRUE,
    plc_id TEXT NOT NULL REFERENCES plc_devices(id),
    modbus_table TEXT NOT NULL,
    modbus_address INT NOT NULL,
    encoding TEXT NOT NULL,
    scale DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    offset_val DOUBLE PRECISION NOT NULL DEFAULT 0.0
);

CREATE TABLE IF NOT EXISTS telemetry (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tag_id TEXT NOT NULL REFERENCES tags(id),
    value DOUBLE PRECISION NOT NULL,
    unit TEXT NOT NULL,
    quality TEXT NOT NULL DEFAULT 'GOOD',
    sim_timestamp TIMESTAMPTZ NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_telemetry_tag_time ON telemetry (tag_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS roles (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS alarms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL,
    machine_id TEXT NOT NULL,
    tag_id TEXT,
    severity TEXT NOT NULL,
    message TEXT NOT NULL,
    trigger_value DOUBLE PRECISION,
    threshold DOUBLE PRECISION,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by TEXT,
    shelved_until TIMESTAMPTZ,
    cleared_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_alarms_status ON alarms (status, severity, triggered_at DESC);

CREATE TABLE IF NOT EXISTS alarm_acknowledgements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alarm_id UUID NOT NULL REFERENCES alarms(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,
    machine_id TEXT,
    severity TEXT NOT NULL DEFAULT 'INFO',
    message TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_events_machine_time ON events (machine_id, created_at DESC);

CREATE TABLE IF NOT EXISTS commands (
    id TEXT PRIMARY KEY,
    machine_id TEXT NOT NULL,
    command TEXT NOT NULL,
    parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
    reason TEXT NOT NULL DEFAULT '',
    idempotency_key TEXT UNIQUE NOT NULL,
    status TEXT NOT NULL,
    requested_by TEXT NOT NULL,
    error_message TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_commands_machine_time ON commands (machine_id, created_at DESC);

CREATE TABLE IF NOT EXISTS command_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    command_id TEXT NOT NULL REFERENCES commands(id) ON DELETE CASCADE,
    attempt_no INT NOT NULL,
    status TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username TEXT NOT NULL,
    role TEXT NOT NULL,
    action TEXT NOT NULL,
    resource TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_user_time ON audit_logs (username, created_at DESC);

CREATE TABLE IF NOT EXISTS production_batches (
    id TEXT PRIMARY KEY,
    recipe_name TEXT NOT NULL,
    status TEXT NOT NULL,
    target_units INT NOT NULL DEFAULT 1000,
    produced_units INT NOT NULL DEFAULT 0,
    rejected_units INT NOT NULL DEFAULT 0,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS batch_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id TEXT NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cip_cycles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phase TEXT NOT NULL,
    status TEXT NOT NULL,
    supply_temp_c DOUBLE PRECISION,
    return_temp_c DOUBLE PRECISION,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS simulation_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    speed DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    status TEXT NOT NULL,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS fault_injections (
    id TEXT PRIMARY KEY,
    fault_type TEXT NOT NULL,
    target_machine_id TEXT NOT NULL,
    injected_by TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cleared_at TIMESTAMPTZ
);
