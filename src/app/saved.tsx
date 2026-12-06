import { ListingGrid } from '@/components/listing-grid';
import { useSavedListingsKeepingUnsaved } from '@/hooks/use-saves';
import { useCurrentUser } from '@/hooks/use-session';

/**
 * Every piece you've saved, the "All saved" board in Closet. A piece you unsave here stays until you
 * leave, so you can tap the hanger again to keep it.
 */
export default function SavedScreen() {
  const user = useCurrentUser();
  const saved = useSavedListingsKeepingUnsaved(user.id);
  return <ListingGrid listings={saved} emptyText="Tap the hanger on any piece to save it here." />;
}
