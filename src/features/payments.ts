import {Linking} from 'react-native';
import {api} from '@/api/instance';

/**
 * How credits are bought. Stripe Checkout (hosted page, same as web) for now; the store
 * rules for digital goods mean it must become `iap` before an App Store / Play release.
 * The backend already exposes POST /purchases/apple and /purchases/google for that switch.
 */
export type PaymentProvider = 'stripe' | 'iap';
export const PAYMENT_PROVIDER: PaymentProvider = 'stripe';

/** Starts a purchase for a credit pack; resolves once the payment page has been opened. */
export async function startPurchase(packId: string, provider: PaymentProvider = PAYMENT_PROVIDER): Promise<void> {
  if (provider === 'iap') {
    throw new Error('In-app purchase is not implemented yet');
  }
  const {checkout_url} = await api.checkoutCredits(packId);
  await Linking.openURL(checkout_url);
}
