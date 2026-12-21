import React from 'react';
import {useNavigation} from '@react-navigation/native';
import {Button, Card, Screen, Text} from '@/components';
import {useSession} from '@/state/session';
import {colors} from '@/theme';

export default function AccountScreen() {
  const nav = useNavigation();
  const {status, user, sessionExpired, signOut, clearExpiredNotice} = useSession();

  return (
    <Screen scroll>
      <Text variant="h1" accessibilityRole="header">
        Account
      </Text>
      {sessionExpired ? (
        <Card>
          <Text variant="strong">Your session expired</Text>
          <Text variant="small" muted>
            Please sign in again.
          </Text>
          <Button title="Dismiss" variant="secondary" onPress={clearExpiredNotice} />
        </Card>
      ) : null}
      {status === 'authed' && user ? (
        <Card>
          <Text variant="strong">{user.username ?? user.email}</Text>
          {user.username ? <Text variant="small" muted>{user.email}</Text> : null}
          <Text variant="small" style={{color: colors.inkSubtle}}>
            Member since {new Date(user.created_at).toLocaleDateString()}
          </Text>
          <Button title="Sign out" variant="secondary" onPress={signOut} />
        </Card>
      ) : status === 'guest' ? (
        <Card>
          <Text variant="strong">You're not signed in</Text>
          <Text variant="small" muted>
            Sign in to keep your results and see your processing history.
          </Text>
          <Button title="Sign in" onPress={() => nav.navigate('SignIn')} />
        </Card>
      ) : null}
      {__DEV__ ? <Button title="Debug settings" variant="secondary" onPress={() => nav.navigate('DebugSettings')} /> : null}
    </Screen>
  );
}
