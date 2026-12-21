// The transactions response is undocumented; accept a bare array or common wrapper keys.
export type TransactionRow = {id: string; title: string; amount: number | null; date: string | null};

export function extractTransactions(data: unknown): TransactionRow[] {
  const list: unknown[] = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? ((['transactions', 'items', 'results', 'data'] as const)
          .map(k => (data as Record<string, unknown>)[k])
          .find(Array.isArray) as unknown[] | undefined) ?? []
      : [];
  return list.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const amount = ['amount', 'credits', 'delta'].map(k => r[k]).find(v => typeof v === 'number') as number | undefined;
    const title = [r.description, r.transaction_type, r.type, r.reason].find(v => typeof v === 'string') as string | undefined;
    const date = [r.created_at, r.timestamp, r.date].find(v => typeof v === 'string') as string | undefined;
    return {id: String(r.id ?? `${i}-${date ?? ''}`), title: title ?? 'Transaction', amount: amount ?? null, date: date ?? null};
  });
}
