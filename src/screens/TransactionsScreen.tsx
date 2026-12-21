import React from 'react';
import {StyleSheet, View} from 'react-native';
import {FlashList} from '@shopify/flash-list';
import {useInfiniteQuery} from '@tanstack/react-query';
import {api} from '@/api/instance';
import {Button, Screen, Text} from '@/components';
import {formatCredits} from '@/features/credits';
import {extractTransactions} from '@/features/transactions';
import {colors} from '@/theme';

const PAGE = 30;

export default function TransactionsScreen() {
  const q = useInfiniteQuery({
    queryKey: ['transactions'],
    initialPageParam: 0,
    queryFn: ({pageParam}) => api.transactions(PAGE, pageParam),
    getNextPageParam: (last, all) => (extractTransactions(last).length >= PAGE ? all.length * PAGE : undefined),
  });
  const rows = q.data?.pages.flatMap(extractTransactions) ?? [];
  return (
    <Screen>
      <Text variant="h1" accessibilityRole="header">
        Transactions
      </Text>
      {q.isError ? <Button title="Retry" variant="secondary" onPress={() => q.refetch()} /> : null}
      <View style={styles.flex}>
        <FlashList
          data={rows}
          keyExtractor={r => r.id}
          onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
          ListEmptyComponent={<Text variant="small" style={styles.subtle}>{q.isLoading ? 'Loading…' : 'No transactions yet.'}</Text>}
          renderItem={({item}) => (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text variant="strong">{item.title}</Text>
                {item.date ? <Text variant="small" muted>{new Date(item.date).toLocaleString()}</Text> : null}
              </View>
              {item.amount !== null ? <Text variant="strong">{item.amount > 0 ? '+' : ''}{formatCredits(item.amount)}</Text> : null}
            </View>
          )}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border},
  subtle: {color: colors.inkSubtle},
});
