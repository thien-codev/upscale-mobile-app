import React, {useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {Button, JobResumeCards, Screen, Text} from '@/components';
import {formatBytes, limitsSummary, validateMedia} from '@/media/limits';
import {pickMedia} from '@/media/picker';
import {useDraft} from '@/state/draft';
import {colors} from '@/theme';

export default function HomeScreen() {
  const nav = useNavigation();
  const media = useDraft(s => s.media);
  const setMedia = useDraft(s => s.setMedia);
  const [error, setError] = useState<string>();

  const choose = async () => {
    setError(undefined);
    const res = await pickMedia();
    if ('media' in res) {
      const problem = validateMedia(res.media);
      if (problem) {
        setError(problem);
        return;
      }
      setMedia(res.media);
    } else if ('error' in res) {
      setError(res.error);
    }
  };

  return (
    <Screen scroll>
      <Text variant="hero" accessibilityRole="header">
        Upscale Images & Videos with AI
      </Text>
      <Text muted>
        Transform low-resolution media into stunning high-quality images and videos with powerful AI enhancement.
      </Text>
      <JobResumeCards />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={media ? 'Choose a different photo or video' : 'Choose a photo or video'}
        onPress={choose}
        style={styles.drop}>
        <View style={styles.plus}>
          <Text style={styles.plusText}>+</Text>
        </View>
        <Text variant="title">{media ? media.name : 'Choose a Photo or Video'}</Text>
        {media ? (
          <Text variant="small" muted>
            {media.kind === 'video' ? 'Video' : 'Image'} · {formatBytes(media.sizeBytes)}
            {media.width && media.height ? ` · ${media.width}×${media.height}` : ''}
            {media.durationSeconds ? ` · ${Math.round(media.durationSeconds)} s` : ''}
          </Text>
        ) : (
          <Text variant="small" style={styles.subtle}>
            {limitsSummary()}
          </Text>
        )}
      </Pressable>
      {error ? (
        <Text variant="small" style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Button
        title={media ? 'Continue to settings' : 'Upload'}
        onPress={() => (media ? nav.navigate('Tabs', {screen: 'Enhance'}) : choose())}
      />
      <Text variant="small" style={styles.subtle}>
        [Privacy and retention note, to be confirmed]
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  drop: {
    minHeight: 220,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 20,
  },
  plus: {width: 52, height: 52, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center'},
  plusText: {fontSize: 28, color: colors.primary},
  subtle: {color: colors.inkSubtle, textAlign: 'center'},
  error: {color: colors.danger},
});
