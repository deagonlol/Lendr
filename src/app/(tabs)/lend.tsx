import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GuestGate } from '@/components/guest-gate';
import { ListingForm } from '@/components/listing-form';
import { RestrictionBanner } from '@/components/restriction-banner';
import { TabHeader } from '@/components/tab-header';
import { ThemedView } from '@/components/themed-view';
import { createListing } from '@/lib/data/listings';

/** The Lend tab: the new-listing form, with the tab bar still showing. Saved drafts open in /list. */
export default function LendScreen() {
  return (
    <GuestGate title="Lend" message="Log in to lend your clothes.">
      <LendForm />
    </GuestGate>
  );
}

function LendForm() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <TabHeader title="Lend" style={styles.header} />
        <ListingForm
          submitLabel="Post listing"
          resetOnSubmit
          banner={<RestrictionBanner />}
          onSubmit={async (values) => {
            const listing = await createListing(values);
            router.push(`/listing/${listing.id}`);
          }}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingBottom: 0,
  },
});
