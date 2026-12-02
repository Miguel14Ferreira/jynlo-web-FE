/** Stripe's standard price in Portugal (cards and MB WAY): 1.5% + 0.25 € per payment. */
export const STRIPE_FEE_PERCENT = 0.015;
export const STRIPE_FEE_FIXED = 0.25;

export interface StripeFeeExample { price: string; fee: string; net: string; ten: string; }

const euros = (value: number): string =>
  (Math.round(value * 100) / 100).toFixed(2).replace('.', ',') + ' €';

/** Example for the organiser: what Stripe keeps and what they receive, per player and for 10 players. */
export function stripeFeeExample(price: number | string | null | undefined): StripeFeeExample {
  const raw = Number(String(price ?? '').replace(',', '.'));
  const value = Number.isFinite(raw) && raw > 0 ? raw : 3;
  const fee = Math.round((value * STRIPE_FEE_PERCENT + STRIPE_FEE_FIXED) * 100) / 100;
  const net = Math.max(0, value - fee);
  return { price: euros(value), fee: euros(fee), net: euros(net), ten: euros(net * 10) };
}
