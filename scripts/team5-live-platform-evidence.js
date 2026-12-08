#!/usr/bin/env node
'use strict';
/**
 * Team5 live platform evidence (GitHub rulesets/environments; optional Vercel/Neon).
 * Never prints secret values. Writes sanitized JSON only.
 */
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { spawnSync } = require('node:child_process');

function httpJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: 'GET', headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(body); } catch { /* keep raw */ }
        resolve({ status: res.statusCode, json, body: body.slice(0, 500) });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function main() {
  const outPath = process.argv[2] || path.join(process.cwd(), 'docs/ops/TEAM5_LIVE_PLATFORM_EVIDENCE.json');
  const gh = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
  const headSha = (spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout || '').trim() || null;
  const expectedSha = process.env.GITHUB_SHA || '';
  if (expectedSha && expectedSha !== headSha) throw new Error('GITHUB_SHA does not match checked-out HEAD');
  const runId = process.env.GITHUB_RUN_ID || null;
  const runAttempt = process.env.GITHUB_RUN_ATTEMPT || null;
  const serverUrl = process.env.GITHUB_SERVER_URL || 'https://github.com';
  const repository = process.env.GITHUB_REPOSITORY || 'mosamiryamany-hub/opscore-platform';
  const evidence = {
    schemaVersion: 'opscore.team5-live-platform-evidence.v2',
    collectedAt: new Date().toISOString(),
    commitSha: headSha,
    runId,
    runAttempt,
    workflowRunUrl: runId ? `${serverUrl}/${repository}/actions/runs/${runId}` : null,
    github: { ok: false },
    vercel: { ok: false, note: 'optional' },
    neon: { ok: false, note: 'optional; org_id often required' },
    externalBlocked: []
  };

  if (!gh) {
    evidence.github.error = 'GITHUB_TOKEN_MISSING';
    evidence.externalBlocked.push('github_live_read');
  } else {
    const headers = {
      Authorization: `token ${gh}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'opscore-team5-evidence',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    const rs = await httpJson('https://api.github.com/repos/mosamiryamany-hub/opscore-platform/rulesets', headers);
    const detail = await httpJson('https://api.github.com/repos/mosamiryamany-hub/opscore-platform/rulesets/26995740', headers);
    const envs = await httpJson('https://api.github.com/repos/mosamiryamany-hub/opscore-platform/environments', headers);
    evidence.github = {
      ok: rs.status === 200 && detail.status === 200,
      rulesetsHttpStatus: rs.status,
      rulesetDetailHttpStatus: detail.status,
      environmentsHttpStatus: envs.status,
      rulesetCount: Array.isArray(rs.json) ? rs.json.length : null,
      protectMain: detail.json ? {
        id: detail.json.id,
        name: detail.json.name,
        enforcement: detail.json.enforcement,
        target: detail.json.target,
        bypassActors: detail.json.bypass_actors || [],
        requiredChecks: ((detail.json.rules || []).find((r) => r.type === 'required_status_checks') || {}).parameters || null
      } : null,
      environments: (envs.json && envs.json.environments || []).map((e) => ({
        name: e.name,
        hasProtectionRules: Array.isArray(e.protection_rules) && e.protection_rules.length > 0,
        protectionTypes: (e.protection_rules || []).map((p) => p.type)
      }))
    };
    if (rs.status !== 200 || detail.status !== 200 || envs.status !== 200) {
      evidence.externalBlocked.push(`github_ruleset_read_http_${rs.status || 0}_${detail.status || 0}_${envs.status || 0}`);
    }
  }

  const vt = process.env.VERCEL_TOKEN || '';
  if (vt) {
    const headers = { Authorization: `Bearer ${vt}` };
    const proj = await httpJson('https://api.vercel.com/v9/projects/opscore-platform', headers);
    if (proj.status === 200 && proj.json) {
      const id = proj.json.id;
      const dpls = await httpJson(`https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(id)}&target=production&limit=5`, headers);
      evidence.vercel = {
        ok: true,
        projectId: id,
        projectName: proj.json.name,
        targets: Object.keys(proj.json.targets || {}),
        productionDeployments: (dpls.json && dpls.json.deployments || []).map((d) => ({
          uid: d.uid,
          url: d.url,
          readyState: d.readyState,
          target: d.target,
          commitSha: (d.meta && (d.meta.githubCommitSha || d.meta.githubCommitSha)) || null
        })),
        envKeyNamesOnly: (proj.json.env || []).map((e) => e.key).filter(Boolean).slice(0, 40)
      };
    } else {
      evidence.vercel = { ok: false, status: proj.status, note: 'VERCEL_TOKEN present but project read failed' };
    }
  } else {
    evidence.externalBlocked.push('vercel_live_read');
  }

  const neon = process.env.NEON_API_KEY || '';
  if (neon) {
    const headers = { Authorization: `Bearer ${neon}`, Accept: 'application/json' };
    const me = await httpJson('https://console.neon.tech/api/v2/users/me', headers);
    const projects = await httpJson('https://console.neon.tech/api/v2/projects', headers);
    evidence.neon = {
      ok: me.status === 200,
      userLogin: me.json && me.json.login,
      plan: me.json && me.json.plan,
      projectsStatus: projects.status,
      projectsError: projects.status !== 200 ? String(projects.body || '').slice(0, 200) : null,
      note: projects.status === 400 ? 'org_id required for project list — set NEON_ORG_ID to complete branch protection inventory' : null
    };
    if (projects.status !== 200) evidence.externalBlocked.push('neon_project_list_requires_org_id');
  } else {
    evidence.externalBlocked.push('neon_live_read');
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(evidence, null, 2) + '\n');
  process.stdout.write(JSON.stringify({ status: 'OK', outPath, githubOk: evidence.github.ok, vercelOk: evidence.vercel.ok, neonOk: evidence.neon.ok }, null, 2) + '\n');
}

if (require.main === module) {
  main().catch((e) => {
    process.stderr.write(String(e && e.stack || e) + '\n');
    process.exit(2);
  });
}
module.exports = { main };
