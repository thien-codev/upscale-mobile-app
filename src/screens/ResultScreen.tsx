import React, {useEffect, useRef, useState} from 'react';
import {Alert, StyleSheet, View} from 'react-native';
import {useNavigation, useRoute, type RouteProp} from '@react-navigation/native';
import {useQuery} from '@tanstack/react-query';
import {ApiError} from '@/api';
import {api} from '@/api/instance';
import {userMessage} from '@/i18n/errors';
import {Button, Card, CompareSlider, ProgressBar, Screen, Text} from '@/components';
import {downloadResult, saveToLibrary, shareFile, type DownloadedResult} from '@/features/download';
import {jobPhase} from '@/features/jobStatus';
import {isMeteredConnection} from '@/features/network';
import type {RootStackParamList} from '@/navigation/types';
import {useDraft} from '@/state/draft';
import {colors} from '@/theme';

/** Asks before a video (which can be hundreds of MB) is fetched on cellular or Low Data Mode. */
function confirmMetered(): Promise<boolean> {
  return new Promise(resolve =>
    Alert.alert('Download on mobile data?', 'This video can be large. You are not on Wi-Fi.', [
      {text: 'Wait for Wi-Fi', style: 'cancel', onPress: () => resolve(false)},
      {text: 'Download', onPress: () => resolve(true)},
    ]),
  );
}

export default function ResultScreen() {
  const nav = useNavigation();
  const {jobId} = useRoute<RouteProp<RootStackParamList, 'Result'>>().params;
  const original = useDraft(s => s.media);
  const settings = useDraft(s => s.settings);
  const job = useQuery({queryKey: ['job', jobId], queryFn: ({signal}) => api.getJob(jobId, {signal})});
  const expired = !!job.data && jobPhase(job.data.status) === 'completed' && job.data.result_available === false;
  // Signed links last a few minutes: they are fetched once for viewing and again for each download.
  const links = useQuery({
    queryKey: ['links', jobId],
    queryFn: ({signal}) => api.links(jobId, {signal}),
    enabled: !!job.data && !expired,
    staleTime: 3 * 60_000,
    gcTime: 5 * 60_000,
  });
  const [file, setFile] = useState<DownloadedResult>();
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string>();
  const retriedImage = useRef(false);
  const abort = useRef<AbortController | null>(null);

  const isVideo = job.data?.input_file_type?.toLowerCase().startsWith('video') ?? original?.kind === 'video';
  const ext = isVideo ? 'mp4' : (job.data?.config as {output_format?: string} | null)?.output_format ?? settings.outputFormat;

  /** Downloads on demand (or returns the cached copy). Nothing is downloaded just by opening the screen. */
  const ensureFile = async (): Promise<DownloadedResult | undefined> => {
    if (file) {
      return file;
    }
    if (isVideo && (await isMeteredConnection()) && !(await confirmMetered())) {
      return undefined;
    }
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setMessage(undefined);
    setLoading(true);
    setProgress(0);
    try {
      const f = await downloadResult(jobId, {extension: ext, onProgress: setProgress, signal: ac.signal});
      setFile(f);
      return f;
    } catch (e) {
      if (!(e instanceof ApiError && e.kind === 'aborted')) {
        setMessage(e instanceof ApiError && e.code === 'no_space' ? e.message : userMessage(e, 'Download failed.'));
      }
      return undefined;
    } finally {
      setLoading(false);
    }
  };

  const run = async (fn: (f: DownloadedResult) => Promise<void>, ok?: string) => {
    const f = await ensureFile();
    if (!f) {
      return;
    }
    try {
      await fn(f);
      setMessage(ok);
    } catch {
      setMessage('That did not work. Check permissions and free space, then try again.');
    }
  };

  useEffect(() => () => abort.current?.abort(), []);
  // An older server without preview URLs: fall back to downloading the image so it can be shown.
  const noPreview = !isVideo && !!links.data && !links.data.preview_url;
  useEffect(() => {
    if (noPreview && !file && !loading) {
      ensureFile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noPreview]);

  // The preview is a small file made for viewing; the full result is fetched only for Save and Share.
  const viewUri = file && !isVideo ? file.uri : links.data?.preview_url ?? undefined;
  const onImageError = () => {
    // A signed link may have expired while the picture was loading: get fresh ones once.
    if (!retriedImage.current) {
      retriedImage.current = true;
      links.refetch();
    } else {
      setMessage('The preview could not be loaded. Pull to try again or save the file.');
    }
  };
  const aspect = original?.width && original?.height ? original.width / original.height : 3 / 4;

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <Text variant="h1" accessibilityRole="header">
        Result
      </Text>

      {expired ? (
        <Card>
          <Text variant="strong">This result has expired</Text>
          <Text variant="small" muted>
            Results are kept for a limited time{job.data?.file_retention_hours ? ` (${job.data.file_retention_hours} hours)` : ''}. Process the file again to get a new copy.
          </Text>
        </Card>
      ) : loading ? (
        <Card>
          <Text variant="strong">Downloading result…</Text>
          <ProgressBar progress={progress * 100} />
        </Card>
      ) : !isVideo && viewUri ? (
        <CompareSlider
          originalUri={original?.kind === 'image' ? original.uri : undefined}
          enhancedUri={viewUri}
          aspectRatio={aspect}
          onEnhancedError={onImageError}
        />
      ) : isVideo ? (
        <Card>
          <Text variant="strong">Your video is ready</Text>
          <Text variant="small" muted>
            Download it to save or share. In-app video preview is not available yet.
          </Text>
        </Card>
      ) : links.isError ? (
        <Card>
          <Text variant="small" style={styles.error}>
            {userMessage(links.error, 'Could not load the preview.')}
          </Text>
          <Button title="Try again" variant="secondary" onPress={() => links.refetch()} />
        </Card>
      ) : (
        <Card>
          <Text variant="small" muted>
            Loading preview…
          </Text>
        </Card>
      )}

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
        {isVideo && !file && !loading && !expired ? <Button title="Download video" onPress={() => ensureFile()} /> : null}
        <Button title="Save to library" disabled={expired || loading} onPress={() => run(saveToLibrary, 'Saved to your library.')} />
        <Button title="Share" variant="secondary" disabled={expired || loading} onPress={() => run(shareFile)} />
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
  error: {color: colors.danger},
  actions: {gap: 10},
});
