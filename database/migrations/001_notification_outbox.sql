-- GoldGuard notification persistence schema V1.0
-- PostgreSQL reference migration only. Not connected to any deployed database.
-- Recipient destinations must be application-encrypted before insertion.

BEGIN;

CREATE TABLE IF NOT EXISTS gg_notification_events (
  event_id TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL CHECK (schema_version > 0),
  event_type TEXT NOT NULL CHECK (event_type IN ('SIGNAL_READY','SIGNAL_CANCELLED','SIGNAL_EXPIRED','SYSTEM_STATUS')),
  symbol TEXT NOT NULL CHECK (symbol = 'XAUUSD'),
  mode TEXT NOT NULL CHECK (mode IN ('HISTORICAL_PREVIEW','DEMO')),
  payload JSONB NOT NULL,
  integrity_sha256 CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  inserted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (expires_at > created_at)
);

CREATE TABLE IF NOT EXISTS gg_channel_preferences (
  recipient_id TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('SMS','TELEGRAM','EMAIL')),
  destination_ciphertext BYTEA NOT NULL,
  encryption_key_version TEXT NOT NULL,
  destination_verified_at TIMESTAMPTZ,
  opted_in_at TIMESTAMPTZ,
  consent_source TEXT,
  policy_version TEXT,
  revoked_at TIMESTAMPTZ,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (recipient_id, channel),
  CHECK (octet_length(destination_ciphertext) > 0),
  CHECK (enabled = FALSE OR (destination_verified_at IS NOT NULL AND opted_in_at IS NOT NULL AND revoked_at IS NULL))
);

CREATE TABLE IF NOT EXISTS gg_notification_outbox (
  outbox_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES gg_notification_events(event_id),
  recipient_id TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('SMS','TELEGRAM','EMAIL')),
  idempotency_key TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL CHECK (state IN ('PENDING','DISPATCHING','RETRY_WAIT','SENT','DELIVERED','FAILED','SUPPRESSED','EXPIRED')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts > 0),
  CHECK (attempts <= max_attempts),
  next_attempt_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  lease_owner TEXT,
  lease_until TIMESTAMPTZ,
  lease_version BIGINT NOT NULL DEFAULT 0 CHECK (lease_version >= 0),
  fencing_token UUID,
  provider_message_id TEXT,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (recipient_id, channel)
    REFERENCES gg_channel_preferences(recipient_id, channel),
  UNIQUE (event_id, channel, recipient_id),
  CHECK (expires_at > created_at),
  CHECK (
    (state = 'DISPATCHING' AND lease_owner IS NOT NULL AND lease_until IS NOT NULL AND fencing_token IS NOT NULL)
    OR
    (state <> 'DISPATCHING')
  )
);

CREATE INDEX IF NOT EXISTS gg_outbox_claim_idx
  ON gg_notification_outbox (next_attempt_at, created_at)
  WHERE state IN ('PENDING','RETRY_WAIT');

CREATE INDEX IF NOT EXISTS gg_outbox_expiry_idx
  ON gg_notification_outbox (expires_at)
  WHERE state IN ('PENDING','RETRY_WAIT','DISPATCHING');

CREATE UNIQUE INDEX IF NOT EXISTS gg_outbox_provider_message_idx
  ON gg_notification_outbox (channel, provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS gg_notification_audit (
  audit_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id TEXT,
  idempotency_key TEXT,
  recipient_id TEXT,
  channel TEXT,
  action TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('SYSTEM','WORKER','USER','ADMIN')),
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB
);

CREATE INDEX IF NOT EXISTS gg_notification_audit_event_idx
  ON gg_notification_audit (event_id, occurred_at);

-- Immutable event snapshots and append-only audit records.
CREATE OR REPLACE FUNCTION gg_reject_immutable_row_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'This GoldGuard record is immutable';
END;
$$;

DROP TRIGGER IF EXISTS gg_notification_events_immutable ON gg_notification_events;
CREATE TRIGGER gg_notification_events_immutable
  BEFORE UPDATE OR DELETE ON gg_notification_events
  FOR EACH ROW EXECUTE FUNCTION gg_reject_immutable_row_change();

DROP TRIGGER IF EXISTS gg_notification_audit_append_only ON gg_notification_audit;
CREATE TRIGGER gg_notification_audit_append_only
  BEFORE UPDATE OR DELETE ON gg_notification_audit
  FOR EACH ROW EXECUTE FUNCTION gg_reject_immutable_row_change();

COMMIT;

-- Worker transactions must claim jobs atomically (for example, SELECT ... FOR UPDATE SKIP LOCKED),
-- increment lease_version and issue a fresh fencing_token. Recheck event status, expiry,
-- channel consent and kill switches immediately before provider dispatch.
-- Never hold a database transaction open during an external provider request.
-- This migration does not implement workers, provider calls, encryption, key management,
-- authenticated webhooks, account binding, consent UI, or POPIA compliance.
