// Mirrors the API's documented rules: password min 8 / max 72 BYTES (UTF-8, as bcrypt and the backend count) with an uppercase letter and a digit;
// username required, 3-50 characters of letters, digits, underscore, dot or hyphen (backend schemas.py).
export function validateEmail(v: string): string | undefined {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? undefined : 'Enter a valid email address';
}

/** UTF-8 length in bytes (a non-ASCII character takes 2 to 4), without relying on TextEncoder. */
export function utf8Bytes(v: string): number {
  let n = 0;
  for (const ch of v) {
    const c = ch.codePointAt(0) as number;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

export function validatePassword(v: string): string | undefined {
  if (v.length < 8) {
    return 'At least 8 characters';
  }
  if (utf8Bytes(v) > 72) {
    return 'At most 72 bytes (accented or non-Latin characters count as more than one)';
  }
  if (!/[A-Z]/.test(v)) {
    return 'Include at least one uppercase letter';
  }
  if (!/\d/.test(v)) {
    return 'Include at least one digit';
  }
  return undefined;
}

export function validateUsername(v: string): string | undefined {
  const t = v.trim();
  if (t === '') {
    return 'Choose a username';
  }
  if (t.length < 3 || t.length > 50) {
    return 'Use 3 to 50 characters';
  }
  return /^[A-Za-z0-9_.-]+$/.test(t) ? undefined : 'Use letters, digits, _ . - only';
}
