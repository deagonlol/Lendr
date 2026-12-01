import { useCallback, useEffect, useState } from 'react';

import { getMyPaymentAccount, PAYMENTS_ENABLED, refreshPayoutStatus, type PaymentAccount } from '@/lib/data/payments';

const NONE: PaymentAccount = { cardBrand: null, cardLast4: null, payoutsReady: false };

function load() {
  return getMyPaymentAccount().catch(() => NONE);
}

/**
 * The signed-in person's saved card and payout status. `null` while loading.
 * With `checkPayouts`, also asks Stripe whether payouts are ready yet: Stripe can finish
 * verifying someone a little after they close onboarding, so the saved status can lag.
 */
export function usePaymentAccount({ checkPayouts = false } = {}) {
  const [account, setAccount] = useState<PaymentAccount | null>(null);

  useEffect(() => {
    if (!PAYMENTS_ENABLED) return;
    let active = true;
    load().then(async (loaded) => {
      if (!active) return;
      setAccount(loaded);
      if (!checkPayouts || loaded.payoutsReady) return;
      // Also sends any payments that were waiting for this person to finish setting up.
      const status = await refreshPayoutStatus().catch(() => null);
      if (active && status?.ready) setAccount({ ...loaded, payoutsReady: true });
    });
    return () => {
      active = false;
    };
  }, [checkPayouts]);

  const reload = useCallback(() => {
    load().then(setAccount);
  }, []);

  return { account, reload };
}
