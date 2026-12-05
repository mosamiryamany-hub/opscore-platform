'use strict';

// Error-budget arithmetic for the OpsCore SLOs.
// The same numbers back the Grafana SLO panels and the burn-rate alerts, so the
// contract is computed in one place instead of being re-derived per dashboard.

const fs = require('node:fs');
const path = require('node:path');

function loadDefinitions(file) {
  const target = file || path.join(__dirname, 'definitions.json');
  const parsed = JSON.parse(fs.readFileSync(target, 'utf8'));
  if (!parsed || !Array.isArray(parsed.slos)) throw new Error('SLO_DEFINITIONS_INVALID');
  return parsed;
}

function budgetMinutes(objective, windowDays) {
  const target = Number(objective);
  const days = Number(windowDays);
  if (!(target > 0 && target < 1)) throw new Error('SLO_OBJECTIVE_INVALID');
  if (!(days > 0)) throw new Error('SLO_WINDOW_INVALID');
  return (1 - target) * days * 24 * 60;
}

function burnRate(badRatio, objective) {
  const ratio = Number(badRatio);
  const target = Number(objective);
  if (!Number.isFinite(ratio) || ratio < 0) throw new Error('SLO_RATIO_INVALID');
  if (!(target > 0 && target < 1)) throw new Error('SLO_OBJECTIVE_INVALID');
  return ratio / (1 - target);
}

function evaluate(slo, observation, windowDays) {
  const total = Number(observation && observation.total);
  const good = Number(observation && observation.good);
  if (!Number.isFinite(total) || total < 0) throw new Error('SLO_OBSERVATION_INVALID');
  if (!Number.isFinite(good) || good < 0 || good > total) throw new Error('SLO_OBSERVATION_INVALID');
  const budget = budgetMinutes(slo.objective, windowDays);
  const allowedBad = total * (1 - slo.objective);
  const bad = total - good;
  const consumed = allowedBad > 0 ? bad / allowedBad : (bad > 0 ? Infinity : 0);
  const remainingRatio = allowedBad > 0 ? Math.max(0, 1 - consumed) : (bad > 0 ? 0 : 1);
  return {
    id: slo.id,
    objective: slo.objective,
    total: total,
    good: good,
    bad: bad,
    achieved: total > 0 ? good / total : 1,
    budgetMinutes: Number(budget.toFixed(3)),
    consumedRatio: Number.isFinite(consumed) ? Number(consumed.toFixed(4)) : null,
    remainingRatio: Number(remainingRatio.toFixed(4)),
    burnRate: burnRate(total > 0 ? bad / total : 0, slo.objective),
    status: total === 0 ? 'NO_DATA' : (good / total >= slo.objective ? 'WITHIN_BUDGET' : 'BUDGET_EXHAUSTED')
  };
}

function evaluateAll(definitions, observations) {
  const source = definitions || loadDefinitions();
  const windowDays = Number(source.windowDays) || 30;
  return source.slos.map(function (slo) {
    return evaluate(slo, (observations || {})[slo.id] || { total: 0, good: 0 }, windowDays);
  });
}

function main(argv) {
  const args = argv || process.argv.slice(2);
  const index = args.indexOf('--input');
  if (index < 0) {
    process.stdout.write('usage: node budget.js --input <observations.json> [--definitions <file>]\n');
    process.exit(2);
  }
  const observations = JSON.parse(fs.readFileSync(args[index + 1], 'utf8'));
  const defIndex = args.indexOf('--definitions');
  const definitions = defIndex >= 0 ? loadDefinitions(args[defIndex + 1]) : loadDefinitions();
  process.stdout.write(JSON.stringify(evaluateAll(definitions, observations), null, 2) + '\n');
}

if (require.main === module) main();

module.exports = { loadDefinitions: loadDefinitions, budgetMinutes: budgetMinutes, burnRate: burnRate, evaluate: evaluate, evaluateAll: evaluateAll };