/** Payment adapters live in src/lib/payments.ts.
 *  Online payment stays unconfigured (and refused at checkout) until a real
 *  provider is implemented — a successful payment is never simulated. */
export { getConfiguredProvider, ONLINE_PAYMENT_CONFIGURED } from "@/lib/payments";
export type { PaymentProviderAdapter } from "@/lib/payments";
