import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {useNavigation, useRoute, type RouteProp} from '@react-navigation/native';
import {useQuery} from '@tanstack/react-query';
import {ApiError} from '@/api';
import {api} from '@/api/instance';
import {userMessage} from '@/i18n/errors';
import {Button, Card, CompareSlider, ProgressBar, Screen, Text} from '@/components';
import {downloadResult, saveToLibrary, shareFile, type DownloadedResult} from '@/features/download';
import type {RootStackParamList} from '@/navigation/types';
import {useDraft} from '@/state/draft';
import {useSession} from '@/state/session';
import {colors} from '@/theme';

export default function ResultScreen() {
  const nav = useNavigation();
  const {jobId} = useRoute<RouteProp<RootStackParamList, 'Result'>>().params;
  const authed = useSession(s => s.status === 'authed');
  const original = useDraft(s => s.media);
  const settings = useDraft(s => s.settings);
  const job = useQuery({queryKey: ['job', jobId], queryFn: ({signal}) => api.getJob(jobId, {signal})});
  const [file, setFile] = useState<DownloadedResult>();
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string>();
  const abort = useRef<AbortController | null>(null);

  const isVideo = job.data?.input_file_type?.toLowerCase().startsWith('video') ?? original?.kind === 'video';
  const ext = isVideo ? 'mp4' : (job.data?.config as {output_format?: string} | null)?.output_format ?? settings.outputFormat;

  const load = async () => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setMessage(undefined);
    setLoading(true);
    setProgress(0);
    try {
      setFile(await downloadResult(jobId, {extension: ext, onProgress: setProgress, signal: ac.signal}));
    } catch (e) {
      if (!(e instanceof ApiError && e.kind === 'aborted')) {
        setMessage(userMessage(e, 'Download failed.'));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authed && job.data) {
      load();
    }
    return () => abort.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, job.data?.id]);

  const run = async (fn: (f: DownloadedResult) => Promise<void>, ok?: string) => {
    if (!file) {
      return;
    }
    try {
      await fn(file);
      setMessage(ok);
    } catch {
      setMessage('That did not work. Check permissions and free space, then try again.');
    }
  };

  const aspect = original?.width && original?.height ? original.width / original.height : 3 / 4;

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <Text variant="h1" accessibilityRole="header">
        Result
      </Text>

      {!authed ? (
        <Card>
          <Text variant="strong">Sign in to download</Text>
          <Text variant="small" muted>
            Your job is finished. Downloading the result needs an account.
          </Text>
          <Button title="Sign in" onPress={() => nav.navigate('SignIn')} />
        </Card>
      ) : loading ? (
        <Card>
          <Text variant="strong">Downloading result…</Text>
          <ProgressBar progress={progress * 100} />
        </Card>
      ) : file && !isVideo ? (
        <CompareSlider originalUri={original?.kind === 'image' ? original.uri : undefined} enhancedUri={file.uri} aspectRatio={aspect} />
      ) : file ? (
        <Card>
          <Text variant="strong">Your video is ready</Text>
          <Text variant="small" muted>
            Save or share it below. In-app video preview is not available yet.
          </Text>
        </Card>
      ) : null}

      {job.data ? (
        <View style={styles.meta}>
          <Text variant="small" muted>
            {job.data.input_filename} · {job.data.credits_consumed} credits used
          </Text>
        </View>
      ) : null}
      {message ? (
        <Text variant="small" style={styles.message} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}

      <View style={styles.actions}>
        {authed && !file && !loading ? <Button title="Download result" onPress={load} /> : null}
        <Button title="Save to library" disabled={!file} onPress={() => run(saveToLibrary, 'Saved to your library.')} />
        <Button title="Share" variant="secondary" disabled={!file} onPress={() => run(shareFile)} />
        <Button
          title="Process another file"
          variant="secondary"
          onPress={() => {
            useDraft.getState().reset();
            nav.reset({index: 0, routes: [{name: 'Tabs', params: {screen: 'Home'}}]});
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  meta: {gap: 4},
  message: {color: colors.inkSubtle},
  actions: {gap: 10},
});
