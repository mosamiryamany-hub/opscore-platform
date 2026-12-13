'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createClaimCommitments, verifyClaimDisclosure, createHybridComplianceReceipt, verifyHybridComplianceReceipt } = require('../src/cryptographic-compliance-receipts');

test('selective disclosure commitments verify disclosed claims without publishing values in receipt payload', () => {
  const { commitments, disclosures } = createClaimCommitments([{ name: 'work_order_completed', value: true }, { name: 'evidence_count', value: 4 }]);
  assert.equal(verifyClaimDisclosure(commitments[0], disclosures[0]), true);
  assert.equal(verifyClaimDisclosure(commitments[0], { ...disclosures[0], value: false }), false);
  assert.equal(JSON.stringify(commitments).includes('true'), false);
});

test('hybrid receipt requires an explicit post-quantum signer and verifier adapter', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const eventHash = 'a'.repeat(64);
  await assert.rejects(() => createHybridComplianceReceipt({ organizationRef: 'tenant-a', subjectRef: 'wo-a', eventHash, claims: [{ name: 'completed', value: true }] }, { ed25519PrivateKey: privateKey }), /RECEIPT_PQ_ALGORITHM_REQUIRED/);
  const envelope = await createHybridComplianceReceipt({ organizationRef: 'tenant-a', subjectRef: 'wo-a', eventHash, claims: [{ name: 'completed', value: true }] }, {
    ed25519PrivateKey: privateKey,
    ed25519KeyId: 'test-ed25519',
    pqAlgorithm: 'ML-DSA-65',
    pqKeyId: 'test-pq',
    pqSign: async bytes => crypto.createHash('sha512').update(bytes).digest()
  });
  const verified = await verifyHybridComplianceReceipt(envelope.receipt, {
    ed25519PublicKey: publicKey,
    ed25519KeyId: 'test-ed25519',
    pqKeyId: 'test-pq',
    pqAlgorithm: 'ML-DSA-65',
    pqVerify: async (bytes, signature) => crypto.timingSafeEqual(signature, crypto.createHash('sha512').update(bytes).digest())
  });
  assert.equal(verified.valid, true, JSON.stringify(verified));
  assert.equal(verified.classicalValid, true);
  assert.equal(verified.postQuantumValid, true);
  assert.equal(verified.zeroKnowledgeProof, false);
  assert.equal(envelope.receipt.payload.organizationRefSha256.length, 64);
  assert.equal(Object.hasOwn(envelope.receipt.payload, 'organizationRef'), false);
  assert.equal(Object.hasOwn(envelope.receipt, 'disclosures'), false);
  assert.equal(envelope.disclosurePackage[0].value, true);
});

test('hybrid receipt verification fails closed when the PQ verifier is absent or signature is tampered', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const input = { organizationRef: 'tenant-a', subjectRef: 'wo-a', eventHash: 'b'.repeat(64), claims: [{ name: 'approved', value: true }] };
  const envelope = await createHybridComplianceReceipt(input, {
    ed25519PrivateKey: privateKey, pqAlgorithm: 'ML-DSA-87', pqKeyId: 'pq-test',
    pqSign: async bytes => crypto.createHash('sha256').update(bytes).digest()
  });
  const missing = await verifyHybridComplianceReceipt(envelope.receipt, { ed25519PublicKey: publicKey, ed25519KeyId: 'ed25519-default', pqKeyId: 'pq-test', pqAlgorithm: 'ML-DSA-87' });
  assert.equal(missing.valid, false);
  const tampered = { ...envelope.receipt, signatures: envelope.receipt.signatures.map(x => x.algorithm === 'ML-DSA-87' ? { ...x, signature: Buffer.from('bad').toString('base64') } : x) };
  const invalid = await verifyHybridComplianceReceipt(tampered, {
    ed25519PublicKey: publicKey, ed25519KeyId: 'ed25519-default', pqKeyId: 'pq-test', pqAlgorithm: 'ML-DSA-87',
    pqVerify: async () => false
  });
  assert.equal(invalid.valid, false);
});

test('receipt canonicalization rejects cycles, accessors and sparse arrays without executing getters', () => {
  const { canonical } = require('../src/cryptographic-compliance-receipts');
  const cyclic = {}; cyclic.self = cyclic;
  assert.throws(() => canonical(cyclic), /RECEIPT_VALUE_CIRCULAR/);
  let called = false;
  const accessor = {};
  Object.defineProperty(accessor, 'secret', { enumerable: true, get() { called = true; return 'x'; } });
  assert.throws(() => canonical(accessor), /RECEIPT_OBJECT_ACCESSOR_OR_HIDDEN/);
  assert.equal(called, false);
  const sparse = []; sparse.length = 2; sparse[1] = 'x';
  assert.throws(() => canonical(sparse), /RECEIPT_ARRAY_ACCESSOR_OR_HOLE/);
});
