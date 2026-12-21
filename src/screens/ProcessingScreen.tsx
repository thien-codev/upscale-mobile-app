import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {useNavigation, useRoute, type RouteProp} from '@react-navigation/native';
import {useQueryClient} from '@tanstack/react-query';
import {api} from '@/api/instance';
import {userMessage} from '@/i18n/errors';
import {Button, ProgressBar, Screen, Text} from '@/components';
import {formatDuration, jobPhase, progressView} from '@/features/jobStatus';
import {useJobPolling} from '@/features/useJobPolling';
import type {RootStackParamList} from '@/navigation/types';
import {colors} from '@/theme';

export default function ProcessingScreen() {
  const nav = useNavigation();
  const {jobId} = useRoute<RouteProp<RootStackParamList, 'Processing'>>().params;
  const qc = useQueryClient();
  const {data: job, isError, error} = useJobPolling(jobId);
  const [confirming, setConfirming] = useState(false);
  const [cancelError, setCancelError] = useState<string>();
  const [now, setNow] = useState(Date.now());
  const phase = job ? jobPhase(job.status) : 'queued';
  // When the percent last moved, so a long pause can be explained instead of looking frozen.
  const change = useRef({percent: -1, at: Date.now()});
  const percent = job?.progress_percentage ?? 0;
  if (percent !== change.current.percent) {
    change.current = {percent, at: Date.now()};
  }

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (phase === 'completed') {
      nav.reset({index: 1, routes: [{name: 'Tabs'}, {name: 'Result', params: {jobId}}]});
    }
  }, [phase, nav, jobId]);

  const cancel = async () => {
    setCancelError(undefined);
    try {
      await api.cancelJob(jobId);
      await qc.invalidateQueries({queryKey: ['job', jobId]});
      setConfirming(false);
    } catch (e) {
      setCancelError(
        userMessage(e, 'Could not cancel. Try again.'),
      );
    }
  };

  const goHome = () => nav.reset({index: 0, routes: [{name: 'Tabs'}]});
  const startedAt = job?.started_at ? Date.parse(job.started_at) : job ? Date.parse(job.created_at) : now;
  const elapsed = (now - startedAt) / 1000;

  const view = progressView({
    phase: phase === 'queued' ? 'queued' : 'processing',
    percent,
    estimateSeconds: job?.estimated_remaining_seconds,
    secondsSinceChange: Math.max(0, (now - change.current.at) / 1000),
  });

  if (phase === 'failed' || phase === 'cancelled') {
    return (
      <Screen>
        <Text variant="h1" accessibilityRole="header">
          {phase === 'failed' ? 'Something went wrong' : 'Job cancelled'}
        </Text>
        {job?.error_message ? <Text style={styles.error}>{job.error_message}</Text> : null}
        <View style={styles.actions}>
          <Button title="Try again with new settings" onPress={() => nav.reset({index: 0, routes: [{name: 'Tabs', params: {screen: 'Enhance'}}]})} />
          <Button title="Back to home" variant="secondary" onPress={goHome} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Text variant="h1" accessibilityRole="header">
        Enhancing your file
      </Text>
      <ProgressBar progress={view.percent} />
      <Text style={styles.mono} accessibilityLiveRegion="polite">
        {view.headline} · {formatDuration(elapsed)} elapsed
      </Text>
      {view.detail ? <Text muted>{view.detail}</Text> : null}
      <Text variant="small" muted>
        You can leave this screen. Your file keeps processing and appears in History when it is done.
      </Text>
      {isError && !job ? (
        <Text variant="small" style={styles.error}>
          {userMessage(error, 'Could not load the job status.')}
        </Text>
      ) : isError ? (
        <Text variant="small" style={styles.subtle}>
          Connection problem. Retrying…
        </Text>
      ) : null}
      <View style={styles.spacer} />
      {confirming ? (
        <View style={styles.actions}>
          <Text variant="strong">Cancel this job?</Text>
          {cancelError ? <Text variant="small" style={styles.error}>{cancelError}</Text> : null}
          <Button title="Yes, cancel job" variant="dark" onPress={cancel} />
          <Button title="Keep processing" variant="secondary" onPress={() => setConfirming(false)} />
        </View>
      ) : (
        <View style={styles.actions}>
          <Button title="Cancel" variant="secondary" onPress={() => setConfirming(true)} />
          <Button title="Leave and keep processing" variant="secondary" onPress={goHome} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  mono: {fontFamily: 'Barlow_500Medium', fontSize: 13, color: colors.inkSubtle},
  subtle: {color: colors.inkSubtle},
  error: {color: colors.danger},
  spacer: {flex: 1},
  actions: {gap: 10},
});
