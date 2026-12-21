/**
 * After the payment page closes the credits arrive through a webhook, which can lag a few seconds.
 * Polls the balance until it is above `startBalance`. Resolves to the new balance, or null if it never rose.
 */
export async function waitForTopUp(opts: {
  startBalance: number;
  getBalance: () => Promise<number | null>;
  attempts?: number;
  intervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
  isCancelled?: () => boolean;
}): Promise<number | null> {
  const attempts = opts.attempts ?? 8;
  const sleep = opts.sleep ?? (ms => new Promise<void>(r => setTimeout(r, ms)));
  for (let i = 0; i < attempts; i++) {
    if (opts.isCancelled?.()) {
      return null;
    }
    const b = await opts.getBalance().catch(() => null);
    if (b !== null && b > opts.startBalance) {
      return b;
    }
    if (i < attempts - 1) {
      await sleep(opts.intervalMs ?? 3000);
    }
  }
  return null;
}
