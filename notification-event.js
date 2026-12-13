"use strict";

/*
 GOLDGUARD NOTIFICATION EVENT CONTRACT V1.0

 Provider-neutral local contract only.
 No network calls, persistent storage, recipient collection or live delivery.
 LIVE mode is intentionally rejected.
*/

const CHANNELS = Object.freeze(["SMS", "TELEGRAM", "EMAIL"]);
const MODES = Object.freeze(["HISTORICAL_PREVIEW", "DEMO"]);
const EVENT_TYPES = Object.freeze([
  "SIGNAL_READY",
  "SIGNAL_CANCELLED",
  "SIGNAL_EXPIRED",
  "SYSTEM_STATUS"
]);
const DELIVERY_STATES = Object.freeze([
  "PENDING",
  "DISPATCHING",
  "RETRY_WAIT",
  "SENT",
  "DELIVERED",
  "FAILED",
  "SUPPRESSED",
  "EXPIRED"
]);
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_BASE_RETRY_MS = 30000;
const DEFAULT_MAX_RETRY_MS = 300000;

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidDate(value) {
  return isNonEmptyString(value) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value;
}

function result(ok, reason, value) {
  return { valid: ok, reason: reason || null, value: value || null };
}

function validateNotificationEvent(event, now = new Date()) {
  if (!isObject(event)) return result(false, "Notification event must be an object.");
  if (!isNonEmptyString(event.eventId)) return result(false, "eventId is required.");
  if (!EVENT_TYPES.includes(event.eventType)) return result(false, "Unsupported eventType.");
  if (!isNonEmptyString(event.signalId)) return result(false, "signalId is required.");
  if (event.symbol !== "XAUUSD") return result(false, "Only XAUUSD is enabled in V1.0.");
  if (!MODES.includes(event.mode)) return result(false, "LIVE or unknown notification mode is disabled.");
  if (!isValidDate(event.createdAt) || !isValidDate(event.expiresAt)) {
    return result(false, "createdAt and expiresAt must be valid date strings.");
  }

  const created = Date.parse(event.createdAt);
  const expires = Date.parse(event.expiresAt);
  const current = now instanceof Date ? now.getTime() : Date.parse(now);
  if (!Number.isFinite(current)) return result(false, "Current time is invalid.");
  if (expires <= created) return result(false, "expiresAt must be later than createdAt.");
  if (expires <= current) return result(false, "Notification event has expired.");
  if (created > current + 60000) return result(false, "createdAt cannot be more than one minute in the future.");

  if (event.eventType === "SIGNAL_READY") {
    if (event.mode !== "DEMO") return result(false, "Historical preview events cannot be sent as trade alerts.");
    if (event.validationState !== "APPROVED") return result(false, "Signal validation state is not APPROVED.");
    if (!["BUY", "SELL"].includes(event.direction)) return result(false, "Signal direction must be BUY or SELL.");
    for (const key of ["entry", "stopLoss", "takeProfit", "riskPercent", "rewardRiskRatio"]) {
      if (typeof event[key] !== "number" || !Number.isFinite(event[key])) {
        return result(false, key + " must be a finite number.");
      }
    }
    if (event.entry <= 0 || event.stopLoss <= 0 || event.takeProfit <= 0) {
      return result(false, "Entry, stop loss and take profit must be positive.");
    }
    if (event.direction === "BUY" && !(event.stopLoss < event.entry && event.takeProfit > event.entry)) {
      return result(false, "BUY stop loss and take profit must be on the correct sides of entry.");
    }
    if (event.direction === "SELL" && !(event.stopLoss > event.entry && event.takeProfit < event.entry)) {
      return result(false, "SELL stop loss and take profit must be on the correct sides of entry.");
    }
    if (event.riskPercent <= 0 || event.riskPercent > 0.5) {
      return result(false, "Risk must be greater than zero and no more than the 0.5% V1.0 cap.");
    }
    if (event.rewardRiskRatio <= 0 || event.rewardRiskRatio > 10) {
      return result(false, "Reward/risk ratio must be greater than zero and no more than 10.");
    }
    const actualRisk = Math.abs(event.entry - event.stopLoss);
    const actualReward = Math.abs(event.takeProfit - event.entry);
    const actualRatio = actualReward / actualRisk;
    if (!Number.isFinite(actualRatio) || Math.abs(actualRatio - event.rewardRiskRatio) > 0.000001) {
      return result(false, "Declared reward/risk ratio does not match the supplied price levels.");
    }
    if (!isNonEmptyString(event.sourceVersion)) return result(false, "sourceVersion is required.");
  }

  if (event.eventType !== "SIGNAL_READY" && !isNonEmptyString(event.reason)) {
    return result(false, "A reason is required for cancellation, expiry and system-status events.");
  }

  return result(true, null, Object.freeze({ ...event }));
}

function resolveChannelConsent(channel, preference, now = new Date()) {
  if (!CHANNELS.includes(channel)) return result(false, "Unsupported delivery channel.");
  if (!isObject(preference)) return result(false, "No verified channel preference exists.");
  if (preference.channel !== channel) return result(false, "Preference channel does not match.");
  if (preference.enabled !== true) return result(false, "Channel is disabled.");
  if (preference.verified !== true) return result(false, "Recipient destination is not verified.");
  if (preference.optedIn !== true) return result(false, "Explicit consent is missing.");
  if (preference.revokedAt) return result(false, "Consent has been revoked.");
  if (!isNonEmptyString(preference.recipientId)) return result(false, "Recipient binding is missing.");

  if (channel === "SMS" &&
      (typeof preference.destination !== "string" || !/^\+[1-9]\d{7,14}$/.test(preference.destination))) {
    return result(false, "SMS destination must be a valid E.164 number.");
  }
  if (channel === "EMAIL" &&
      (typeof preference.destination !== "string" ||
       !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(preference.destination))) {
    return result(false, "Email destination is invalid.");
  }
  if (channel === "TELEGRAM" && !isNonEmptyString(preference.chatBinding)) {
    return result(false, "Verified Telegram chat binding is missing.");
  }

  if (preference.quietHours && isObject(preference.quietHours)) {
    const start = preference.quietHours.start;
    const end = preference.quietHours.end;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start || "") ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(end || "")) {
      return result(false, "Quiet-hours configuration is invalid.");
    }
    return result(false, "Quiet-hours evaluation requires a trusted recipient timezone and is not enabled in V1.0.");
  }

  return result(true, null, Object.freeze({ ...preference }));
}

function createDeliveryJob(event, channel, preference, now = new Date()) {
  const checked = validateNotificationEvent(event, now);
  if (!checked.valid) return result(false, checked.reason);
  const consent = resolveChannelConsent(channel, preference, now);
  if (!consent.valid) return result(false, consent.reason);
  const idempotencyKey = event.eventId + ":" + channel + ":" + preference.recipientId;
  return result(true, null, Object.freeze({
    idempotencyKey,
    eventId: event.eventId,
    signalId: event.signalId,
    channel,
    recipientId: preference.recipientId,
    state: "PENDING",
    attempts: 0,
    createdAt: new Date(now instanceof Date ? now.getTime() : Date.parse(now)).toISOString(),
    expiresAt: event.expiresAt
  }));
}

/*
 In-memory reference outbox and delivery state machine for deterministic tests.
 NOT durable, distributed-safe, or production-ready. Production requires a
 transactional persistent outbox, worker leases, authenticated provider webhooks,
 and atomic idempotency constraints.
 */
class NotificationOutbox {
  constructor(options = {}) {
    this.jobs = new Map();
    this.maxAttempts = Number.isInteger(options.maxAttempts) && options.maxAttempts > 0
      ? options.maxAttempts : DEFAULT_MAX_ATTEMPTS;
    this.baseRetryMs = Number.isFinite(options.baseRetryMs) && options.baseRetryMs > 0
      ? options.baseRetryMs : DEFAULT_BASE_RETRY_MS;
    this.maxRetryMs = Number.isFinite(options.maxRetryMs) && options.maxRetryMs >= this.baseRetryMs
      ? options.maxRetryMs : DEFAULT_MAX_RETRY_MS;
  }

  enqueue(job) {
    if (!isObject(job) || !isNonEmptyString(job.idempotencyKey) ||
        !isNonEmptyString(job.eventId) || !CHANNELS.includes(job.channel) ||
        !isNonEmptyString(job.recipientId) || !isValidDate(job.createdAt) ||
        !isValidDate(job.expiresAt)) {
      return result(false, "A complete delivery job with a supported channel and canonical timestamps is required.");
    }
    const expectedIdempotencyKey = job.eventId + ":" + job.channel + ":" + job.recipientId;
    if (job.idempotencyKey !== expectedIdempotencyKey) {
      return result(false, "Delivery job idempotency key does not match its event, channel and recipient.");
    }
    if (this.jobs.has(job.idempotencyKey)) {
      return result(true, "Duplicate suppressed.", this.jobs.get(job.idempotencyKey));
    }
    const now = Date.parse(job.createdAt);
    if (!Number.isFinite(now) || Date.parse(job.expiresAt) <= now) {
      return result(false, "Delivery job timestamps are invalid or already expired.");
    }
    const stored = Object.freeze({
      ...job,
      state: "PENDING",
      attempts: 0,
      maxAttempts: this.maxAttempts,
      nextAttemptAt: new Date(now).toISOString(),
      lastError: null,
      providerMessageId: null,
      leaseOwner: null,
      leaseUntil: null,
      leaseVersion: 0,
      leaseToken: null,
      updatedAt: new Date(now).toISOString()
    });
    this.jobs.set(job.idempotencyKey, stored);
    return result(true, null, stored);
  }

  get(idempotencyKey) {
    return this.jobs.get(idempotencyKey) || null;
  }

  list() {
    return Array.from(this.jobs.values());
  }

  claim(idempotencyKey, now = new Date(), workerId = "worker-local", leaseMs = 30000) {
    const job = this.jobs.get(idempotencyKey);
    const current = now instanceof Date ? now.getTime() : Date.parse(now);
    if (!job) return result(false, "Delivery job not found.");
    if (!Number.isFinite(current)) return result(false, "Invalid worker clock.");
    if (!isNonEmptyString(workerId)) return result(false, "A worker identifier is required.");
    if (!Number.isFinite(leaseMs) || leaseMs < 1000 || leaseMs > 300000) return result(false, "Worker lease must be between 1 and 300 seconds.");
    if (["SENT", "DELIVERED", "FAILED", "SUPPRESSED", "EXPIRED"].includes(job.state)) {
      return result(false, "Terminal delivery state cannot be claimed.", job);
    }
    if (Date.parse(job.expiresAt) <= current) {
      const expired = Object.freeze({ ...job, state: "EXPIRED", leaseOwner: null, leaseUntil: null, leaseToken: null, updatedAt: new Date(current).toISOString() });
      this.jobs.set(idempotencyKey, expired);
      return result(false, "Delivery job expired before dispatch.", expired);
    }
    if (job.state === "DISPATCHING" && Date.parse(job.leaseUntil) > current) {
      return result(false, "Delivery job has an active worker lease.", job);
    }
    if (Date.parse(job.nextAttemptAt) > current) return result(false, "Retry backoff has not elapsed.", job);
    const leaseVersion = (job.leaseVersion || 0) + 1;
    const leaseToken = idempotencyKey + ":" + leaseVersion + ":" + workerId;
    const claimed = Object.freeze({
      ...job, state: "DISPATCHING", leaseOwner: workerId, leaseVersion, leaseToken,
      leaseUntil: new Date(Math.min(current + leaseMs, Date.parse(job.expiresAt))).toISOString(),
      updatedAt: new Date(current).toISOString()
    });
    this.jobs.set(idempotencyKey, claimed);
    return result(true, null, claimed);
  }

  recordProviderResult(idempotencyKey, outcome, now = new Date(), leaseToken) {
    const job = this.jobs.get(idempotencyKey);
    const current = now instanceof Date ? now.getTime() : Date.parse(now);
    if (!job) return result(false, "Delivery job not found.");
    if (!Number.isFinite(current)) return result(false, "Invalid provider-result clock.");
    if (job.state !== "DISPATCHING") return result(false, "Provider result requires a claimed DISPATCHING job.", job);
    if (!isNonEmptyString(leaseToken) || leaseToken !== job.leaseToken) return result(false, "Provider result rejected: worker lease token is stale or missing.", job);
    if (Date.parse(job.expiresAt) <= current) {
      const expired = Object.freeze({ ...job, state: "EXPIRED", leaseOwner: null, leaseUntil: null, leaseToken: null, updatedAt: new Date(current).toISOString() });
      this.jobs.set(idempotencyKey, expired);
      return result(false, "Signal expired during dispatch.", expired);
    }
    if (!isValidDate(job.leaseUntil) || Date.parse(job.leaseUntil) <= current) return result(false, "Worker lease expired; reclaim the job before recording a provider result.", job);
    if (!isObject(outcome) || !["ACCEPTED", "TRANSIENT_FAILURE", "PERMANENT_FAILURE"].includes(outcome.type)) {
      return result(false, "Provider outcome must be explicit and normalized.");
    }
    if (outcome.type === "ACCEPTED") {
      if (!isNonEmptyString(outcome.providerMessageId)) return result(false, "Accepted provider result requires a provider message ID.");
      const sent = Object.freeze({
        ...job, state: "SENT", providerMessageId: outcome.providerMessageId,
        attempts: job.attempts + 1, lastError: null, leaseOwner: null, leaseUntil: null, leaseToken: null, updatedAt: new Date(current).toISOString()
      });
      this.jobs.set(idempotencyKey, sent);
      return result(true, null, sent);
    }
    const attempts = job.attempts + 1;
    const error = isNonEmptyString(outcome.error) ? outcome.error.slice(0, 240) : "Provider delivery failed.";
    if (outcome.type === "PERMANENT_FAILURE" || attempts >= job.maxAttempts) {
      const failed = Object.freeze({ ...job, state: "FAILED", attempts, lastError: error, leaseOwner: null, leaseUntil: null, leaseToken: null, updatedAt: new Date(current).toISOString() });
      this.jobs.set(idempotencyKey, failed);
      return result(true, null, failed);
    }
    const delay = Math.min(this.baseRetryMs * (2 ** (attempts - 1)), this.maxRetryMs);
    const nextTime = Math.min(current + delay, Date.parse(job.expiresAt));
    const retry = Object.freeze({
      ...job, state: "RETRY_WAIT", attempts, lastError: error, leaseOwner: null, leaseUntil: null, leaseToken: null,
      nextAttemptAt: new Date(nextTime).toISOString(), updatedAt: new Date(current).toISOString()
    });
    this.jobs.set(idempotencyKey, retry);
    return result(true, null, retry);
  }

  recordDeliveryReceipt(idempotencyKey, receipt, now = new Date()) {
    const job = this.jobs.get(idempotencyKey);
    const current = now instanceof Date ? now.getTime() : Date.parse(now);
    if (!job) return result(false, "Delivery job not found.");
    if (!Number.isFinite(current)) return result(false, "Invalid receipt clock.");
    if (job.state !== "SENT") return result(false, "Only SENT jobs can become DELIVERED.", job);
    if (!isObject(receipt) || receipt.providerMessageId !== job.providerMessageId ||
        receipt.status !== "DELIVERED" || receipt.authenticated !== true) {
      return result(false, "A matching authenticated delivery receipt is required.");
    }
    const delivered = Object.freeze({ ...job, state: "DELIVERED", updatedAt: new Date(current).toISOString() });
    this.jobs.set(idempotencyKey, delivered);
    return result(true, null, delivered);
  }

  suppress(idempotencyKey, reason, now = new Date()) {
    const job = this.jobs.get(idempotencyKey);
    const current = now instanceof Date ? now.getTime() : Date.parse(now);
    if (!job) return result(false, "Delivery job not found.");
    if (!Number.isFinite(current) || !isNonEmptyString(reason)) return result(false, "A valid clock and suppression reason are required.");
    if (["SENT", "DELIVERED", "FAILED", "EXPIRED", "SUPPRESSED"].includes(job.state)) {
      return result(false, "Terminal delivery state cannot be suppressed again.", job);
    }
    const suppressed = Object.freeze({ ...job, state: "SUPPRESSED", lastError: reason.slice(0,240), leaseOwner: null, leaseUntil: null, leaseToken: null, updatedAt: new Date(current).toISOString() });
    this.jobs.set(idempotencyKey, suppressed);
    return result(true, null, suppressed);
  }
}

module.exports = {
  CHANNELS,
  MODES,
  EVENT_TYPES,
  DELIVERY_STATES,
  validateNotificationEvent,
  resolveChannelConsent,
  createDeliveryJob,
  NotificationOutbox
};
