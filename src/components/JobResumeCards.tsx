import React, {useCallback, useState} from 'react';
import {StyleSheet} from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {useActiveJob} from '@/features/useActiveJob';
import {useDraft} from '@/state/draft';
import {clearPendingUpload, loadPendingUpload, type PendingUpload} from '@/upload/pending';
import {Button} from './Button';
import {Card} from './Card';
import {Text} from './Text';

/** Cards on Home for work that outlived the screen: a job still running, or an upload that was cut off. */
export function JobResumeCards() {
  const nav = useNavigation();
  const active = useActiveJob();
  const [pending, setPending] = useState<PendingUpload | null>(null);

  useFocusEffect(
    useCallback(() => {
      loadPendingUpload()
        .then(async p => {
          if (p && (await ReactNativeBlobUtil.fs.exists(p.media.uri.replace(/^file:\/\//, '')))) {
            setPending(p);
          } else {
            if (p) {
              await clearPendingUpload();
            }
            setPending(null);
          }
        })
        .catch(() => setPending(null));
    }, []),
  );

  const resume = () => {
    if (!pending) {
      return;
    }
    useDraft.getState().setMedia(pending.media);
    useDraft.getState().patchSettings(pending.settings);
    nav.navigate('Tabs', {screen: 'Enhance'});
  };

  return (
    <>
      {active ? (
        <Card>
          <Text variant="strong" numberOfLines={1}>
            Enhancing {active.input_filename}
          </Text>
          <Text variant="small" muted>
            {active.progress_percentage > 0 ? `${Math.floor(active.progress_percentage)}% done` : 'Getting ready'}
          </Text>
          <Button title="View progress" variant="secondary" onPress={() => nav.navigate('Processing', {jobId: active.id})} />
        </Card>
      ) : null}
      {pending ? (
        <Card>
          <Text variant="strong" numberOfLines={1}>
            Upload not finished: {pending.media.name}
          </Text>
          <Text variant="small" muted>
            It continues where it stopped, so nothing is sent twice.
          </Text>
          <Button title="Resume upload" onPress={resume} />
          <Button
            title="Discard"
            variant="secondary"
            style={styles.discard}
            onPress={() => {
              clearPendingUpload();
              setPending(null);
            }}
          />
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({discard: {marginTop: 0}});
