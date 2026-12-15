'use strict';

function decodeBase64(value) {
  if (typeof value !== 'string' || !value.length
      || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('EVIDENCE_BASE64_INVALID');
  }
  if (typeof globalThis.atob !== 'function') throw new Error('EVIDENCE_BASE64_DECODER_UNAVAILABLE');
  const decoded = globalThis.atob(value);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index += 1) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}

function encodeBase64(bytes) {
  if (typeof globalThis.btoa !== 'function') throw new Error('EVIDENCE_BASE64_ENCODER_UNAVAILABLE');
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return globalThis.btoa(binary);
}

export async function describeEvidenceBase64(contentBase64, digestSha256) {
  const bytes = decodeBase64(contentBase64);
  let digest;
  if (typeof digestSha256 === 'function') {
    digest = await digestSha256(bytes);
  } else {
    if (!globalThis.crypto?.subtle) throw new Error('EVIDENCE_SHA256_UNAVAILABLE');
    digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  }
  const digestBytes = digest instanceof Uint8Array ? digest : new Uint8Array(digest);
  if (digestBytes.byteLength !== 32) throw new Error('EVIDENCE_SHA256_INVALID');
  const sha256 = Array.from(digestBytes).map(value => value.toString(16).padStart(2, '0')).join('');
  return { totalBytes: bytes.byteLength, sha256 };
}

export function splitEvidenceBase64(contentBase64, chunkSizeBytes) {
  const size = Number(chunkSizeBytes);
  if (!Number.isSafeInteger(size) || size <= 0 || size > 1024 * 1024) {
    throw new Error('EVIDENCE_CHUNK_SIZE_INVALID');
  }
  const bytes = decodeBase64(contentBase64);
  if (!bytes.length) throw new Error('EVIDENCE_CONTENT_EMPTY');
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += size) {
    chunks.push(encodeBase64(bytes.subarray(offset, Math.min(offset + size, bytes.length))));
  }
  return chunks;
}
