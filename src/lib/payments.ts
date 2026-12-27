/**
 * Online-payment adapter interface.
 *
 * Online payment is INTENTIONALLY NOT CONFIGURED: no provider credentials are
 * present in this deployment, and a successful payment is never simulated.
 * Checkout rejects `paymentMethod=online` until PAYMENT_PROVIDER=configured
 * AND a real adapter (CMI, Stripe, PayZone…) is implemented below.
 *
 * To go live:
 *  1. Implement createCheckoutSession/verifyWebhook with the provider SDK.
 *  2. Store references in payment_transactions (never card numbers).
 *  3. Set PAYMENT_PROVIDER=configured.
 */
export interface PaymentProviderAdapter {
  name: string;
  createCheckoutSession(input: { orderCode: string; amountCents: number; currency: "MAD"; successUrl: string; cancelUrl: string }): Promise<{ redirectUrl: string; reference: string }>;
  verifyWebhook(payload: unknown, signature: string): Promise<{ reference: string; status: "paid" | "failed" | "refunded" }>;
  refund(reference: string, amountCents: number): Promise<{ reference: string; status: string }>;
}

export function getConfiguredProvider(): PaymentProviderAdapter | null {
  if (process.env.PAYMENT_PROVIDER !== "configured") return null;
  // TODO(provider): return new ProviderAdapter(process.env.PAYMENT_SECRET_KEY)
  return null;
}
export const ONLINE_PAYMENT_CONFIGURED = () => getConfiguredProvider() !== null;

/**
 * Honest, displayable status for admin/checkout UIs. `configured` is only
 * true when a REAL adapter is implemented AND enabled — today no adapter
 * ships in this codebase, so online payment always stays unavailable and
 * COD is the only active method. Catch must not hold/transfer customer
 * funds without legal + provider approval (see docs/fulfilment-payments.md).
 */
export function paymentProviderStatus() {
  return {
    provider: "none" as const,
    adapterReady: getConfiguredProvider() !== null,
    envFlagSet: process.env.PAYMENT_PROVIDER === "configured",
    configured: ONLINE_PAYMENT_CONFIGURED(),
    mode: "cod_only" as const,
    note: "Paiement en ligne non activé : aucun prestataire réel configuré. COD uniquement — aucun encaissement simulé.",
  };
}
