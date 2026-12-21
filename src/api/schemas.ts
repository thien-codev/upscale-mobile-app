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

export const walletSchema = z.object({}).passthrough();
export type Wallet = z.infer<typeof walletSchema>;

export const estimateSchema = z.object({}).passthrough();
export type CreditEstimate = z.infer<typeof estimateSchema>;

export const transactionsSchema = z.union([z.array(z.object({}).passthrough()), z.object({}).passthrough()]);
export type CreditTransactions = z.infer<typeof transactionsSchema>;
