/**
 * Money handling for Catch.
 * Invariant: ALL amounts are integer cents of MAD (dirhams × 100).
 * Never use floats for money; convert at the edges only.
 */
export const CURRENCY = "MAD" as const;
export const CENTER = "Africa/Casablanca" as const;

/** "349,00 MAD" — full display. */
export const mad = (cents: number): string =>
  (cents / 100).toLocaleString("fr-MA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " MAD";

/** "349 DH" — compact marketplace display. */
export const madShort = (cents: number): string =>
  (cents / 100).toLocaleString("fr-MA", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " DH";

/** Parse a user-entered dirham amount ("199.50") into integer cents. */
export function dhToCents(value: string | number): number {
  const n = typeof value === "string" ? parseFloat(value.replace(",", ".")) : value;
  if (!Number.isFinite(n) || n < 0) throw new Error("Montant invalide");
  return Math.round(n * 100);
}

export function centsToDh(cents: number): number {
  return Math.round(cents) / 100;
}

/** Split a total by percentage with integer-cent rounding (commission, payouts). */
export function percentOf(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100);
}
