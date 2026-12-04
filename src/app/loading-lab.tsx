import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { LoadingScreen } from '@/components/loading-screen';
import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';

import HomeScreen from './(tabs)/index';

/**
 * Temporary: watch the loading screen for as long as you like, over the real home screen. It runs
 * until you tap Finish (the fade into the app), and Replay starts it over. Remove before merging.
 */
export default function LoadingLab() {
  const [run, setRun] = useState(0);
  const [done, setDone] = useState(false);
  const [hidden, setHidden] = useState(false);

  function replay() {
    setDone(false);
    setHidden(false);
    setRun((count) => count + 1);
  }

  return (
    <View style={styles.container}>
      <HomeScreen />
      {hidden ? null : <LoadingScreen key={run} done={done} onHidden={() => setHidden(true)} />}
      <SafeAreaView edges={['bottom']} style={styles.controls}>
        <View style={styles.panel}>
          <ThemedText type="smallBold">Loading screen</ThemedText>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button title="Finish" onPress={() => setDone(true)} disabled={done} />
            </View>
            <View style={styles.flex}>
              <Button title="Replay" variant="secondary" onPress={replay} />
            </View>
          </View>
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
  buttons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
