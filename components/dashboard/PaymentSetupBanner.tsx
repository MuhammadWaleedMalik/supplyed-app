import React, { useEffect } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { loadPaymentReadiness } from '../../feature/dashboard/shared/apis/paymentReadinessApi';
import {
  PaymentRole,
  showPaymentSetup,
} from '../../feature/dashboard/shared/store/paymentSetupSlice';
import { useForegroundRefresh } from '../../feature/dashboard/shared/hooks/useForegroundRefresh';
import { onPaymentFlowsChanged } from '../../utils/payments/flowCoordinator';
import Button from '../Ui/Button';
import { createThemedStyles } from '../Ui/theme';
import SchoolBillingCard from './SchoolBillingCard';
import PayoutAccountCard from './PayoutAccountCard';

export default function PaymentSetupBanner({ role }: { role: PaymentRole }) {
  const styles = useStyles();
  const dispatch = useAppDispatch();
  const status = useAppSelector(state => state.paymentSetup[role]);
  const open = useAppSelector(state => state.paymentSetup.open);
  const refresh = () => loadPaymentReadiness(role).catch(() => {});

  useEffect(() => {
    const check = () => loadPaymentReadiness(role).catch(() => {});
    check();
    return onPaymentFlowsChanged(check);
  }, [role]);
  useForegroundRefresh(refresh, true, 0);

  const school = role === 'school';
  const checking = status === 'unknown' || status === 'loading';
  function close() {
    dispatch(showPaymentSetup(false));
    refresh();
  }

  return (
    <>
      {status !== 'ready' ? (
        <View style={styles.banner}>
          <Text style={styles.title} accessibilityLiveRegion="polite">
            {checking
              ? 'Checking payment setup…'
              : status === 'error'
              ? 'Payment setup could not be checked'
              : school
              ? 'Connect your card with Stripe'
              : 'Connect your bank with Stripe'}
          </Text>
          <Text style={styles.text}>
            {school
              ? 'A ready card is required to post jobs or invite teachers. Chat, settings and other features are still available.'
              : 'Bank payouts must be ready before you apply or accept a job. You can still browse all jobs, chat and use settings.'}
          </Text>
          <View style={styles.actions}>
            <Button
              compact
              title={school ? 'Connect card' : 'Set up bank payouts'}
              onPress={() => dispatch(showPaymentSetup(true))}
            />
            <Button
              compact
              variant="link"
              title={status === 'error' ? 'Retry' : 'Check again'}
              disabled={checking}
              onPress={refresh}
            />
          </View>
        </View>
      ) : null}
      {open ? (
        <Modal visible animationType="slide" onRequestClose={close}>
          <SafeAreaView style={styles.screen}>
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.title}>
                {school ? 'Connect a payment card' : 'Set up bank payouts'}
              </Text>
              <Text style={styles.text}>
                Your form stays open behind this screen. After setup, return to
                it and submit when you are ready.
              </Text>
              {school ? (
                <SchoolBillingCard />
              ) : (
                <PayoutAccountCard showBalance={false} />
              )}
              <Button
                title="Back to my screen"
                variant="outline"
                onPress={close}
              />
            </ScrollView>
          </SafeAreaView>
        </Modal>
      ) : null}
    </>
  );
}

const useStyles = createThemedStyles(colors => ({
  banner: {
    padding: 12,
    gap: 6,
    backgroundColor: colors.brandTint,
    borderBottomWidth: 1,
    borderColor: colors.brandBorder,
  },
  title: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  text: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  screen: { flex: 1, backgroundColor: colors.soft },
  content: { padding: 16, gap: 16 },
}));
