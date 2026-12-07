import {
  ConnectAccountOnboarding,
  ConnectComponentsProvider,
  ConnectPayouts,
  loadConnectAndInitialize,
} from '@stripe/stripe-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';
import { fetchPayoutsClientSecret, refreshPayoutStatus, STRIPE_PUBLISHABLE_KEY } from '@/lib/data/payments';

type Props = {
  ready: boolean;
  /** Called after onboarding closes, to reload payout status. */
  onChanged: () => void;
};

/**
 * Getting paid as a lender or seller: Stripe's embedded onboarding (identity and bank account),
 * then their payouts. The Stripe account belongs to the student; Lendr sends their share to it
 * after each handoff.
 */
export function PayoutSetup({ ready, onChanged }: Props) {
  const [onboarding, setOnboarding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connectInstance = useMemo(
    () =>
      loadConnectAndInitialize({
        publishableKey: STRIPE_PUBLISHABLE_KEY,
        fetchClientSecret: fetchPayoutsClientSecret,
        appearance: {
          variables: {
            colorPrimary: Colors.accent,
            colorBackground: Colors.background,
            colorText: Colors.text,
            colorSecondaryText: Colors.textSecondary,
            colorBorder: Colors.border,
          },
        },
      }),
    []
  );

  async function handleExit() {
    setOnboarding(false);
    try {
      await refreshPayoutStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t check your payout setup.');
    }
    onChanged();
  }

  if (!STRIPE_PUBLISHABLE_KEY) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Payouts aren’t set up in this build.
      </ThemedText>
    );
  }

  return (
    <ConnectComponentsProvider connectInstance={connectInstance}>
      <View style={styles.box}>
        <ThemedText type="smallBold">Getting paid</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {ready
            ? 'Payouts are on. Lendr sends your price after each pickup, and late or missing-item fees when they’re paid.'
            : 'Add your bank account to get paid when people borrow or buy from you. Stripe verifies your identity; it takes a few minutes.'}
        </ThemedText>
        <Button
          title={ready ? 'Update payout details' : 'Set up payouts'}
          variant={ready ? 'secondary' : 'primary'}
          onPress={() => setOnboarding(true)}
        />
        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
        {ready ? <ConnectPayouts style={styles.payouts} /> : null}
      </View>
      {onboarding ? (
        <ConnectAccountOnboarding
          title="Set up payouts"
          onExit={handleExit}
          onLoadError={() => setError('Couldn’t load payout setup. Try again.')}
        />
      ) : null}
    </ConnectComponentsProvider>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: Spacing.two,
  },
  payouts: {
    minHeight: 420,
  },
});
