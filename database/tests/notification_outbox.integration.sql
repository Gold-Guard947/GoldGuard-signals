-- Disposable PostgreSQL integration checks for GoldGuard notification persistence.
-- Entire test runs in a transaction and is rolled back.

BEGIN;

INSERT INTO gg_notification_events (
  event_id, schema_version, event_type, symbol, mode, payload,
  integrity_sha256, created_at, expires_at
) VALUES (
  'ci-event-001', 1, 'SIGNAL_READY', 'XAUUSD', 'DEMO',
  '{"side":"BUY","validation":"APPROVED"}'::jsonb,
  repeat('a', 64), NOW(), NOW() + INTERVAL '15 minutes'
);

INSERT INTO gg_channel_preferences (
  recipient_id, channel, destination_ciphertext, encryption_key_version,
  destination_verified_at, opted_in_at, consent_source, policy_version, enabled
) VALUES (
  'ci-recipient-001', 'TELEGRAM', decode('aabbcc', 'hex'), 'test-key-v1',
  NOW(), NOW(), 'CI_TEST', 'v1', TRUE
);

INSERT INTO gg_notification_outbox (
  event_id, recipient_id, channel, idempotency_key, state,
  attempts, max_attempts, next_attempt_at, expires_at
) VALUES (
  'ci-event-001', 'ci-recipient-001', 'TELEGRAM',
  'ci-event-001:TELEGRAM:ci-recipient-001', 'PENDING',
  0, 3, NOW(), NOW() + INTERVAL '15 minutes'
);

DO $$
BEGIN
  BEGIN
    INSERT INTO gg_notification_outbox (
      event_id, recipient_id, channel, idempotency_key, state,
      attempts, max_attempts, next_attempt_at, expires_at
    ) VALUES (
      'ci-event-001', 'ci-recipient-001', 'TELEGRAM',
      'duplicate-key', 'PENDING', 0, 3, NOW(), NOW() + INTERVAL '15 minutes'
    );
    RAISE EXCEPTION 'Duplicate event/channel/recipient was unexpectedly accepted';
  EXCEPTION WHEN unique_violation THEN
    RAISE NOTICE 'PASS: duplicate delivery identity rejected';
  END;

  BEGIN
    UPDATE gg_notification_events SET mode = 'LIVE' WHERE event_id = 'ci-event-001';
    RAISE EXCEPTION 'Immutable event update was unexpectedly accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM = 'Immutable event update was unexpectedly accepted' THEN
      RAISE;
    END IF;
    RAISE NOTICE 'PASS: immutable event update rejected';
  END;

  BEGIN
    INSERT INTO gg_channel_preferences (
      recipient_id, channel, destination_ciphertext, encryption_key_version,
      enabled
    ) VALUES ('ci-recipient-002', 'EMAIL', decode('aabbcc', 'hex'), 'test-key-v1', TRUE);
    RAISE EXCEPTION 'Unverified channel opt-in was unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: unverified channel opt-in rejected';
  END;

  INSERT INTO gg_channel_preferences (
    recipient_id, channel, destination_ciphertext, encryption_key_version,
    destination_verified_at, opted_in_at, consent_source, policy_version, enabled
  ) VALUES (
    'ci-recipient-002', 'EMAIL', decode('aabbcc', 'hex'), 'test-key-v1',
    NOW(), NOW(), 'CI_TEST', 'v1', TRUE
  );

  BEGIN
    INSERT INTO gg_notification_outbox (
      event_id, recipient_id, channel, idempotency_key, state,
      attempts, max_attempts, next_attempt_at, expires_at
    ) VALUES (
      'ci-event-001', 'ci-recipient-002', 'EMAIL',
      'ci-event-001:EMAIL:ci-recipient-002', 'PENDING',
      4, 3, NOW(), NOW() + INTERVAL '15 minutes'
    );
    RAISE EXCEPTION 'Attempt count above max_attempts was unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: attempt count cannot exceed max_attempts';
  END;
END;
$$;

ROLLBACK;

DO $$
BEGIN
  RAISE NOTICE 'PASS: PostgreSQL notification outbox integration checks completed';
END;
$$;
