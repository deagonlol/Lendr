import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PaymentMethod } from '@/components/payment-method';
import { PayoutSetup } from '@/components/payout-setup';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { usePaymentAccount } from '@/hooks/use-payment-account';
import { useTheme } from '@/hooks/use-theme';
import { PAYMENTS_ENABLED } from '@/lib/data/payments';

/** Your card (for borrowing and buying) and your payouts (for lending and selling). */
export default function PaymentsScreen() {
  const theme = useTheme();
  const { account, reload } = usePaymentAccount({ checkPayouts: true });

  if (!PAYMENTS_ENABLED) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedText themeColor="textSecondary">In-app payments are coming soon.</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <PaymentMethod
              account={account}
              onSaved={reload}
              note="Charged when a lender or seller accepts your request, and for late or missing-item fees."
            />
          </View>
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <PayoutSetup ready={account?.payoutsReady ?? false} onChanged={reload} />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            Payments are processed by Stripe. Lendr never sees your full card or bank details.
          </ThemedText>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.six,
    gap: Spacing.three,
  },
  card: {
    padding: Spacing.three,
    borderRadius: 16,
  },
});
