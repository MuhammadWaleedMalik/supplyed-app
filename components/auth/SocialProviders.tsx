import { useGoogleLogin } from '../../feature/auth/hooks/useGoogleLogin';
import { AuthActions } from '../../feature/auth/apis/authApi';
import { googleSignInAvailable } from '../../feature/auth/apis/googleApi';
import React from 'react';
import { Text, View } from 'react-native';
import Button from '../Ui/Button';
import Icon from '../Ui/Icon';
import { createThemedStyles } from '../Ui/theme';
import { AccountType } from '../../utils/onboarding/onboardingData';

type Props = {
  role?: AccountType | null;
  actions: AuthActions;
  disabled?: boolean;
};

export default function SocialProviders({ role, actions, disabled }: Props) {
  const styles = useStyles();
  const google = useGoogleLogin(actions, role);

  if (!googleSignInAvailable) return null;

  const note = disabled
    ? 'Choose your profile type and agree to the terms to continue with Google.'
    : '';

  return (
    <View style={styles.content}>
      <View style={styles.buttons}>
        <Button
          title={google.loading ? 'Signing in...' : 'Continue with Google'}
          disabled={disabled || google.loading}
          icon={<Icon name="google" />}
          variant="social"
          onPress={google.signIn}
        />
      </View>
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {google.error ? (
        <Text accessibilityRole="alert" style={styles.note}>
          {google.error}
        </Text>
      ) : null}
      <View style={styles.divider}>
        <View style={styles.line} />
        <Text style={styles.dividerText}>EMAIL</Text>
        <View style={styles.line} />
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(colors => ({
  content: { gap: 10 },
  buttons: { gap: 10 },
  note: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { height: 1, flex: 1, backgroundColor: colors.brandBorder },
  dividerText: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
}));
