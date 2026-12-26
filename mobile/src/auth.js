import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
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

const secureRequireAuth = {
  requireAuthentication: true,
  authenticationPrompt: 'Authenticate to unlock OpsCore',
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
};
const secureDeviceOnly = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
};

async function deviceBiometricsReady() {
  try {
    const [hardware, enrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync()
    ]);
    return Boolean(hardware && enrolled);
  } catch {
    return false;
  }
}

async function promptLocalBiometric(reason) {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: reason || 'Unlock OpsCore',
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
    biometricsSecurityLevel: 'strong'
  });
  if (!result.success) {
    if (result.error === 'user_cancel' || result.error === 'system_cancel' || result.error === 'app_cancel') {
      throw new Error('BIOMETRIC_UNLOCK_CANCELLED');
    }
    throw new Error('BIOMETRIC_UNLOCK_FAILED');
  }
}

export async function saveAuth(value) {
  const normalized = normalizeAuth(value);
  currentAuth = null;
  try { await SecureStore.deleteItemAsync(KEY); } catch { /* replace legacy credential */ }
  try { await SecureStore.deleteItemAsync(PROTECTION_KEY); } catch { /* replace marker */ }

  const payload = JSON.stringify(normalized);
  const biometricsReady = await deviceBiometricsReady();

  // Prefer OS-bound SecureStore authentication when the platform supports it.
  if (biometricsReady) {
    try {
      await SecureStore.setItemAsync(KEY, payload, secureRequireAuth);
      await SecureStore.setItemAsync(PROTECTION_KEY, 'biometric-securestore-v1', secureDeviceOnly);
      currentAuth = { ...normalized, biometricEnabled: true, biometricMode: 'securestore' };
      return currentAuth;
    } catch {
      // Fall through to local-auth gate + device-only storage.
    }
    try {
      await SecureStore.setItemAsync(KEY, payload, secureDeviceOnly);
      await SecureStore.setItemAsync(PROTECTION_KEY, 'biometric-localauth-v1', secureDeviceOnly);
      currentAuth = { ...normalized, biometricEnabled: true, biometricMode: 'localauth' };
      return currentAuth;
    } catch {
      // Final fallback: in-memory session only for this process.
    }
  }

  currentAuth = { ...normalized, biometricEnabled: false, biometricMode: 'none' };
  return currentAuth;
}

export async function hasProtectedAuth() {
  try {
    const marker = await SecureStore.getItemAsync(PROTECTION_KEY, secureDeviceOnly);
    return marker === 'biometric-securestore-v1' || marker === 'biometric-localauth-v1' || marker === 'biometric-v1';
  } catch {
    return false;
  }
}

export async function hasStoredAuth() {
  return Boolean(currentAuth) || await hasProtectedAuth();
}

export async function unlockAuth() {
  if (currentAuth) return currentAuth;
  if (!(await hasProtectedAuth())) throw new Error('BIOMETRIC_SESSION_NOT_FOUND');

  let marker = 'biometric-v1';
  try {
    marker = (await SecureStore.getItemAsync(PROTECTION_KEY, secureDeviceOnly)) || marker;
  } catch {
    throw new Error('BIOMETRIC_UNLOCK_FAILED');
  }

  let raw;
  try {
    if (marker === 'biometric-localauth-v1') {
      await promptLocalBiometric('Unlock your OpsCore field session');
      raw = await SecureStore.getItemAsync(KEY, secureDeviceOnly);
    } else {
      // securestore-v1 and legacy biometric-v1 use SecureStore requireAuthentication
      raw = await SecureStore.getItemAsync(KEY, secureRequireAuth);
    }
  } catch (error) {
    const message = String(error?.message || '').toLowerCase();
    if (/cancel|dismiss|user canceled|authentication canceled/.test(message)) {
      throw new Error('BIOMETRIC_UNLOCK_CANCELLED');
    }
    // Retry once via explicit LocalAuthentication if SecureStore prompt is unavailable.
    try {
      await promptLocalBiometric('Unlock your OpsCore field session');
      raw = await SecureStore.getItemAsync(KEY, secureDeviceOnly);
    } catch (retryError) {
      const retryMessage = String(retryError?.message || '').toLowerCase();
      if (/cancel|dismiss|user canceled|authentication canceled/.test(retryMessage)) {
        throw new Error('BIOMETRIC_UNLOCK_CANCELLED');
      }
      throw new Error('BIOMETRIC_UNLOCK_FAILED');
    }
  }

  if (!raw) throw new Error('BIOMETRIC_CREDENTIAL_INVALIDATED');
  let normalized;
  try { normalized = normalizeAuth(JSON.parse(raw)); }
  catch { throw new Error('BIOMETRIC_CREDENTIAL_INVALID'); }
  currentAuth = {
    ...normalized,
    biometricEnabled: true,
    biometricMode: marker === 'biometric-localauth-v1' ? 'localauth' : 'securestore'
  };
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
  setLocalScope('anonymous');
  return cleared;
}
