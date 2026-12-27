// Mirrors the API's documented rules: password min 8 / max 72 with an uppercase letter and a digit;
// username required, 3-50 characters of letters, digits, underscore, dot or hyphen (backend schemas.py).
export function validateEmail(v: string): string | undefined {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? undefined : 'Enter a valid email address';
}

export function validatePassword(v: string): string | undefined {
  if (v.length < 8) {
    return 'At least 8 characters';
  }
  if (v.length > 72) {
    return 'At most 72 characters';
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
