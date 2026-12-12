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
  "SENT",
  "DELIVERED",
  "FAILED",
  "SUPPRESSED",
  "EXPIRED"
]);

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
 In-memory reference outbox for deterministic tests and local integration.
 This is NOT durable and must not be used as a production delivery queue.
 */
class NotificationOutbox {
  constructor() {
    this.jobs = new Map();
  }

  enqueue(job) {
    if (!isObject(job) || !isNonEmptyString(job.idempotencyKey)) {
      return result(false, "A valid delivery job and idempotency key are required.");
    }
    if (this.jobs.has(job.idempotencyKey)) {
      return result(true, "Duplicate suppressed.", this.jobs.get(job.idempotencyKey));
    }
    const stored = Object.freeze({ ...job });
    this.jobs.set(job.idempotencyKey, stored);
    return result(true, null, stored);
  }

  get(idempotencyKey) {
    return this.jobs.get(idempotencyKey) || null;
  }

  list() {
    return Array.from(this.jobs.values());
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
