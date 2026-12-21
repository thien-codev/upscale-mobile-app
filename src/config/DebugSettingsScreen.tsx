import React, {useState} from 'react';
import {Button, StyleSheet, Text, TextInput, View} from 'react-native';
import {getApiBaseUrl, setApiBaseUrlOverride} from './env';

/** Developer-only screen; render it only when `__DEV__` is true. */
export default function DebugSettingsScreen() {
  const [value, setValue] = useState(getApiBaseUrl());
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    try {
      await setApiBaseUrlOverride(value);
      setValue(getApiBaseUrl());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Active API base URL</Text>
      <TextInput
        accessibilityLabel="API base URL"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        style={styles.input}
        value={value}
        onChangeText={setValue}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title="Save" onPress={save} />
      <Button title="Reset to build config" onPress={() => setApiBaseUrlOverride(null).then(() => setValue(getApiBaseUrl()))} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {padding: 20, gap: 12},
  label: {fontSize: 14, color: '#1d1f20'},
  input: {borderWidth: 1, borderColor: '#c9cacb', padding: 12, borderRadius: 4, fontSize: 16},
  error: {color: '#b00020'},
});
