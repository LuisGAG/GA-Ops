import type { AuthState, VendorRole, VendorSession } from '../types/auth';

const SESSION_STORAGE_KEY = 'gaops_site_tool_01_session_v1';

function readStorage(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (!globalThis.localStorage) return;
    if (value === null) {
      globalThis.localStorage.removeItem(key);
    } else {
      globalThis.localStorage.setItem(key, value);
    }
  } catch {
    // Ignora bloqueio de storage em ambientes restritos
  }
}

export function getDeviceId(): string {
  const key = 'gaops_site_tool_01_device_id';
  const existing = readStorage(key);
  if (existing) return existing;

  const generated =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  writeStorage(key, generated);
  return generated;
}

export function loadAuthState(nowMs = Date.now()): AuthState {
  const raw = readStorage(SESSION_STORAGE_KEY);
  if (!raw) {
    return { status: 'anonymous', session: null };
  }

  try {
    const session = JSON.parse(raw) as VendorSession;
    const expiresAtMs = Date.parse(session.tokenExpiresAt);
    const isExpired = Number.isFinite(expiresAtMs) && expiresAtMs <= nowMs;

    return {
      status: isExpired ? 'expired' : 'authenticated',
      session,
    };
  } catch {
    return { status: 'anonymous', session: null };
  }
}

export function saveVendorSession(session: VendorSession): void {
  writeStorage(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearVendorSession(): void {
  writeStorage(SESSION_STORAGE_KEY, null);
}

export function hasRole(session: VendorSession | null, allowedRoles: VendorRole[]): boolean {
  if (!session) return false;
  return allowedRoles.includes(session.role);
}

export function canAccessAdmin(session: VendorSession | null): boolean {
  return hasRole(session, ['admin', 'manager']);
}