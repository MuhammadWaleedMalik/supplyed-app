import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useAppSelector } from '../../store/hooks';
import { loadPaymentReadiness } from '../../feature/dashboard/shared/apis/paymentReadinessApi';
import type { PaymentRole } from '../../feature/dashboard/shared/store/paymentSetupSlice';
import Button from '../Ui/Button';
import PayoutAccountCard from './PayoutAccountCard';
import SchoolBillingCard from './SchoolBillingCard';
import { useSettingsStyles } from './settingsStyles';

// Keep setup inside an open form, including forms shown in a native modal.
export default function PaymentSetupNotice({ role }: { role: PaymentRole }) {
  const styles = useSettingsStyles();
  const [open, setOpen] = useState(false);
  const status = useAppSelector(state => state.paymentSetup[role]);
  if (status === 'ready' && !open) return null;
  const checking = status === 'loading' || status === 'unknown';
  return (
    <View style={styles.section}>
      <Text style={styles.cardNote}>
        {checking
          ? 'Checking payment setup…'
          : status === 'error'
          ? 'Payment setup could not be checked. Retry before submitting.'
          : status === 'ready'
          ? 'Payment setup is ready. You can now submit your form.'
          : role === 'school'
          ? 'Connect a card before posting or inviting. Your form stays here.'
          : 'Finish bank payout setup before applying or accepting. Your form stays here.'}
      </Text>
      {open ? (
        <>
          {role === 'school' ? (
            <SchoolBillingCard />
          ) : (
            <PayoutAccountCard showBalance={false} />
          )}
          <Button
            title="Return to my form"
            variant="outline"
            onPress={() => setOpen(false)}
          />
        </>
      ) : (
        <Button
          title={role === 'school' ? 'Connect card' : 'Set up bank payouts'}
          onPress={() => setOpen(true)}
        />
      )}
      <Button
        title="Check payment setup"
        variant="link"
        disabled={checking}
        onPress={() => loadPaymentReadiness(role).catch(() => {})}
      />
    </View>
  );
}
