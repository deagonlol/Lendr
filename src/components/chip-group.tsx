import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ChipGroupProps<T extends string> = {
  options: readonly T[];
  value: T | null;
  onChange: (value: T | null) => void;
  /** Tapping the selected chip clears the selection. */
  allowDeselect?: boolean;
  /** Full-width lime/dark track, like the Orders Rented | Lent toggle. */
  variant?: 'chips' | 'segment';
  /** What each chip says, when it isn't the value itself (e.g. a date). */
  labelOf?: (option: T) => string;
};

/** Single-select row of chips. */
export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  allowDeselect = false,
  variant = 'chips',
  labelOf,
}: ChipGroupProps<T>) {
  const theme = useTheme();
  const segment = variant === 'segment';

  return (
    <View style={[styles.row, segment && [styles.segment, { backgroundColor: theme.backgroundElement }]]}>
      {options.map((option) => {
        const selected = option === value;
        return (
          <Chip
            key={option}
            label={labelOf ? labelOf(option) : option}
            selected={selected}
            fill={segment}
            onPress={() => onChange(selected && allowDeselect ? null : option)}
          />
        );
      })}
    </View>
  );
}

type MultiChipGroupProps<T extends string> = {
  options: readonly T[];
  values: T[];
  onChange: (values: T[]) => void;
};

/** Multi-select row of chips. Tapping a chip toggles it. */
export function MultiChipGroup<T extends string>({ options, values, onChange }: MultiChipGroupProps<T>) {
  return (
    <View style={styles.row}>
      {options.map((option) => {
        const selected = values.includes(option);
        return (
          <Chip
            key={option}
            label={option}
            selected={selected}
            accessibilityRole="checkbox"
            onPress={() =>
              onChange(selected ? values.filter((value) => value !== option) : [...values, option])
            }
          />
        );
      })}
    </View>
  );
}

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityRole?: 'radio' | 'checkbox' | 'button';
  disabled?: boolean;
  /** Stretch inside a segmented track. */
  fill?: boolean;
};

export function Chip({
  label,
  selected,
  onPress,
  accessibilityRole = 'radio',
  disabled = false,
  fill = false,
}: ChipProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityState={
        accessibilityRole === 'checkbox' ? { checked: selected, disabled } : { selected, disabled }
      }
      style={[
        styles.chip,
        fill && styles.segmentChip,
        { borderColor: theme.border },
        fill && { borderWidth: 0 },
        selected && { backgroundColor: theme.accent, borderColor: theme.accent },
        disabled && styles.disabled,
      ]}>
      <ThemedText
        type="smallBold"
        style={[styles.label, { color: selected ? theme.onAccent : theme.text }]}
        // A long chip ("PCL (Perry-Castañeda Library)") wraps instead of pushing the page wider than
        // the screen at large text sizes; a segment gets two lines before it cuts off.
        numberOfLines={fill ? 2 : undefined}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  segment: {
    flexWrap: 'nowrap',
    borderRadius: 999,
    padding: Spacing.one,
    gap: Spacing.one,
  },
  disabled: {
    opacity: 0.35,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    maxWidth: '100%',
  },
  label: {
    textAlign: 'center',
  },
  segmentChip: {
    flex: 1,
    paddingHorizontal: Spacing.two,
    justifyContent: 'center',
    paddingVertical: Spacing.two + Spacing.half,
  },
});
