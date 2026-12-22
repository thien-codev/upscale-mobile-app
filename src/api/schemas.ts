import {z} from 'zod';

// The OpenAPI spec leaves these responses untyped (`{}`). Shapes below are
// validated at runtime and kept deliberately loose until the backend documents
// them (tracked in the "Backend dependencies" issue).

export const supportedScalesSchema = z.object({
  supported_scales: z.array(z.number().int()),
  options: z
    .array(z.object({scale: z.number().int(), label: z.string(), resolution: z.string()}).passthrough())
    .default([]),
});
export type SupportedScales = z.infer<typeof supportedScalesSchema>;

export const walletSchema = z
  .object({subscription_credits: z.number(), purchased_credits: z.number(), total_credits: z.number()})
  .passthrough();
export type Wallet = z.infer<typeof walletSchema>;

export const estimateSchema = z
  .object({
    credits_required: z.number(),
    breakdown: z.array(z.object({item: z.string(), credits: z.unknown()}).passthrough()).default([]),
  })
  .passthrough();
export type CreditEstimate = z.infer<typeof estimateSchema>;

export const transactionItemSchema = z
  .object({
    id: z.string(),
    type: z.string(),
    amount: z.number(),
    description: z.string().nullish(),
    created_at: z.string(),
  })
  .passthrough();
export const transactionsSchema = z.object({
  items: z.array(transactionItemSchema),
  next_cursor: z.string().nullish(),
});
export type CreditTransactions = z.infer<typeof transactionsSchema>;

export const tokenSchema = z
  .object({
    access_token: z.string(),
    expires_in: z.number(),
    refresh_token: z.string().nullish(),
    refresh_expires_in: z.number().nullish(),
  })
  .passthrough();
export type TokenResponse = z.infer<typeof tokenSchema>;

export const checkoutSchema = z.object({checkout_url: z.string().url(), session_id: z.string()});
export type Checkout = z.infer<typeof checkoutSchema>;

export const plansSchema = z
  .object({
    credit_packs: z.array(z.object({id: z.string(), credits: z.number(), price: z.number()}).passthrough()),
    checkout_enabled: z.boolean(),
  })
  .passthrough();
export type Plans = z.infer<typeof plansSchema>;

/** Signed, short-lived (about 5 minutes) URLs; no auth header needed. Range is supported. */
export const linksSchema = z
  .object({
    download_url: z.string().url(),
    thumbnail_url: z.string().url().nullish(),
    preview_url: z.string().url().nullish(),
  })
  .passthrough();
export type JobLinks = z.infer<typeof linksSchema>;
