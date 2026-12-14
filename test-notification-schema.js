"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migration = fs.readFileSync(
  path.join(__dirname, "database/migrations/001_notification_outbox.sql"),
  "utf8"
);
let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log("PASS: " + name);
}

test("creates immutable notification event snapshots", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS gg_notification_events/);
  assert.match(migration, /event_id TEXT PRIMARY KEY/);
  assert.match(migration, /payload JSONB NOT NULL/);
  assert.match(migration, /integrity_sha256 CHAR\(64\) NOT NULL/);
});

test("restricts supported channels and operating modes", () => {
  assert.match(migration, /channel IN \('SMS','TELEGRAM','EMAIL'\)/);
  assert.match(migration, /mode IN \('HISTORICAL_PREVIEW','DEMO'\)/);
  assert.match(migration, /symbol = 'XAUUSD'/);
});

test("stores destinations only as encrypted bytes with key version", () => {
  assert.match(migration, /destination_ciphertext BYTEA NOT NULL/);
  assert.match(migration, /encryption_key_version TEXT NOT NULL/);
  assert.doesNotMatch(migration, /phone_number\s+TEXT|email_address\s+TEXT|chat_id\s+TEXT/i);
});

test("enforces unique event-channel-recipient idempotency", () => {
  assert.match(migration, /UNIQUE \(event_id, channel, recipient_id\)/);
  assert.match(migration, /idempotency_key TEXT NOT NULL UNIQUE/);
});

test("models bounded attempts, leases and fencing tokens", () => {
  assert.match(migration, /attempts INTEGER NOT NULL DEFAULT 0 CHECK \(attempts >= 0\)/);
  assert.match(migration, /CHECK \(attempts <= max_attempts\)/);
  assert.match(migration, /lease_version BIGINT NOT NULL DEFAULT 0/);
  assert.match(migration, /fencing_token UUID/);
  assert.match(migration, /lease_until TIMESTAMPTZ/);
});

test("requires verified opt-in and prevents enabled revoked preferences", () => {
  assert.match(migration, /destination_verified_at TIMESTAMPTZ/);
  assert.match(migration, /opted_in_at TIMESTAMPTZ/);
  assert.match(migration, /revoked_at IS NULL/);
});

test("creates worker and expiry indexes", () => {
  assert.match(migration, /gg_outbox_claim_idx/);
  assert.match(migration, /gg_outbox_expiry_idx/);
});

test("makes event snapshots and audit records append-only", () => {
  assert.match(migration, /gg_notification_events_immutable/);
  assert.match(migration, /gg_notification_audit_append_only/);
  assert.match(migration, /BEFORE UPDATE OR DELETE/);
});

test("documents that migration alone does not activate delivery", () => {
  assert.match(migration, /does not implement workers, provider calls, encryption/);
  assert.match(migration, /does not implement workers, provider calls, encryption, key management/);
});

console.log("PASSED: " + passed);
console.log("FAILED: 0");
