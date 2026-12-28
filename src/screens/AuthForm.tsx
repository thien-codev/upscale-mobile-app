import React, {useRef, useState} from 'react';
import {Platform, Pressable, StyleSheet, View, type TextInputInstance} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {ApiError, type TokenResponse} from '@/api';
import {api} from '@/api/instance';
import {validateEmail, validatePassword, validateUsername} from '@/auth/validation';
import {userMessage} from '@/i18n/errors';
import {Button, Screen, Text, TextField} from '@/components';
import {currentProviders, notReadyMessage, signInWith, visibleProviders, type SocialProvider} from '@/auth/social';
import {useAppConfig} from '@/state/appConfig';
import {useSession} from '@/state/session';
import {colors} from '@/theme';

type Props = {mode: 'signin' | 'register'};

/** Shared form for the Sign in (design 07) and Create account screens. */
export default function AuthForm({mode}: Props) {
  const nav = useNavigation();
  const signIn = useSession(s => s.signIn);
  const register = mode === 'register';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);
  const usernameRef = useRef<TextInputInstance>(null);

  const features = useAppConfig(s => s.config?.features);
  const ready = currentProviders(features);
  const providers = visibleProviders(Platform.OS);
  /** Leaves the whole sign-in / sign-up flow, back to where the person started (never to the other auth screen). */
  const finish = () => {
    // Pops SignIn and Register together: back to the tab the person was on.
    const stack = nav as unknown as {popToTop?: () => void};
    stack.popToTop ? stack.popToTop() : nav.goBack();
  };
  const social = async (p: SocialProvider) => {
    setFormError(undefined);
    if (!ready.includes(p)) {
      setFormError(notReadyMessage(p));
      return;
    }
    setBusy(true);
    try {
      const t = await signInWith(p);
      if (t) {
        await signIn(t);
        finish();
      }
    } catch (e) {
      setFormError(userMessage(e, 'Could not sign in. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    const next = {
      // Sign in takes an email or a username; sign up needs a real email.
      email: register ? validateEmail(email) : email.trim() ? undefined : 'Enter your email or username',
      // Sign in only checks presence; the server owns credential rules.
      password: register ? validatePassword(password) : password ? undefined : 'Enter your password',
      username: register ? validateUsername(username) : undefined,
    };
    setErrors(next);
    setFormError(undefined);
    if (next.email || next.password || next.username) {
      return;
    }
    setBusy(true);
    try {
      const t: TokenResponse = register
        ? await api.register({email: email.trim(), password, username: username.trim()})
        : await api.login({username: email.trim(), password});
      await signIn(t);
      finish();
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'validation') {
        setErrors(
          Object.fromEntries(Object.entries(e.fieldErrors).map(([k, v]) => [k, v.join(', ')])),
        );
      } else if (e instanceof ApiError && (e.kind === 'unauthorized' || e.kind === 'client')) {
        setFormError(register ? userMessage(e) : 'Incorrect email, username or password');
      } else {
        setFormError(userMessage(e));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Account" onPress={() => nav.goBack()} style={styles.link}>
        <Text variant="strong" style={styles.back}>
          ← Account
        </Text>
      </Pressable>
      <Text variant="eyebrow" muted>
        Account
      </Text>
      <Text variant="hero" accessibilityRole="header">
        {register ? 'Create account' : 'Sign in'}
      </Text>
      <Text variant="small" muted>
        {register ? 'Create an account to keep your results and see your processing history.' : 'Sign in to keep your results and see your processing history.'}
      </Text>
      <TextField
        label={register ? 'Email' : 'Email or username'}
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        keyboardType={register ? 'email-address' : 'default'}
        autoCapitalize="none"
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        placeholder={register ? 'you@example.com' : 'you@example.com or username'}
      />
      <TextField
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        secureTextEntry
        autoComplete={register ? 'new-password' : 'current-password'}
        textContentType={register ? 'newPassword' : 'password'}
        returnKeyType={register ? 'next' : 'go'}
        onSubmitEditing={register ? () => usernameRef.current?.focus() : submit}
        placeholder="Password"
      />
      {register ? (
        <>
          <Text variant="small" muted>
            At least 8 characters, with one uppercase letter and one digit.
          </Text>
          <TextField
            ref={usernameRef}
            label="Username"
            value={username}
            onChangeText={setUsername}
            error={errors.username}
            autoCapitalize="none"
            autoComplete="username-new"
            placeholder="3 to 50 letters, digits, _ . -"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        </>
      ) : null}
      {formError ? (
        <Text variant="small" style={{color: colors.danger}} accessibilityLiveRegion="polite">
          {formError}
        </Text>
      ) : null}
      <Button title={register ? 'Create account' : 'Sign in'} onPress={submit} loading={busy} />
      {providers.length ? (
        <View style={styles.social}>
          <Text variant="small" muted style={styles.or}>
            or
          </Text>
          {providers.map(p => (
            <Button
              key={p}
              title={p === 'google' ? 'Continue with Google' : 'Continue with Apple'}
              variant={p === 'apple' ? 'dark' : 'secondary'}
              onPress={() => social(p)}
              disabled={busy}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="link"
          style={styles.link}
          onPress={() => (register ? nav.goBack() : nav.navigate('Register'))}>
          <Text variant="small" muted>
            {register ? 'Have an account? Sign in' : 'New here? Create an account'}
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  link: {minHeight: 44, justifyContent: 'center'},
  back: {color: colors.primaryDark},
  footer: {flexDirection: 'row', justifyContent: 'space-between'},
  social: {gap: 12},
  or: {textAlign: 'center'},
});
