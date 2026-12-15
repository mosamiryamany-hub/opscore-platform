import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

const KEY = 'opscore-mobile-evidence-key.v1';
const CRYPTO_VERSION = 'aes-256-gcm:v1';
let keyPromise = null;

function ensureCrypto() {
  if (typeof Crypto.getRandomValues !== 'function'
      || typeof Crypto.digest !== 'function'
      || typeof Crypto.aesEncryptAsync !== 'function'
      || typeof Crypto.aesDecryptAsync !== 'function'
      || typeof Crypto.AESEncryptionKey?.import !== 'function'
      || typeof Crypto.AESSealedData?.fromParts !== 'function'
      || typeof globalThis.btoa !== 'function'
      || typeof globalThis.atob !== 'function') {
    throw new Error('LOCAL_EVIDENCE_CRYPTO_UNAVAILABLE');
  }
}

function toB64(bytes) {
  let value = '';
  const array = new Uint8Array(bytes);
  for (let offset = 0; offset < array.length; offset += 0x8000) {
    value += String.fromCharCode(...array.subarray(offset, offset + 0x8000));
  }
  return globalThis.btoa(value);
}

function fromB64(value) {
  if (typeof value !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('LOCAL_EVIDENCE_BASE64_INVALID');
  }
  const decoded = globalThis.atob(value);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index += 1) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}

async function getKey() {
  ensureCrypto();
  if (!keyPromise) {
    keyPromise = (async () => {
      let raw = await SecureStore.getItemAsync(KEY);
      if (!raw) {
        const bytes = new Uint8Array(32);
        Crypto.getRandomValues(bytes);
        raw = toB64(bytes);
        await SecureStore.setItemAsync(KEY, raw, {
          keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
        });
      }
      const bytes = fromB64(raw);
      if (bytes.byteLength !== 32) throw new Error('LOCAL_EVIDENCE_KEY_LENGTH_INVALID');
      return Crypto.AESEncryptionKey.import(bytes);
    })().catch(error => { keyPromise = null; throw error; });
  }
  return keyPromise;
}

async function encryptBytes(bytes, aad = '') {
  ensureCrypto();
  const key = await getKey();
  const additionalData = toB64(new TextEncoder().encode(String(aad)));
  const sealed = await Crypto.aesEncryptAsync(new Uint8Array(bytes), key, { additionalData });
  const [iv, ciphertext] = await Promise.all([
    sealed.iv('base64'),
    sealed.ciphertext({ encoding: 'base64', includeTag: true })
  ]);
  return { cryptoVersion: CRYPTO_VERSION, ciphertext, iv, aad: String(aad) };
}

async function decryptBytes(record, aad = record?.aad ?? '') {
  ensureCrypto();
  if (!record || record.cryptoVersion !== CRYPTO_VERSION || record.aad !== String(aad)) {
    throw new Error('LOCAL_EVIDENCE_ENVELOPE_INVALID');
  }
  const key = await getKey();
  const sealed = Crypto.AESSealedData.fromParts(record.iv, record.ciphertext, 16);
  const additionalData = toB64(new TextEncoder().encode(String(aad)));
  return Crypto.aesDecryptAsync(sealed, key, { additionalData, output: 'bytes' });
}

/** Encrypts a base64-encoded evidence file while keeping the original bytes intact. */
export async function encryptLocalEvidence(contentBase64, aad = '') {
  if (typeof contentBase64 !== 'string' || contentBase64.length === 0) {
    throw new Error('LOCAL_EVIDENCE_CONTENT_INVALID');
  }
  return encryptBytes(fromB64(contentBase64), aad);
}

export async function decryptLocalEvidence(record, expectedAad) {
  if (typeof expectedAad !== 'string' || !expectedAad || record?.aad !== expectedAad) {
    throw new Error('LOCAL_EVIDENCE_SCOPE_MISMATCH');
  }
  return toB64(await decryptBytes(record, expectedAad));
}

/** Encrypts small textual records such as offline mutations and cached mission data. */
export async function encryptLocalText(value, aad = '') {
  return encryptBytes(new TextEncoder().encode(String(value)), aad);
}

export async function decryptLocalText(record, expectedAad = record?.aad ?? '') {
  const plain = await decryptBytes(record, expectedAad);
  return new TextDecoder().decode(plain);
}


export function randomBase64Url(byteLength = 32) {
  ensureCrypto();
  if (!Number.isInteger(byteLength) || byteLength < 16 || byteLength > 64) throw new Error('CRYPTO_RANDOM_LENGTH_INVALID');
  const bytes = new Uint8Array(byteLength);
  Crypto.getRandomValues(bytes);
  return toB64(bytes).split('+').join('-').split('/').join('_').replace(/=+$/g, '');
}

export async function sha256Base64Url(value) {
  ensureCrypto();
  const hash = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, new TextEncoder().encode(String(value)));
  return toB64(hash).split('+').join('-').split('/').join('_').replace(/=+$/g, '');
}

export async function sha256Hex(value) {
  ensureCrypto();
  const hash = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, new TextEncoder().encode(String(value)));
  return Array.from(new Uint8Array(hash)).map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Runs a non-persistent device crypto round-trip for Android/iOS acceptance. */
export async function runLocalCryptoSelfTest() {
  ensureCrypto();
  const value = 'OpsCore native crypto self-test v1';
  const aad = 'opscore:mobile:crypto-self-test:v1';
  const record = await encryptBytes(new TextEncoder().encode(value), aad);
  const plain = await decryptBytes(record, aad);
  if (new TextDecoder().decode(plain) !== value) throw new Error('LOCAL_EVIDENCE_AES_GCM_SELF_TEST_FAILED');
  const digest = await sha256Hex('abc');
  if (digest !== 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad') {
    throw new Error('LOCAL_EVIDENCE_SHA256_SELF_TEST_FAILED');
  }
  return { aesGcm: 'passed', sha256: 'passed', cryptoVersion: CRYPTO_VERSION };
}
