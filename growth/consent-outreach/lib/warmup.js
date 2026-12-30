'use strict';

// Ramp derived from Resend's own thresholds (bounce < 4%, complaint < 0.08%) and plan quotas.
const WARMUP_SCHEDULE = [20, 20, 20, 50, 50, 50, 50, 100, 100, 100, 100, 100, 150, 200, 300, 500];
const GROWTH_FACTOR = 2;
const WARMUP_CEILING = 2000;

const PLAN_QUOTAS = {
  free: { daily: 100, monthly: 3000 },
  pro: { daily: null, monthly: 50000 },
  scale: { daily: null, monthly: 100000 },
  enterprise: { daily: null, monthly: null }
};

const THRESHOLDS = { bounceRate: 0.04, complaintRate: 0.0008, minSample: 50 };

function warmupCap(dayIndex, lastDaySent = 0) {
  const index = Math.max(0, Math.floor(Number(dayIndex) || 0));
  if (index < WARMUP_SCHEDULE.length) return WARMUP_SCHEDULE[index];
  const previous = Math.max(0, Math.floor(Number(lastDaySent) || 0));
  if (previous <= 0) return WARMUP_SCHEDULE[WARMUP_SCHEDULE.length - 1];
  return Math.min(WARMUP_CEILING, previous * GROWTH_FACTOR);
}

function computeRates(totals = {}) {
  const sent = Math.max(1, Number(totals.sent) || 0);
  return {
    bounceRate: (Number(totals.bounced) || 0) / sent,
    complaintRate: (Number(totals.complained) || 0) / sent
  };
}

function computeSendPlan(input = {}) {
  const dayIndex = Math.max(0, Math.floor(Number(input.dayIndex) || 0));
  const sentToday = Math.max(0, Math.floor(Number(input.sentToday) || 0));
  const eligible = Math.max(0, Math.floor(Number(input.eligible) || 0));
  const lastDaySent = Math.max(0, Math.floor(Number(input.lastDaySent) || 0));
  const monthlyUsed = Math.max(0, Math.floor(Number(input.monthlyUsed) || 0));
  const totals = input.totals || {};
  const plan = PLAN_QUOTAS[input.plan] ? input.plan : 'free';
  const quota = PLAN_QUOTAS[plan];
  const hardCap = input.hardCap == null ? null : Math.max(0, Math.floor(Number(input.hardCap)));

  const rates = computeRates(totals);
  const reasons = [];
  let paused = false;
  const sentTotal = Number(totals.sent) || 0;

  if (sentTotal >= THRESHOLDS.minSample && rates.bounceRate >= THRESHOLDS.bounceRate) {
    paused = true;
    reasons.push('BOUNCE_RATE_AT_OR_ABOVE_4_PERCENT');
  }
  if (sentTotal >= THRESHOLDS.minSample && rates.complaintRate >= THRESHOLDS.complaintRate) {
    paused = true;
    reasons.push('COMPLAINT_RATE_AT_OR_ABOVE_0_08_PERCENT');
  }

  const cap = Math.min(warmupCap(dayIndex, lastDaySent), hardCap == null ? WARMUP_CEILING : hardCap);
  const warmupRemaining = Math.max(0, cap - sentToday);
  const dailyRemaining = quota.daily == null ? Number.POSITIVE_INFINITY : Math.max(0, quota.daily - sentToday);
  const monthlyRemaining = quota.monthly == null ? Number.POSITIVE_INFINITY : Math.max(0, quota.monthly - monthlyUsed);

  const rawAllow = Math.min(warmupRemaining, dailyRemaining, monthlyRemaining, eligible);
  const allow = paused ? 0 : (Number.isFinite(rawAllow) ? Math.floor(rawAllow) : 0);

  return {
    paused,
    reasons,
    allow,
    cap,
    plan,
    rates,
    limits: {
      warmupRemaining,
      dailyRemaining: dailyRemaining === Number.POSITIVE_INFINITY ? null : dailyRemaining,
      monthlyRemaining: monthlyRemaining === Number.POSITIVE_INFINITY ? null : monthlyRemaining,
      eligible
    }
  };
}

module.exports = { WARMUP_SCHEDULE, WARMUP_CEILING, PLAN_QUOTAS, THRESHOLDS, warmupCap, computeRates, computeSendPlan };
