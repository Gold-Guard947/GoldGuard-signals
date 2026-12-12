/*
 GOLDGUARD NOTIFICATION EVENT CONTRACT V1.0
 Pure validation and dispatch eligibility only.
 No network calls, provider credentials, recipient storage or message delivery.
 LIVE mode is deliberately disabled.
*/
(function(root) {
  "use strict";

  const MODES = Object.freeze(["HISTORICAL_PREVIEW", "DEMO"]);
  const CHANNELS = Object.freeze(["SMS", "TELEGRAM", "EMAIL"]);
  const EVENT_TYPES = Object.freeze(["SIGNAL_READY", "SIGNAL_CANCELLED", "SIGNAL_EXPIRED", "SYSTEM_STATUS"]);

  function invalid(reason) { return { valid:false, reason }; }
  function iso(value) {
    if (typeof value !== "string") return false;
    const ms = Date.parse(value);
    return Number.isFinite(ms) && new Date(ms).toISOString() === value;
  }
  function finitePositive(value) { return Number.isFinite(value) && value > 0; }

  function createSignalEvent(signal, options) {
    const opts = options || {};
    if (!signal || typeof signal !== "object" || Array.isArray(signal)) return invalid("A signal object is required.");
    if (typeof opts.eventId !== "string" || !opts.eventId.trim()) return invalid("A unique eventId is required.");
    if (typeof signal.signalId !== "string" || !signal.signalId.trim()) return invalid("A signalId is required.");
    if (signal.eventType !== undefined && !EVENT_TYPES.includes(signal.eventType)) return invalid("Unknown event type.");
    if (!MODES.includes(signal.mode)) return invalid("Unsupported mode; LIVE is disabled.");
    if (signal.mode !== "DEMO") return invalid("Historical preview events cannot be dispatched as trade alerts.");
    if (signal.validationState !== "APPROVED") return invalid("Signal is not approved for notification.");
    if (signal.symbol !== "XAUUSD") return invalid("Only the configured XAUUSD symbol is enabled.");
    if (!["BUY", "SELL"].includes(signal.direction)) return invalid("Direction must be BUY or SELL.");
    for (const key of ["entry", "stopLoss", "takeProfit"]) {
      if (!finitePositive(signal[key])) return invalid("Missing or invalid " + key + "; prices are never inferred.");
    }
    if (signal.direction === "BUY" && !(signal.stopLoss < signal.entry && signal.takeProfit > signal.entry)) {
      return invalid("BUY stop loss and take profit must bracket entry correctly.");
    }
    if (signal.direction === "SELL" && !(signal.stopLoss > signal.entry && signal.takeProfit < signal.entry)) {
      return invalid("SELL stop loss and take profit must bracket entry correctly.");
    }
    if (!Number.isFinite(signal.riskPercent) || signal.riskPercent <= 0 || signal.riskPercent > 0.5) {
      return invalid("Risk percent must be positive and no greater than the configured 0.5% ceiling.");
    }
    if (!Number.isFinite(signal.rewardRiskRatio) || signal.rewardRiskRatio <= 0) return invalid("A positive reward/risk ratio is required.");
    if (typeof signal.sourceVersion !== "string" || !signal.sourceVersion.trim()) return invalid("Source version is required.");
    const now = opts.now === undefined ? Date.now() : opts.now;
    if (!Number.isFinite(now)) return invalid("A valid clock value is required.");
    const createdAt = new Date(now).toISOString();
    const expiresAt = signal.expiresAt;
    if (!iso(expiresAt) || Date.parse(expiresAt) <= now) return invalid("A valid future ISO-8601 expiry is required.");
    return {
      valid:true,
      event:Object.freeze({
        eventId:opts.eventId,
        eventType:"SIGNAL_READY",
        signalId:signal.signalId,
        symbol:"XAUUSD",
        direction:signal.direction,
        mode:"DEMO",
        createdAt,
        expiresAt,
        entry:signal.entry,
        stopLoss:signal.stopLoss,
        takeProfit:signal.takeProfit,
        riskPercent:signal.riskPercent,
        rewardRiskRatio:signal.rewardRiskRatio,
        sourceVersion:signal.sourceVersion,
        validationState:"APPROVED"
      })
    };
  }

  function dispatchDecision(event, channel, preference, now) {
    if (!event || typeof event !== "object" || event.validationState !== "APPROVED") return { allowed:false, status:"SUPPRESSED", reason:"Event is not approved." };
    if (event.mode !== "DEMO") return { allowed:false, status:"SUPPRESSED", reason:"Only DEMO notifications are permitted." };
    if (!CHANNELS.includes(channel)) return { allowed:false, status:"SUPPRESSED", reason:"Unknown channel." };
    const clock = now === undefined ? Date.now() : now;
    if (!Number.isFinite(clock)) return { allowed:false, status:"SUPPRESSED", reason:"Invalid dispatch clock." };
    if (!iso(event.expiresAt) || Date.parse(event.expiresAt) <= clock) return { allowed:false, status:"EXPIRED", reason:"Signal expired before dispatch." };
    if (!preference || preference.enabled !== true || preference.verified !== true || preference.consent !== true || preference.revoked === true) {
      return { allowed:false, status:"SUPPRESSED", reason:"Verified, active channel consent is required." };
    }
    return { allowed:true, status:"PENDING", idempotencyKey:event.eventId + ":" + channel };
  }

  const api=Object.freeze({version:"1.0", MODES, CHANNELS, createSignalEvent, dispatchDecision});
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  if (root) root.GoldGuardNotificationEvents=api;
})(typeof globalThis!=="undefined" ? globalThis : this);
