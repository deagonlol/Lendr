import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getPayments, PAYMENTS_ENABLED, type Payment } from '@/lib/data/payments';
import { formatPrice } from '@/lib/format';
import { payOwed } from '@/lib/stripe-sheet';

const LABEL: Record<Payment['kind'], string> = {
  rental: 'Borrow',
  sale: 'Purchase',
  late_fee: 'Late fee',
  missing_item_fee: 'Missing-item fee',
};

type Props = {
  rentalId: string;
  userId: string;
  /** Changes when the borrow's status changes, so fees charged since then show up. */
  status: string;
};

/**
 * Late and missing-item fees are charged to the borrower's saved card automatically. If that
 * didn't go through, the borrower pays here; the lender sees that it's still owed.
 */
export function OwedFees({ rentalId, userId, status }: Props) {
  const theme = useTheme();
  const [owed, setOwed] = useState<Payment[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!PAYMENTS_ENABLED) return;
    let active = true;
    getPayments({ rentalId })
      .then((payments) => {
        if (active) setOwed(payments.filter((payment) => payment.status === 'requires_action'));
      })
      // Not critical to the screen; it tries again on the next status change.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [rentalId, status]);

  if (owed.length === 0) return null;

  async function handlePay(payment: Payment) {
    setBusy(payment.id);
    setError(null);
    try {
      if (await payOwed(payment.id)) setOwed((current) => current.filter((item) => item.id !== payment.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment failed. Try again.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={[styles.box, { backgroundColor: theme.backgroundElement }]}>
      {owed.map((payment) => {
        const mine = payment.payerId === userId;
        return (
          <View key={payment.id} style={styles.item}>
            <ThemedText type="smallBold" themeColor="danger">
              {LABEL[payment.kind]}: {formatPrice(payment.amount)} {mine ? 'due' : 'not paid yet'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {mine
                ? `Your card didn’t go through${payment.failureMessage ? ` (${payment.failureMessage})` : ''}. Pay with any card.`
                : 'Their card didn’t go through. They’ve been asked to pay, and it goes to you once they do.'}
            </ThemedText>
            {mine ? (
              <Button
                title={busy === payment.id ? 'Opening…' : `Pay ${formatPrice(payment.amount)}`}
                disabled={busy != null}
                onPress={() => handlePay(payment)}
              />
            ) : null}
          </View>
        );
      })}
      {error ? (
        <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: Spacing.three,
    borderRadius: 16,
    gap: Spacing.three,
  },
  item: {
    gap: Spacing.two,
  },
});
