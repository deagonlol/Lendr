import { createContext, useContext } from 'react';

/**
 * How much of the bottom of the screen the floating tab bar covers (web phone layout only; 0
 * everywhere else). Screens inside the tabs scroll under the bar, so their lists add this much
 * padding at the end to keep the last row reachable.
 */
export const TabBarSpaceContext = createContext(0);

/** Bottom padding for a scrolling list: `base`, plus the tab bar's space when it floats over it. */
export function useTabBarPadding(base: number) {
  const space = useContext(TabBarSpaceContext);
  return space > 0 ? { paddingBottom: base + space } : undefined;
}
