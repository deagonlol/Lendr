import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { LOADING_STYLES, LoadingScreen, type LoadingStyle } from '@/components/loading-screen';
import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';

import HomeScreen from './(tabs)/index';

/** How long the fake load takes before the exit animation plays. */
const LOAD_MS = 1500;

/**
 * Temporary: compare loading screen animations over the real home screen. Pick a style and it
 * replays. Remove before merging the design PR.
 */
export default function LoadingLab() {
  const [variant, setVariant] = useState<LoadingStyle>('zoom');
  const [run, setRun] = useState(0);
  const [done, setDone] = useState(false);
  const [hidden, setHidden] = useState(false);

  // Each replay starts a new fake load; done flips after LOAD_MS.
  useEffect(() => {
    const timer = setTimeout(() => setDone(true), LOAD_MS);
    return () => clearTimeout(timer);
  }, [variant, run]);

  function replay(next: LoadingStyle = variant) {
    setDone(false);
    setHidden(false);
    setVariant(next);
    setRun((count) => count + 1);
  }

  return (
    <View style={styles.container}>
      <HomeScreen />
      {hidden ? null : (
        <LoadingScreen key={`${variant}-${run}`} variant={variant} done={done} onHidden={() => setHidden(true)} />
      )}
      <SafeAreaView edges={['bottom']} style={styles.controls}>
        <View style={styles.panel}>
          <ThemedText type="smallBold">Loading style</ThemedText>
          <ChipGroup options={LOADING_STYLES} value={variant} onChange={(next) => next && replay(next)} />
          <Button title="Replay" variant="secondary" onPress={() => replay()} />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  controls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 200,
  },
  panel: {
    margin: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
    borderRadius: 16,
    backgroundColor: Colors.backgroundCard,
    borderWidth: 1,
    borderColor: Colors.accent,
  },
});
