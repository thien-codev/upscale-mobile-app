import {Linking} from 'react-native';
import {api} from '../src/api/instance';
import {startPurchase} from '../src/features/payments';

jest.mock('../src/api/instance', () => ({api: {checkoutCredits: jest.fn()}}));

test('stripe: creates a checkout session and opens its url', async () => {
  (api.checkoutCredits as jest.Mock).mockResolvedValue({checkout_url: 'https://pay.test/c', session_id: 's'});
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await startPurchase('credits_100');
  expect(api.checkoutCredits).toHaveBeenCalledWith('credits_100');
  expect(open).toHaveBeenCalledWith('https://pay.test/c');
});

test('iap is not implemented yet', async () => {
  await expect(startPurchase('credits_100', 'iap')).rejects.toThrow('not implemented');
});
