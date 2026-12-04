import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** A 4-digit handoff code, big enough to read off the screen at a meetup. */
export function HandoffCode({ value }: { value: string | undefined }) {
  const theme = useTheme();
  return (
    <View style={[styles.code, { backgroundColor: theme.background, borderColor: theme.border }]}>
      <ThemedText style={styles.codeText} accessibilityLabel={`Code ${value?.split('').join(' ')}`}>
        {value ?? '----'}
      </ThemedText>
    </View>
  );
}

/** Where the other person types the code they were shown. */
export function HandoffCodeEntry({
  value,
  onChange,
  onSubmit,
  label,
}: {
  value: string;
  onChange: (code: string) => void;
  onSubmit: () => void;
  label: string;
}) {
  return (
    <>
      <TextField
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 4))}
        placeholder="4-digit code"
        keyboardType="number-pad"
        maxLength={4}
        style={styles.codeInput}
        accessibilityLabel="Handoff code"
      />
      <Button title={label} disabled={value.length !== 4} onPress={onSubmit} />
    </>
  );
}

const styles = StyleSheet.create({
  code: {
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.two,
  },
  codeText: {
    fontFamily: Fonts.heading,
    fontSize: 40,
    lineHeight: 52,
    letterSpacing: 8,
  },
  codeInput: {
    fontSize: 24,
    letterSpacing: 6,
    textAlign: 'center',
  },
});
