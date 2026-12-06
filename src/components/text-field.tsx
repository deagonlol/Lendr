import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type TextFieldProps = TextInputProps & {
  label?: string;
  /** "search" is a dark pill; "contrast" is a light bar on dark screens (sign-in). */
  variant?: 'field' | 'search' | 'contrast';
  /** Marks a required field that's still empty, after someone tries to submit. */
  missing?: boolean;
};

export function TextField({
  label,
  style,
  multiline,
  variant = 'field',
  missing = false,
  onLayout,
  ...rest
}: TextFieldProps) {
  const theme = useTheme();
  const search = variant === 'search';
  const contrast = variant === 'contrast';

  const input = (
    <TextInput
      // Screen readers say the field's label (the text above it), or else its placeholder.
      accessibilityLabel={label ?? rest.placeholder}
      placeholderTextColor={contrast ? theme.background : theme.textSecondary}
      multiline={multiline}
      style={[
        styles.input,
        search && styles.search,
        {
          backgroundColor: contrast ? theme.text : theme.backgroundElement,
          color: contrast ? theme.background : theme.text,
          borderColor: missing ? theme.danger : theme.border,
        },
        multiline && styles.multiline,
        style,
      ]}
      {...rest}
    />
  );

  if (!label) return onLayout ? <View onLayout={onLayout}>{input}</View> : input;

  return (
    <View style={styles.field} onLayout={onLayout}>
      <ThemedText type="smallBold" themeColor={missing ? 'danger' : undefined}>
        {missing ? `${label} · needed` : label}
      </ThemedText>
      {input}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.two,
  },
  input: {
    borderWidth: 0,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
    fontFamily: Fonts.body,
    fontSize: 16,
  },
  search: {
    borderRadius: 999,
    paddingVertical: Spacing.two,
  },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
});
