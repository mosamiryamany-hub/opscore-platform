import * as SecureStore from 'expo-secure-store';
import { setLocalScope } from './db';

const KEY = 'opscore.mobile.auth.v1';
const PROTECTION_KEY = 'opscore.mobile.auth.protection.v1';
let authExpiredHandler = null;
let currentAuth = null;

export function setAuthExpiredHandler(handler) {
  authExpiredHandler = typeof handler === 'function' ? handler : null;
  return () => { if (authExpiredHandler === handler) authExpiredHandler = null; };
}
export async function notifyAuthExpired() {
  if (authExpiredHandler) await authExpiredHandler();
}
function normalizeAuth(value) {
  const token = typeof value?.token === 'string' ? value.token : '';
  const userId = String(value?.userId || value?.user?.id || '').trim();
  const organizationId = String(value?.organizationId || value?.organization?.id || '').trim();
  if (!token || !userId || !organizationId) throw new Error('MOBILE_AUTH_RESPONSE_INVALID');
  return { ...value, token, userId, organizationId };
}
const secureOptions = {
  requireAuthentication: true,
  authenticationPrompt: 'Authenticate to unlock OpsCore',
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
};

export async function saveAuth(value) {
  const normalized = normalizeAuth(value);
  currentAuth = null;
  try { await SecureStore.deleteItemAsync(KEY); } catch { /* replace legacy credential or fail closed */ }
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(normalized), secureOptions);
    await SecureStore.setItemAsync(PROTECTION_KEY, 'biometric-v1', {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
    });
    currentAuth = { ...normalized, biometricEnabled: true };
    return currentAuth;
  } catch {
    try { await SecureStore.deleteItemAsync(KEY); } catch { /* no protected session is advertised */ }
    try { await SecureStore.deleteItemAsync(PROTECTION_KEY); } catch { /* non-secret marker is replaced on next login */ }
    currentAuth = { ...normalized, biometricEnabled: false };
    return currentAuth;
  }
}
export async function hasProtectedAuth() {
  try { return (await SecureStore.getItemAsync(PROTECTION_KEY)) === 'biometric-v1'; }
  catch { return false; }
}
export async function hasStoredAuth() {
  return Boolean(currentAuth) || await hasProtectedAuth();
}
export async function unlockAuth() {
  if (currentAuth) return currentAuth;
  if (!(await hasProtectedAuth())) throw new Error('BIOMETRIC_SESSION_NOT_FOUND');
  let raw;
  try {
    raw = await SecureStore.getItemAsync(KEY, secureOptions);
  } catch (error) {
    const message = String(error?.message || '').toLowerCase();
    if (/cancel|dismiss|user canceled|authentication canceled/.test(message)) throw new Error('BIOMETRIC_UNLOCK_CANCELLED');
    throw new Error('BIOMETRIC_UNLOCK_FAILED');
  }
  if (!raw) throw new Error('BIOMETRIC_CREDENTIAL_INVALIDATED');
  let normalized;
  try { normalized = normalizeAuth(JSON.parse(raw)); }
  catch { throw new Error('BIOMETRIC_CREDENTIAL_INVALID'); }
  currentAuth = { ...normalized, biometricEnabled: true };
  return currentAuth;
}
// API callers receive an in-memory session only after the biometric gate succeeds.
export async function loadAuth() {
  return currentAuth;
}
export function lockAuth() {
  currentAuth = null;
}
export async function clearAuth() {
  let cleared = true;
  try { await SecureStore.deleteItemAsync(KEY); } catch { cleared = false; }
  try { await SecureStore.deleteItemAsync(PROTECTION_KEY); } catch { cleared = false; }
  currentAuth = null;
  // Keep encrypted user-scoped offline actions for a later sign-in.
  setLocalScope('anonymous');
  return cleared;
}
