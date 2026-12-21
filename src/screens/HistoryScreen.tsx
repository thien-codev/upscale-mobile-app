import React, {useCallback, useState} from 'react';
import {Alert, StyleSheet, View} from 'react-native';
import {FlashList} from '@shopify/flash-list';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {useMutation, useQueries, useQuery, useQueryClient} from '@tanstack/react-query';
import type {ProcessingJob} from '@/api';
import {purgeDownloads} from '@/features/download';
import {api} from '@/api/instance';
import {Button, Card, Screen, Text} from '@/components';
import {jobPhase} from '@/features/jobStatus';
import {listGuestJobs, removeGuestJob, type GuestJob} from '@/state/guestJobs';
import {useSession} from '@/state/session';
import {colors} from '@/theme';

const HISTORY_LIMIT = 50; // GET /jobs has no offset or cursor, only `limit`.

export default function HistoryScreen() {
  const nav = useNavigation();
  const authed = useSession(s => s.status === 'authed');
  const qc = useQueryClient();
  const [guestJobs, setGuestJobs] = useState<GuestJob[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!authed) {
        listGuestJobs().then(setGuestJobs);
      }
    }, [authed]),
  );

  const list = useQuery({queryKey: ['jobs'], queryFn: async () => (await api.listJobs(HISTORY_LIMIT)).items, enabled: authed});
  const guestResults = useQueries({
    queries: guestJobs.map(g => ({queryKey: ['job', g.id], queryFn: () => api.getJob(g.id), enabled: !authed})),
  });
  const guestRows = guestResults.flatMap(r => (r.data ? [r.data] : []));
  const rows: ProcessingJob[] = authed ? list.data ?? [] : guestRows;

  const del = useMutation({
    mutationFn: (id: string) => (authed ? api.deleteJob(id) : removeGuestJob(id)),
    onMutate: async id => {
      await qc.cancelQueries({queryKey: ['jobs']});
      const prev = qc.getQueryData<ProcessingJob[]>(['jobs']);
      qc.setQueryData<ProcessingJob[]>(['jobs'], old => old?.filter(j => j.id !== id));
      setGuestJobs(g => g.filter(j => j.id !== id));
      return {prev};
    },
    onError: (_e, _id, ctx) => {
      qc.setQueryData(['jobs'], ctx?.prev);
      Alert.alert('Could not delete', 'Please try again.');
    },
    onSuccess: (_d, id) => purgeDownloads(id),
    onSettled: () => qc.invalidateQueries({queryKey: ['jobs']}),
  });
  const delAll = useMutation({
    mutationFn: () => api.deleteAllJobs(),
    onSuccess: () => purgeDownloads(),
    onMutate: async () => {
      await qc.cancelQueries({queryKey: ['jobs']});
      const prev = qc.getQueryData<ProcessingJob[]>(['jobs']);
      qc.setQueryData<ProcessingJob[]>(['jobs'], []);
      return {prev};
    },
    onError: (_e, _v, ctx) => {
      qc.setQueryData(['jobs'], ctx?.prev);
      Alert.alert('Could not delete', 'Please try again.');
    },
    onSettled: () => qc.invalidateQueries({queryKey: ['jobs']}),
  });

  const confirmDelete = (job: ProcessingJob) =>
    Alert.alert('Delete this item?', `${job.input_filename} and its files will be removed.`, [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Delete', style: 'destructive', onPress: () => del.mutate(job.id)},
    ]);
  const confirmDeleteAll = () =>
    Alert.alert('Delete all history?', 'All your jobs and their files will be permanently removed.', [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Delete all', style: 'destructive', onPress: () => delAll.mutate()},
    ]);

  const open = (job: ProcessingJob) =>
    nav.navigate(jobPhase(job.status) === 'completed' ? 'Result' : 'Processing', {jobId: job.id});

  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="h1" accessibilityRole="header">
          History
        </Text>
        {authed && rows.length > 0 ? <Button title="Delete all" variant="secondary" onPress={confirmDeleteAll} style={styles.small} /> : null}
      </View>
      {!authed ? (
        <Card>
          <Text variant="small" muted>
            Sign in to keep your results and see your full processing history. Recent jobs from this device are shown below.
          </Text>
          <Button title="Sign in" onPress={() => nav.navigate('SignIn')} />
        </Card>
      ) : null}
      {authed && list.isError ? (
        <Card>
          <Text variant="small" style={styles.error}>
            Couldn't load your history.
          </Text>
          <Button title="Retry" variant="secondary" onPress={() => list.refetch()} />
        </Card>
      ) : null}
      <View style={styles.flex}>
        <FlashList
          data={rows}
          keyExtractor={j => j.id}
          refreshing={authed ? list.isRefetching : false}
          onRefresh={authed ? () => list.refetch() : undefined}
          ListEmptyComponent={
            authed && list.isLoading ? (
              <Text muted>Loading…</Text>
            ) : (
              <Text variant="small" style={styles.subtle}>
                {authed ? 'Nothing here yet. Your processed files will appear here, newest first.' : 'No recent jobs on this device.'}
              </Text>
            )
          }
          renderItem={({item}) => <Row job={item} onOpen={open} onDelete={confirmDelete} />}
        />
      </View>
    </Screen>
  );
}

const Row = React.memo(function HistoryRow({job, onOpen, onDelete}: {job: ProcessingJob; onOpen: (j: ProcessingJob) => void; onDelete: (j: ProcessingJob) => void}) {
  const phase = jobPhase(job.status);
  const active = phase === 'queued' || phase === 'processing' || phase === 'unknown';
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text variant="strong" numberOfLines={1} onPress={() => onOpen(job)} accessibilityRole="button" accessibilityLabel={`Open ${job.input_filename}`}>
          {job.input_filename}
        </Text>
        <Text variant="small" muted>
          {job.input_file_type} · {new Date(job.created_at).toLocaleString()}
        </Text>
        <Text variant="small" style={phase === 'failed' ? styles.error : styles.subtle}>
          {active ? `${job.status} · ${job.progress_percentage}%` : job.status}
          {phase === 'failed' && job.error_message ? ` · ${job.error_message}` : ''}
        </Text>
      </View>
      <Button title="Delete" variant="secondary" onPress={() => onDelete(job)} style={styles.small} />
    </View>
  );
});

const styles = StyleSheet.create({
  flex: {flex: 1},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  small: {minHeight: 44, paddingHorizontal: 12},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border},
  subtle: {color: colors.inkSubtle},
  error: {color: colors.danger},
});
