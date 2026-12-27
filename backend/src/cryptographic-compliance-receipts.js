'use strict';
const crypto = require('node:crypto');

const SCHEMA = 'opscore.cryptographic-compliance-receipt.v1';
const PQ_ALGORITHMS = new Set(['ML-DSA-65', 'ML-DSA-87']);
const HASH_RE = /^[a-f0-9]{64}$/;

function canonicalValue(value, state, depth) {
  state.nodes++;
  if (state.nodes > 10000 || depth > 32) throw new Error('RECEIPT_VALUE_LIMIT_EXCEEDED');
  if (typeof value === 'string') { state.bytes += Buffer.byteLength(value, 'utf8'); if (state.bytes > 65536) throw new Error('RECEIPT_VALUE_BYTE_LIMIT_EXCEEDED'); return JSON.stringify(value); }
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (!value || typeof value !== 'object') throw new Error('RECEIPT_VALUE_NOT_CANONICAL_JSON');
  const array = Array.isArray(value);
  const proto = Object.getPrototypeOf(value);
  if (array ? proto !== Array.prototype : (proto !== Object.prototype && proto !== null)) throw new Error('RECEIPT_VALUE_NOT_PLAIN_JSON');
  if (state.active.has(value)) throw new Error('RECEIPT_VALUE_CIRCULAR');
  state.active.add(value);
  try {
    const keys = Reflect.ownKeys(value);
    if (keys.some(key => typeof key === 'symbol') || keys.length > 1000) throw new Error('RECEIPT_VALUE_KEYS_INVALID');
    if (array) {
      if (keys.some(key => key !== 'length' && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length))) throw new Error('RECEIPT_ARRAY_PROPERTIES_INVALID');
      const out = [];
      for (let i = 0; i < value.length; i++) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(i));
        if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new Error('RECEIPT_ARRAY_ACCESSOR_OR_HOLE');
        out.push(canonicalValue(descriptor.value, state, depth + 1));
      }
      return '[' + out.join(',') + ']';
    }
    const out = [];
    for (const key of keys.sort((a, b) => String(a).localeCompare(String(b)))) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new Error('RECEIPT_OBJECT_ACCESSOR_OR_HIDDEN');
      if (key.length > 256) throw new Error('RECEIPT_VALUE_KEY_LIMIT_EXCEEDED');
      state.bytes += Buffer.byteLength(key, 'utf8');
      if (state.bytes > 65536) throw new Error('RECEIPT_VALUE_BYTE_LIMIT_EXCEEDED');
      out.push(JSON.stringify(key) + ':' + canonicalValue(descriptor.value, state, depth + 1));
    }
    return '{' + out.join(',') + '}';
  } finally {
    state.active.delete(value);
  }
}
function canonical(value) {
  return canonicalValue(value, { active: new Set(), nodes: 0, bytes: 0 }, 0);
}
function sha256(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
function keyOf(input, type) {
  const key = input?.type ? input : crypto.createPrivateKey(input);
  if (key.asymmetricKeyType !== type) throw new Error('RECEIPT_CLASSICAL_KEY_TYPE_INVALID');
  return key;
}
function createClaimCommitments(claims) {
  if (!Array.isArray(claims) || claims.length < 1 || claims.length > 64) throw new Error('RECEIPT_CLAIMS_INVALID');
  const names = new Set();
  const disclosures = [];
  const commitments = claims.map(item => {
    if (!item || typeof item.name !== 'string' || !/^[a-z][a-z0-9_.-]{0,63}$/.test(item.name) || names.has(item.name) || !Object.hasOwn(item, 'value')) throw new Error('RECEIPT_CLAIM_INVALID');
    names.add(item.name);
    const salt = crypto.randomBytes(32).toString('base64url');
    const value = canonical(item.value);
    const digest = sha256(Buffer.concat([Buffer.from(salt), Buffer.from('\0'), Buffer.from(value)]));
    disclosures.push({ name: item.name, value: item.value, salt });
    return { name: item.name, commitmentSha256: digest };
  });
  return { commitments, disclosures };
}
function verifyClaimDisclosure(commitment, disclosure) {
  try {
    if (!commitment || !disclosure || commitment.name !== disclosure.name || typeof disclosure.salt !== 'string') return false;
    const digest = sha256(Buffer.concat([Buffer.from(disclosure.salt), Buffer.from('\0'), Buffer.from(canonical(disclosure.value))]));
    return HASH_RE.test(String(commitment.commitmentSha256 || '')) && crypto.timingSafeEqual(Buffer.from(digest, 'hex'), Buffer.from(commitment.commitmentSha256, 'hex'));
  } catch { return false; }
}
async function createHybridComplianceReceipt(input, options = {}) {
  if (!input || typeof input !== 'object' || !HASH_RE.test(String(input.eventHash || ''))) throw new Error('RECEIPT_EVENT_HASH_REQUIRED');
  if (typeof input.organizationRef !== 'string' || !input.organizationRef.trim() || typeof input.subjectRef !== 'string' || !input.subjectRef.trim()) throw new Error('RECEIPT_SUBJECT_REQUIRED');
  const algorithm = String(options.pqAlgorithm || '');
  if (!PQ_ALGORITHMS.has(algorithm)) throw new Error('RECEIPT_PQ_ALGORITHM_REQUIRED');
  if (typeof options.pqSign !== 'function' || typeof options.pqKeyId !== 'string' || !options.pqKeyId.trim()) throw new Error('RECEIPT_PQ_SIGNER_REQUIRED');
  const privateKey = keyOf(options.ed25519PrivateKey, 'ed25519');
  const { commitments, disclosures } = createClaimCommitments(input.claims || []);
  const payload = {
    schemaVersion: SCHEMA,
    receiptId: crypto.randomUUID(),
    issuedAt: new Date(options.issuedAt || Date.now()).toISOString(),
    organizationRefSha256: sha256(input.organizationRef),
    subjectRefSha256: sha256(input.subjectRef),
    eventHash: input.eventHash,
    claims: commitments,
    signatureSuite: 'Ed25519+' + algorithm,
    claimsDisclosure: 'salted-sha256-commitments-not-zero-knowledge'
  };
  const bytes = Buffer.from(canonical(payload));
  const classical = crypto.sign(null, bytes, privateKey);
  const pq = await options.pqSign(bytes, { algorithm, keyId: options.pqKeyId });
  if (!(Buffer.isBuffer(pq) || pq instanceof Uint8Array) || !pq.length) throw new Error('RECEIPT_PQ_SIGNATURE_INVALID');
  return {
    receipt: {
      payload,
      signatures: [
        { algorithm: 'Ed25519', keyId: String(options.ed25519KeyId || 'ed25519-default'), signature: classical.toString('base64') },
        { algorithm, keyId: options.pqKeyId, signature: Buffer.from(pq).toString('base64') }
      ]
    },
    // Keep plaintext claim values outside the shareable receipt envelope.
    disclosurePackage: disclosures
  };
}
async function verifyHybridComplianceReceipt(envelope, options = {}) {
  try {
    if (!envelope?.payload || !Array.isArray(envelope.signatures) || envelope.signatures.length !== 2) return { valid: false, reason: 'RECEIPT_ENVELOPE_INVALID' };
    const payload = envelope.payload;
    if (payload.schemaVersion !== SCHEMA || !/^[0-9a-f-]{36}$/i.test(String(payload.receiptId || '')) || !Number.isFinite(Date.parse(payload.issuedAt)) || !HASH_RE.test(String(payload.eventHash || '')) || !HASH_RE.test(String(payload.organizationRefSha256 || '')) || !HASH_RE.test(String(payload.subjectRefSha256 || '')) || !Array.isArray(payload.claims) || payload.claims.length < 1 || payload.claims.length > 64 || payload.claims.some(x => !x || !/^[a-z][a-z0-9_.-]{0,63}$/.test(String(x.name || '')) || !HASH_RE.test(String(x.commitmentSha256 || ''))) || payload.claimsDisclosure !== 'salted-sha256-commitments-not-zero-knowledge' || payload.signatureSuite !== 'Ed25519+' + options.pqAlgorithm || !PQ_ALGORITHMS.has(options.pqAlgorithm)) return { valid: false, reason: 'RECEIPT_PAYLOAD_INVALID' };
    if (canonical(payload) !== canonical(JSON.parse(canonical(payload)))) return { valid: false, reason: 'RECEIPT_CANONICALIZATION_FAILED' };
    const bytes = Buffer.from(canonical(payload));
    const classicalRecord = envelope.signatures.find(x => x.algorithm === 'Ed25519');
    const pqRecord = envelope.signatures.find(x => x.algorithm === options.pqAlgorithm);
    if (!classicalRecord || !pqRecord || typeof options.ed25519PublicKey === 'undefined' || typeof options.pqVerify !== 'function' || typeof options.pqKeyId !== 'string' || !options.pqKeyId.trim() || typeof options.ed25519KeyId !== 'string' || !options.ed25519KeyId.trim() || pqRecord.keyId !== options.pqKeyId || classicalRecord.keyId !== options.ed25519KeyId) return { valid: false, reason: 'RECEIPT_VERIFIER_REQUIRED' };
    const publicKey = options.ed25519PublicKey?.type === 'public' ? options.ed25519PublicKey : crypto.createPublicKey(options.ed25519PublicKey);
    if (publicKey.asymmetricKeyType !== 'ed25519') return { valid: false, reason: 'RECEIPT_CLASSICAL_KEY_TYPE_INVALID' };
    const classicalBytes = Buffer.from(String(classicalRecord.signature || ''), 'base64');
    const pqBytes = Buffer.from(String(pqRecord.signature || ''), 'base64');
    if (!classicalBytes.length || classicalBytes.toString('base64') !== classicalRecord.signature || !pqBytes.length || pqBytes.toString('base64') !== pqRecord.signature) return { valid: false, reason: 'RECEIPT_SIGNATURE_ENCODING_INVALID' };
    const classicalValid = crypto.verify(null, bytes, publicKey, classicalBytes);
    const pqValid = await options.pqVerify(bytes, pqBytes, { algorithm: options.pqAlgorithm, keyId: pqRecord.keyId });
    return { valid: classicalValid && pqValid === true, classicalValid, postQuantumValid: pqValid === true, reason: classicalValid && pqValid === true ? null : 'RECEIPT_SIGNATURE_INVALID', zeroKnowledgeProof: false };
  } catch (error) {
    return { valid: false, reason: String(error?.message || 'RECEIPT_VERIFY_FAILED').slice(0, 120) };
  }
}
module.exports = { SCHEMA, PQ_ALGORITHMS, canonical, createClaimCommitments, verifyClaimDisclosure, createHybridComplianceReceipt, verifyHybridComplianceReceipt };
