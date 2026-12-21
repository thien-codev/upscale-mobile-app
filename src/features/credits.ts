// The wallet and estimate responses are undocumented in the spec. Read the first numeric field
// from a list of plausible names so the UI degrades gracefully (returns null when none is found).
function firstNumber(obj: unknown, keys: string[]): number | null {
  if (!obj || typeof obj !== 'object') {
    return null;
  }
  const rec = obj as Record<string, unknown>;
  for (const k of keys) {
    const v = rec[k];
    if (typeof v === 'number' && Number.isFinite(v)) {
      return v;
    }
    if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) {
      return Number(v);
    }
  }
  return null;
}

export const estimateCredits = (e: unknown) =>
  firstNumber(e, ['estimated_credits', 'total_credits', 'credits_required', 'credits', 'total', 'cost']);

export const walletBalance = (w: unknown) =>
  firstNumber(w, ['total_credits', 'balance', 'credits', 'available_credits', 'available', 'credit_balance']);

export function formatCredits(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
