'use strict';

const crypto = require('node:crypto');

function parseTime(value, code) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new Error(code);
  return ms;
}

function normalizeConfig(input = {}) {
  const debounceSamples = Number(input.debounceSamples ?? 2);
  const debounceMs = Number(input.debounceMs ?? 0);
  const dwellMs = Number(input.dwellMs ?? 0);
  const replayWindow = Number(input.replayWindow ?? 256);
  if (!Number.isInteger(debounceSamples) || debounceSamples < 1 || debounceSamples > 20 ||
      !Number.isInteger(replayWindow) || replayWindow < 16 || replayWindow > 4096 ||
      !Number.isFinite(debounceMs) || debounceMs < 0 || debounceMs > 3600000 ||
      !Number.isFinite(dwellMs) || dwellMs < 0 || dwellMs > 86400000) {
    throw new Error('GEOFENCE_TRANSITION_CONFIG_INVALID');
  }
  return { debounceSamples, debounceMs, dwellMs, replayWindow };
}

/**
 * Pure, deterministic geofence transition reducer.
 * The caller must persist the returned state and emitted events transactionally.
 * This reducer does not claim geometric hysteresis: it stabilizes boundary noise
 * using consecutive observations and an elapsed-time debounce window.
 */
function reduceGeofenceTransition(input = {}) {
  const config = normalizeConfig(input.config);
  const sample = input.sample || {};
  const eventId = String(sample.eventId || '').trim();
  if (!eventId || eventId.length > 200) throw new Error('GEOFENCE_SAMPLE_ID_INVALID');
  if (typeof sample.inside !== 'boolean') throw new Error('GEOFENCE_SAMPLE_STATE_INVALID');
  const observedAt = new Date(parseTime(sample.observedAt, 'GEOFENCE_SAMPLE_TIME_INVALID')).toISOString();
  const observedMs = Date.parse(observedAt);
  const previous = input.state || {};
  const seen = Array.isArray(previous.seenEventIds) ? previous.seenEventIds.map(String) : [];
  if (seen.includes(eventId)) {
    return { replayed: true, state: previous, events: [] };
  }
  if (previous.lastObservedAt && observedMs < parseTime(previous.lastObservedAt, 'GEOFENCE_STATE_TIME_INVALID')) {
    throw new Error('GEOFENCE_SAMPLE_OUT_OF_ORDER');
  }
  const currentInside = previous.inside === true;
  const candidateInside = previous.candidateInside === true;
  const sameCandidate = sample.inside === candidateInside;
  const candidateSince = sameCandidate && previous.candidateSince
    ? new Date(parseTime(previous.candidateSince, 'GEOFENCE_STATE_TIME_INVALID')).toISOString()
    : observedAt;
  const candidateSamples = sameCandidate ? Number(previous.candidateSamples || 0) + 1 : 1;
  if (!Number.isSafeInteger(candidateSamples) || candidateSamples < 1) throw new Error('GEOFENCE_STATE_INVALID');
  const stable = sample.inside !== currentInside &&
    candidateSamples >= config.debounceSamples &&
    observedMs - Date.parse(candidateSince) >= config.debounceMs;
  const state = {
    inside: stable ? sample.inside : currentInside,
    candidateInside: sample.inside,
    candidateSince,
    candidateSamples,
    enteredAt: stable && sample.inside ? observedAt : (previous.enteredAt || null),
    lastObservedAt: observedAt,
    seenEventIds: [...seen, eventId].slice(-config.replayWindow)
  };
  const events = [];
  if (stable) {
    const transition = sample.inside ? 'enter' : 'exit';
    events.push({
      eventId: crypto.createHash('sha256').update([input.organizationId || '', input.geofenceId || '', input.subjectId || '', eventId, transition].join(':')).digest('hex'),
      type: transition,
      organizationId: input.organizationId || null,
      geofenceId: input.geofenceId || null,
      subjectId: input.subjectId || null,
      observedAt,
      dwellMs: transition === 'exit' && previous.enteredAt
        ? Math.max(0, observedMs - parseTime(previous.enteredAt, 'GEOFENCE_STATE_TIME_INVALID'))
        : 0
    });
  }
  if (currentInside && !stable && config.dwellMs > 0 && previous.enteredAt &&
      observedMs - parseTime(previous.enteredAt, 'GEOFENCE_STATE_TIME_INVALID') >= config.dwellMs &&
      previous.dwellEmittedAt == null) {
    events.push({
      eventId: crypto.createHash('sha256').update([input.organizationId || '', input.geofenceId || '', input.subjectId || '', 'dwell', previous.enteredAt].join(':')).digest('hex'),
      type: 'dwell',
      organizationId: input.organizationId || null,
      geofenceId: input.geofenceId || null,
      subjectId: input.subjectId || null,
      observedAt,
      dwellMs: observedMs - parseTime(previous.enteredAt, 'GEOFENCE_STATE_TIME_INVALID')
    });
    state.dwellEmittedAt = observedAt;
  }
  if (stable && !sample.inside) state.dwellEmittedAt = null;
  return { replayed: false, state, events };
}

module.exports = { normalizeConfig, reduceGeofenceTransition };
