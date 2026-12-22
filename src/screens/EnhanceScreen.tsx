import React, {useEffect, useState} from 'react';
import {Alert, StyleSheet, Switch, View} from 'react-native';
import Slider from '@react-native-community/slider';
import {useNavigation} from '@react-navigation/native';
import {useNetInfo} from '@react-native-community/netinfo';
import {useQuery} from '@tanstack/react-query';
import {api} from '@/api/instance';
import {Button, Card, ProgressBar, Screen, SegmentedControl, Text} from '@/components';
import {estimateCredits, formatCredits, walletBalance} from '@/features/credits';
import {isMeteredConnection, METERED_WARN_BYTES} from '@/features/network';
import {useUpload} from '@/features/useUpload';
import {formatBytes} from '@/media/limits';
import {useDraft} from '@/state/draft';
import {useSession} from '@/state/session';
import {colors, fonts} from '@/theme';

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function EnhanceScreen() {
  const nav = useNavigation();
  const {isConnected, isInternetReachable} = useNetInfo();
  const offline = isConnected === false || isInternetReachable === false;
  const {media, settings, patchSettings, reset} = useDraft();
  const authed = useSession(s => s.status === 'authed');
  const upload = useUpload();
  const kind = media?.kind ?? 'image';

  const scales = useQuery({queryKey: ['scales', kind], queryFn: () => api.supportedScales(kind), staleTime: 10 * 60_000});
  const debounced = useDebounced(settings, 400);
  const estimate = useQuery({
    queryKey: ['estimate', media?.uri, kind, debounced],
    enabled: !!media,
    queryFn: ({signal}) =>
      api.estimate(
        {
          file_size_mb: (media?.sizeBytes ?? 0) / (1024 * 1024),
          scale: debounced.scale,
          file_type: kind,
          denoise: debounced.denoise,
          sharpening: debounced.sharpening,
          face_enhance: debounced.faceEnhance,
        },
        {signal},
      ),
  });
  const wallet = useQuery({queryKey: ['wallet'], queryFn: api.wallet, enabled: authed});

  // After a top-up the balance covers the job again: drop the old server refusal.
  const {reset: resetUpload, state: uploadState} = upload;
  useEffect(() => {
    const c = estimateCredits(estimate.data);
    const b = authed ? walletBalance(wallet.data) : null;
    if (uploadState.phase === 'error' && uploadState.code === 'insufficient_credits' && c !== null && b !== null && b >= c) {
      resetUpload();
    }
  }, [uploadState, estimate.data, wallet.data, authed, resetUpload]);

  // Guests can only use the free 2x tier; never leave a locked size selected.
  useEffect(() => {
    if (!authed && settings.scale > 2) {
      patchSettings({scale: 2});
    }
  }, [authed, settings.scale, patchSettings]);

  if (!media) {
    return (
      <Screen>
        <Text variant="h1" accessibilityRole="header">
          Enhance
        </Text>
        <Text muted>Choose a photo or video on the Home tab first.</Text>
        <Button title="Choose a file" onPress={() => nav.navigate('Tabs', {screen: 'Home'})} />
      </Screen>
    );
  }

  const cost = estimateCredits(estimate.data);
  const balance = authed ? walletBalance(wallet.data) : null;
  const clientShort = cost !== null && balance !== null && balance < cost;
  // The server can also refuse for credits (balance changed elsewhere, stale estimate).
  const serverShort = upload.state.phase === 'error' && upload.state.code === 'insufficient_credits';
  const insufficient = clientShort || serverShort;
  const settling = debounced !== settings || estimate.isFetching;
  const uploading = upload.state.phase === 'uploading' || upload.state.phase === 'retrying';

  const options = (scales.data?.supported_scales ?? [2, 4, 8]).map(s => ({
    value: s,
    label: `${s}x`,
    locked: !authed && s > 2,
  }));

  const onScale = (s: number) => {
    if (!authed && s > 2) {
      nav.navigate('SignIn');
      return;
    }
    patchSettings({scale: s});
  };

  const enhance = async () => {
    // A large upload on mobile data or Low Data Mode asks first; a cut-off upload continues where it stopped.
    if (media.sizeBytes >= METERED_WARN_BYTES && (await isMeteredConnection())) {
      const go = await new Promise<boolean>(resolve =>
        Alert.alert('Upload on mobile data?', `This file is ${formatBytes(media.sizeBytes)} and you are not on Wi-Fi.`, [
          {text: 'Wait for Wi-Fi', style: 'cancel', onPress: () => resolve(false)},
          {text: 'Upload', onPress: () => resolve(true)},
        ]),
      );
      if (!go) {
        return;
      }
    }
    const job = await upload.start(media, settings);
    if (job) {
      nav.navigate('Processing', {jobId: job.id});
    }
  };

  return (
    <Screen scroll>
      <Text variant="eyebrow" muted>
        Settings
      </Text>
      <Card>
        <Text variant="strong" numberOfLines={1}>
          {media.name}
        </Text>
        <Text variant="small" muted>
          {formatBytes(media.sizeBytes)}
          {media.width && media.height ? ` · ${media.width}×${media.height}` : ''}
        </Text>
      </Card>

      <Text variant="strong">Upscaling factor</Text>
      <SegmentedControl accessibilityLabel="Upscaling factor" options={options} value={settings.scale} onChange={onScale} />
      {scales.isError ? (
        <Text variant="small" style={styles.error}>
          Couldn't load supported sizes. Showing defaults.
        </Text>
      ) : null}

      <LabeledSlider label="Denoising" value={settings.denoise} onChange={v => patchSettings({denoise: v})} />
      <LabeledSlider label="Sharpening" value={settings.sharpening} onChange={v => patchSettings({sharpening: v})} />

      <View style={styles.row}>
        <View style={styles.flex}>
          <Text variant="strong">Face enhancement</Text>
          <Text variant="small" muted>
            Applies the face model to detected faces
          </Text>
        </View>
        <Switch
          accessibilityLabel="Face enhancement"
          value={settings.faceEnhance}
          onValueChange={v => patchSettings({faceEnhance: v})}
          trackColor={{true: colors.primary}}
        />
      </View>

      {kind === 'image' ? (
        <>
          <Text variant="strong">Output format</Text>
          <SegmentedControl
            accessibilityLabel="Output format"
            options={[
              {value: 'png' as const, label: 'PNG'},
              {value: 'jpg' as const, label: 'JPG'},
              {value: 'webp' as const, label: 'WEBP'},
            ]}
            value={settings.outputFormat}
            onChange={v => patchSettings({outputFormat: v})}
          />
        </>
      ) : null}

      <Card>
        <Text variant="strong">
          {cost !== null ? `Estimated cost: ${formatCredits(cost)} credits` : settling ? 'Estimating cost…' : 'Estimate unavailable'}
        </Text>
        {balance !== null ? (
          <Text variant="small" muted>
            Your balance: {formatCredits(balance)} credits
          </Text>
        ) : null}
        {insufficient ? (
          <Text variant="small" style={styles.error} accessibilityLiveRegion="polite">
            {clientShort ? `You need ${formatCredits(cost! - balance!)} more credits for this job.` : 'You do not have enough credits for this job.'}
          </Text>
        ) : null}
      </Card>

      {uploading ? (
        <Card>
          <Text variant="strong">
            {upload.state.phase === 'retrying' ? `Retrying (attempt ${upload.state.attempt})…` : 'Uploading…'}
          </Text>
          <ProgressBar progress={upload.state.phase === 'uploading' ? upload.state.progress * 100 : undefined} />
          <Text variant="small" muted>
            Keep the app open until the upload finishes.
          </Text>
          <Button title="Cancel upload" variant="secondary" onPress={upload.cancel} />
        </Card>
      ) : (
        <>
          {upload.state.phase === 'error' && !serverShort ? (
            <Text variant="small" style={styles.error} accessibilityLiveRegion="polite">
              {upload.state.message}
            </Text>
          ) : null}
          {offline ? (
            <Text variant="small" style={styles.error} accessibilityLiveRegion="polite">
              You are offline. Connect to the internet to start the upscale.
            </Text>
          ) : null}
          {insufficient ? (
            // The file and settings stay in the draft, so coming back from a top-up lands here unchanged.
            <Button title="Add credits" onPress={() => nav.navigate('BuyCredits')} />
          ) : (
            <Button title="Enhance" onPress={enhance} disabled={settling || offline} />
          )}
          <Button title="Choose another file" variant="secondary" onPress={reset} />
        </>
      )}
    </Screen>
  );
}

function LabeledSlider({label, value, onChange}: {label: string; value: number; onChange: (v: number) => void}) {
  const [live, setLive] = useState(value);
  useEffect(() => setLive(value), [value]);
  return (
    <View style={styles.sliderBlock}>
      <View style={styles.row}>
        <Text variant="strong">{label}</Text>
        <Text style={styles.mono}>{live}</Text>
      </View>
      <Slider
        accessibilityLabel={label}
        minimumValue={0}
        maximumValue={100}
        step={1}
        value={value}
        onValueChange={v => setLive(Math.round(v))}
        onSlidingComplete={v => onChange(Math.round(v))}
        minimumTrackTintColor={colors.primary}
        thumbTintColor={colors.primary}
        style={styles.slider}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12},
  sliderBlock: {gap: 4},
  slider: {height: 40},
  mono: {fontFamily: fonts.bodyMedium, color: colors.inkSubtle},
  error: {color: colors.danger},
});
