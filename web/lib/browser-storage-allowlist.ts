/**
 * Centralized allowlist of non-sensitive UI preference keys permitted in browser storage.
 *
 * Sensitive credentials, tokens, OTPs, PII, and authoritative academic/exam/payment data
 * must NEVER be stored in localStorage, sessionStorage, IndexedDB, or document.cookie.
 */

export const UI_PREFERENCE_ALLOWLIST_PATTERNS: readonly RegExp[] = [
  /^isharp_curriculum_prefs_[0-9a-f-]+$/i,
  /^isharp:dpp:card-lang:/,
  /^isharp:ui:(theme|sidebar|tab)(:|$)/,
];

export function isAllowedUiPreferenceKey(key: string): boolean {
  return UI_PREFERENCE_ALLOWLIST_PATTERNS.some((pattern) => pattern.test(key));
}

export function readUiPreference<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || !isAllowedUiPreferenceKey(key)) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeUiPreference<T>(key: string, value: T): void {
  if (typeof window === 'undefined' || !isAllowedUiPreferenceKey(key)) {
    return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}
