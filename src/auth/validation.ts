// Mirrors the API's documented rules: password min 8 / max 255 with an uppercase letter and a digit;
// username optional, 3-255 characters.
export function validateEmail(v: string): string | undefined {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? undefined : 'Enter a valid email address';
}

export function validatePassword(v: string): string | undefined {
  if (v.length < 8) {
    return 'At least 8 characters';
  }
  if (v.length > 255) {
    return 'At most 255 characters';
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
    return undefined;
  }
  return t.length >= 3 && t.length <= 255 ? undefined : 'Use 3 to 255 characters';
}
