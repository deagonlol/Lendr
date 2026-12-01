import { useCallback, useEffect, useState } from 'react';

import { getMyPaymentAccount, PAYMENTS_ENABLED, type PaymentAccount } from '@/lib/data/payments';

const NONE: PaymentAccount = { cardBrand: null, cardLast4: null, payoutsReady: false };

function load() {
  return getMyPaymentAccount().catch(() => NONE);
}

/** The signed-in person's saved card and payout status. `null` while loading. */
export function usePaymentAccount() {
  const [account, setAccount] = useState<PaymentAccount | null>(null);

  useEffect(() => {
    if (!PAYMENTS_ENABLED) return;
    let active = true;
    load().then((loaded) => {
      if (active) setAccount(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(() => {
    load().then(setAccount);
  }, []);

  return { account, reload };
}
