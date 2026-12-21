import React, {useEffect, useState} from 'react';
import {AppState, StyleSheet, View} from 'react-native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {api} from '@/api/instance';
import {ApiError} from '@/api';
import {Button, Card, Screen, Text} from '@/components';
import {startPurchase} from '@/features/payments';
import {colors} from '@/theme';

export default function BuyCreditsScreen() {
  const qc = useQueryClient();
  const plans = useQuery({queryKey: ['plans'], queryFn: api.plans});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Coming back from the payment page: refresh the balance.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') {
        qc.invalidateQueries({queryKey: ['wallet']});
        qc.invalidateQueries({queryKey: ['transactions']});
      }
    });
    return () => sub.remove();
  }, [qc]);

  const buy = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      await startPurchase(id);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not open the payment page.');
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
