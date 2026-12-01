import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { PaymentAccount } from '@/lib/data/payments';
import { addCard } from '@/lib/stripe-sheet';

type Props = {
  account: PaymentAccount | null;
  /** Called after a card is saved, to reload the account. */
  onSaved: () => void;
  /** Shown under the card, e.g. when it's charged. */
  note?: string;
};

const brandName = (brand: string) => brand.charAt(0).toUpperCase() + brand.slice(1).replace('_', ' ');

/** The card Lendr charges, with a button to add or change it. */
export function PaymentMethod({ account, onSaved, note }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasCard = account?.cardBrand != null;

  async function handleAdd() {
    setBusy(true);
    setError(null);
    try {
      const card = await addCard();
      if (card) onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t save the card. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <ThemedText type="smallBold">Payment method</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {account == null
              ? 'Loading…'
              : hasCard
                ? `${brandName(account.cardBrand!)}${account.cardLast4 ? ` ending in ${account.cardLast4}` : ''}`
                : 'No card yet'}
          </ThemedText>
        </View>
        <Button
          title={busy ? 'Opening…' : hasCard ? 'Change' : 'Add a card'}
          variant={hasCard ? 'secondary' : 'primary'}
          disabled={busy || account == null}
          onPress={handleAdd}
        />
      </View>
      {note ? (
        <ThemedText type="small" themeColor="textSecondary">
          {note}
        </ThemedText>
      ) : null}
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
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  flex: {
    flex: 1,
  },
});
