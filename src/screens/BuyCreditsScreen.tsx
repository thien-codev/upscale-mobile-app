import React, {useEffect, useRef, useState} from 'react';
import {AppState, StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {api} from '@/api/instance';
import {userMessage} from '@/i18n/errors';
import {Button, Card, Screen, Text} from '@/components';
import {formatCredits, walletBalance} from '@/features/credits';
import {startPurchase} from '@/features/payments';
import {waitForTopUp} from '@/features/topUp';
import {colors} from '@/theme';

export default function BuyCreditsScreen() {
  const qc = useQueryClient();
  const plans = useQuery({queryKey: ['plans'], queryFn: api.plans});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const nav = useNavigation();
  const pending = useRef<{startBalance: number} | null>(null); // set while a payment page is open
  const cancelled = useRef(false);
  useEffect(() => () => {
    cancelled.current = true;
  }, []);

  // Coming back from the payment page: refresh the balance.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s !== 'active') {
        return;
      }
      qc.invalidateQueries({queryKey: ['wallet']});
      qc.invalidateQueries({queryKey: ['transactions']});
      const p = pending.current;
      if (p) {
        pending.current = null;
        // Back from the payment page: wait for the credits, then return to where the person came from
        // (Enhance keeps the chosen file and settings in the draft).
        waitForTopUp({
          startBalance: p.startBalance,
          getBalance: async () => walletBalance(await api.wallet()),
          isCancelled: () => cancelled.current,
        }).then(b => {
          if (b !== null && !cancelled.current) {
            setAdded(b);
            qc.invalidateQueries({queryKey: ['wallet']});
            nav.goBack();
          }
        });
      }
    });
    return () => sub.remove();
  }, [qc, nav]);

  const buy = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      const start = walletBalance(await api.wallet().catch(() => null)) ?? 0;
      await startPurchase(id);
      pending.current = {startBalance: start};
    } catch (e) {
      setError(userMessage(e, 'Could not open the payment page.'));
    } finally {
      setBusy(null);
    }
  };

  const enabled = plans.data?.checkout_enabled !== false;
  return (
    <Screen>
      <Text variant="h1" accessibilityRole="header">
        Buy credits
      </Text>
      {plans.isError ? <Button title="Retry" variant="secondary" onPress={() => plans.refetch()} /> : null}
      {plans.isLoading ? <Text variant="small" muted>Loading…</Text> : null}
      {!enabled ? <Text variant="small" muted>Purchases are not available right now.</Text> : null}
      {added !== null ? (
        <Text variant="small" accessibilityLiveRegion="polite">
          Credits added. Your balance is {formatCredits(added)}.
        </Text>
      ) : null}
      {error ? <Text variant="small" style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      {plans.data?.credit_packs.map(p => (
        <Card key={p.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text variant="strong">{p.credits} credits</Text>
              <Text variant="small" muted>${p.price.toFixed(2)}</Text>
            </View>
            <Button title="Buy" onPress={() => buy(p.id)} disabled={!enabled || busy !== null} loading={busy === p.id} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  flex: {flex: 1},
  error: {color: colors.danger},
});
