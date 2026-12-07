import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type Props = {
  ready: boolean;
  onChanged: () => void;
};

/** Web stand-in for payout-setup.native.tsx: Stripe's embedded onboarding runs in the phone app. */
export function PayoutSetup({ ready }: Props) {
  return (
    <View style={styles.box}>
      <ThemedText type="smallBold">Getting paid</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {ready ? 'Payouts are on.' : 'Open Lendr on your phone to set up payouts.'}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: Spacing.two,
  },
});
