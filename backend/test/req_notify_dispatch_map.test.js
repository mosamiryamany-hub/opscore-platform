'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');
const { hashPassword } = require('../src/security');
const { providerStatus } = require('../src/adapters/notifications');

function fixture() {
  const p = path.join(os.tmpdir(), `opscore-ndm-${crypto.randomUUID()}.db`);
  const db = openDb(p);
  const filesDir = path.join(os.tmpdir(), `opscore-ndm-files-${crypto.randomUUID()}`);
  const prev = process.env.OPSC_REPOSITORY_PATH;
  process.env.OPSC_REPOSITORY_PATH = filesDir;
  return { db, p, filesDir, prev };
}
function close(f) {
  f.db.close();
  for (const x of [f.p, `${f.p}-shm`, `${f.p}-wal`]) try { fs.unlinkSync(x); } catch {}
  try { fs.rmSync(f.filesDir, { recursive: true, force: true }); } catch {}
  if (f.prev === undefined) delete process.env.OPSC_REPOSITORY_PATH;
  else process.env.OPSC_REPOSITORY_PATH = f.prev;
}

test('REQ-01: notification adapters report not configured by default (fail-closed)', () => {
  // Ensure clean env for this assertion
  const keys = [
    'OPSC_NOTIFY_EMAIL_PROVIDER',
    'OPSC_NOTIFY_EMAIL_API_KEY',
    'OPSC_NOTIFY_SMS_PROVIDER',
    'OPSC_NOTIFY_WHATSAPP_PROVIDER'
  ];
  const saved = {};
  for (const k of keys) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  try {
    const st = providerStatus();
    assert.equal(st.email.provider, 'none');
    assert.equal(st.email.configured, false);
    assert.equal(st.sms.configured, false);
    assert.equal(st.whatsapp.configured, false);
    assert.match(st.note, /credentials-present means configuration only/i);
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

test('REQ-01: provider readiness requires a supported selected provider and its complete configuration', () => {
  const credentialsWithoutProvider = providerStatus({
    OPSC_NOTIFY_EMAIL_API_KEY: 'configured-secret',
    OPSC_NOTIFY_EMAIL_FROM: 'ops@example.test',
    OPSC_NOTIFY_SMS_ACCOUNT_SID: 'AC-test',
    OPSC_NOTIFY_SMS_AUTH_TOKEN: 'configured-secret',
    OPSC_NOTIFY_SMS_FROM: '+15550000000'
  });
  assert.equal(credentialsWithoutProvider.email.configured, false);
  assert.equal(credentialsWithoutProvider.sms.configured, false);

  const unsupported = providerStatus({
    OPSC_NOTIFY_EMAIL_PROVIDER: 'unknown',
    OPSC_NOTIFY_EMAIL_API_KEY: 'configured-secret',
    OPSC_NOTIFY_EMAIL_FROM: 'ops@example.test'
  });
  assert.equal(unsupported.email.configured, false);
  assert.equal(unsupported.email.readiness, 'provider_unsupported');

  const sendgrid = providerStatus({
    OPSC_NOTIFY_EMAIL_PROVIDER: 'sendgrid',
    OPSC_NOTIFY_EMAIL_API_KEY: 'configured-secret',
    OPSC_NOTIFY_EMAIL_FROM: 'ops@example.test'
  });
  assert.equal(sendgrid.email.configured, true);
  assert.equal(sendgrid.email.readiness, 'credentials_present_connectivity_unverified');

  const incompleteMailgun = providerStatus({
    OPSC_NOTIFY_EMAIL_PROVIDER: 'mailgun',
    OPSC_NOTIFY_EMAIL_API_KEY: 'configured-secret',
    OPSC_NOTIFY_EMAIL_FROM: 'ops@example.test'
  });
  assert.equal(incompleteMailgun.email.configured, false);
  assert.equal(incompleteMailgun.email.readiness, 'credentials_missing');

  const completeMailgun = providerStatus({
    OPSC_NOTIFY_EMAIL_PROVIDER: 'mailgun',
    OPSC_NOTIFY_EMAIL_API_KEY: 'configured-secret',
    OPSC_NOTIFY_EMAIL_FROM: 'ops@example.test',
    OPSC_NOTIFY_EMAIL_MAILGUN_DOMAIN: 'mg.example.test'
  });
  assert.equal(completeMailgun.email.configured, true);

  const twilio = providerStatus({
    OPSC_NOTIFY_SMS_PROVIDER: 'twilio',
    OPSC_NOTIFY_SMS_ACCOUNT_SID: 'AC-test',
    OPSC_NOTIFY_SMS_AUTH_TOKEN: 'configured-secret',
    OPSC_NOTIFY_SMS_FROM: '+15550000000',
    OPSC_NOTIFY_WHATSAPP_PROVIDER: 'twilio',
    OPSC_NOTIFY_WHATSAPP_FROM: 'whatsapp:+15550000000'
  });
  assert.equal(twilio.sms.configured, true);
  assert.equal(twilio.whatsapp.configured, true);
  assert.match(twilio.note, /connectivity.*end-to-end delivery/i);
});

test('REQ-01: deliverNotificationExternal fails closed without credentials', async () => {
  const f = fixture(), s = new Store(f.db, { sessionTtlHours: 24 });
  try {
    s.bootstrap({ orgName: 'N Org', email: 'owner@example.com', password: 'Strong-pass-2026' });
    const o = s.login('owner@example.com', 'Strong-pass-2026');
    // create in-app notification row via internal path if available
    const nid = 'ntf_test_1';
    f.db.prepare(
      `INSERT INTO notifications VALUES (?,?,?,?,?,?,?,?,?,?)`
    ).run(nid, o.organizationId, o.userId, 'email', 'test.event', 'Title', 'Body', 'queued', new Date().toISOString(), null);
    await assert.rejects(
      () => s.deliverNotificationExternal(o, nid, { channel: 'email', to: 'x@example.com' }),
      /EMAIL_PROVIDER/
    );
  } finally {
    close(f);
  }
});

test('REQ-04: dispatcherMap returns only technicians with stored check-in coordinates', () => {
  const f = fixture(), s = new Store(f.db, { sessionTtlHours: 24 });
  try {
    s.bootstrap({ orgName: 'Map Org', email: 'owner@example.com', password: 'Strong-pass-2026' });
    const o = s.login('owner@example.com', 'Strong-pass-2026');
    const empty = s.dispatcherMap(o);
    assert.equal(empty.schemaVersion, 'opscore.dispatcher-map.v1');
    assert.equal(empty.continuousTracking, false);
    assert.equal(empty.source, 'latest_appointment_checkin; foreground_trail_available_via_trail_api');
    assert.equal(empty.pointCount, 0);

    // cross-tenant isolation: second org cannot see first org points (none yet)
    const f2 = fixture(), s2 = new Store(f2.db, { sessionTtlHours: 24 });
    try {
      s2.bootstrap({ orgName: 'Other', email: 'other@example.com', password: 'Strong-pass-2026' });
      const other = s2.login('other@example.com', 'Strong-pass-2026');
      assert.equal(s2.dispatcherMap(other).pointCount, 0);
    } finally {
      close(f2);
    }
  } finally {
    close(f);
  }
});

test('REQ-04: member role cannot read dispatcherMap', () => {
  const f = fixture(), s = new Store(f.db, { sessionTtlHours: 24 });
  try {
    s.bootstrap({ orgName: 'Map Org', email: 'owner@example.com', password: 'Strong-pass-2026' });
    const owner = s.login('owner@example.com', 'Strong-pass-2026');
    const inv = s.inviteMember(owner, { email: 'member@example.com', role: 'member' });
    s.acceptInvitation(inv.inviteToken, { password: 'Member-strong-pass-2026', name: 'Member' });
    const member = s.login('member@example.com', 'Member-strong-pass-2026');
    assert.throws(() => s.dispatcherMap(member), /FORBIDDEN/);
  } finally {
    close(f);
  }
});


test('REQ-04: live field snapshot never claims continuous technician, courier, or fleet tracking without producers', () => {
  const f = fixture(), s = new Store(f.db, { sessionTtlHours: 24 });
  try {
    s.bootstrap({ orgName: 'Map Org', email: 'owner@example.com', password: 'Strong-pass-2026' });
    const owner = s.login('owner@example.com', 'Strong-pass-2026');
    const snapshot = s.liveFieldOperationsSnapshot(owner);
    assert.equal(snapshot.schemaVersion, 'opscore.live-field-operations.v1');
    assert.equal(snapshot.source.continuousTracking, false);
    assert.equal(snapshot.source.deliveryTracking, false);
    assert.equal(snapshot.source.fleetTelemetry, false);
    assert.equal(snapshot.source.positions, 'latest_appointment_checkin');
    assert.equal(snapshot.source.trail, 'foreground_technician_trail');
  } finally {
    close(f);
  }
});

test('REQ-04: technician GPS trails remain isolated between two tenants in the same database', () => {
  const f = fixture(), store = new Store(f.db, { sessionTtlHours: 24 });
  try {
    const bootA = store.bootstrap({ orgName: 'Trail Tenant A', email: 'owner-a@example.com', password: 'Strong-pass-2026' });
    const ownerA = store.login('owner-a@example.com', 'Strong-pass-2026');
    const organizationB = 'org_trail_b_' + crypto.randomUUID().replace(/-/g, '');
    const userB = 'usr_trail_b_' + crypto.randomUUID().replace(/-/g, '');
    const createdAt = new Date().toISOString();
    f.db.prepare('INSERT INTO organizations VALUES (?,?,?)').run(organizationB, 'Trail Tenant B', createdAt);
    f.db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(userB, 'owner-b@example.com', hashPassword('Strong-pass-2026'), 'active', createdAt);
    f.db.prepare('INSERT INTO memberships VALUES (?,?,?,?)').run(userB, organizationB, 'owner', createdAt);
    const ownerB = store.login('owner-b@example.com', 'Strong-pass-2026');
    assert.notEqual(ownerA.organizationId, ownerB.organizationId);
    assert.equal(ownerA.organizationId, bootA.orgId);

    const recordedAt = '2026-12-20T10:00:00.000Z';
    const written = store.recordTechnicianTrailPoint(ownerA, {
      technicianId: ownerA.userId,
      latitude: 29.9792,
      longitude: 31.1342,
      accuracyMeters: 8,
      recordedAt,
      source: 'device',
      clientEventId: 'tenant-a-trail-event-001'
    });

    assert.equal(written.schemaVersion, 'opscore.tech-trail-point.v1');
    assert.equal(store.listTechnicianTrail(ownerA).count, 1);
    assert.equal(store.listTechnicianTrail(ownerB, { technicianId: ownerA.userId }).count, 0);
    assert.deepEqual(store.getTechnicianTrailGeoJSON(ownerB, { technicianId: ownerA.userId }).features, []);
    assert.throws(() => store.recordTechnicianTrailPoint(ownerB, {
      technicianId: ownerA.userId,
      latitude: 29.9792,
      longitude: 31.1342,
      recordedAt,
      source: 'device'
    }), /TECHNICIAN_IDENTITY_MISMATCH/);
  } finally {
    close(f);
  }
});


test('REQ-04: dispatcher map check-ins remain tenant-isolated in the same database', () => {
  const f = fixture(), store = new Store(f.db, { sessionTtlHours: 24 });
  try {
    store.bootstrap({ orgName: 'Dispatcher Map Tenant A', email: 'map-owner-a@example.com', password: 'Strong-pass-2026' });
    const ownerA = store.login('map-owner-a@example.com', 'Strong-pass-2026');
    const workOrder = store.createWorkOrder(ownerA, { title: 'Tenant A mapped work order' });
    const appointment = store.createAppointment(ownerA, {
      workOrderId: workOrder.id,
      technicianId: ownerA.userId,
      startAt: '2030-01-02T10:00:00.000Z',
      endAt: '2030-01-02T11:00:00.000Z'
    });
    const checkedInAt = '2030-01-02T10:05:00.000Z';
    f.db.prepare("UPDATE appointments SET status='en_route',checkin_latitude=?,checkin_longitude=?,checkin_accuracy_m=?,checked_in_at=?,checked_in_by=? WHERE id=? AND organization_id=?")
      .run(30.0444, 31.2357, 8, checkedInAt, ownerA.userId, appointment.id, ownerA.organizationId);

    const organizationB = 'org_map_b_' + crypto.randomUUID().replace(/-/g, '');
    const userB = 'usr_map_b_' + crypto.randomUUID().replace(/-/g, '');
    const createdAt = new Date().toISOString();
    f.db.prepare('INSERT INTO organizations VALUES (?,?,?)').run(organizationB, 'Dispatcher Map Tenant B', createdAt);
    f.db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(userB, 'map-owner-b@example.com', hashPassword('Strong-pass-2026'), 'active', createdAt);
    f.db.prepare('INSERT INTO memberships VALUES (?,?,?,?)').run(userB, organizationB, 'owner', createdAt);
    const ownerB = store.login('map-owner-b@example.com', 'Strong-pass-2026');

    const mapA = store.dispatcherMap(ownerA);
    const mapB = store.dispatcherMap(ownerB);
    assert.equal(mapA.pointCount, 1);
    assert.equal(mapA.points[0].appointmentId, appointment.id);
    assert.equal(mapA.points[0].technicianId, ownerA.userId);
    assert.equal(mapB.pointCount, 0);
    assert.deepEqual(mapB.points, []);
    assert.equal(JSON.stringify(mapB).includes(appointment.id), false);
    assert.equal(JSON.stringify(mapB).includes('31.2357'), false);
  } finally {
    close(f);
  }
});
