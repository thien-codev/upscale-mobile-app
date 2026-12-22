import NetInfo from '@react-native-community/netinfo';

/** True on cellular, or when the OS marks the connection expensive (iOS Low Data Mode / Android metered). */
export async function isMeteredConnection(): Promise<boolean> {
  try {
    const s = await NetInfo.fetch();
    const details = s.details as {isConnectionExpensive?: boolean} | null;
    return s.type === 'cellular' || details?.isConnectionExpensive === true;
  } catch {
    return false;
  }
}

/** Transfers this large ask first on a metered connection. */
export const METERED_WARN_BYTES = 25 * 1024 * 1024;
