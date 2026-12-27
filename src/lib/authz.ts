import { hasPerm } from "./logic";
import type { Merchant, Order, User } from "./types";

/**
 * Pure authorization helpers — the app-level mirror of the RLS policies in
 * supabase/migrations/0002_auth_rbac_policies.sql. Both layers enforce the
 * same rules (defence in depth): a merchant never accesses another merchant's
 * private data, a customer only their own account/orders, suspended accounts
 * are blocked everywhere.
 */
export function isActiveUser(user: User | null | undefined): boolean {
  return !!user && user.status === "active";
}

/** Private merchant data: the owning merchant (or staff) or an admin with merchants.review. */
export function canViewMerchantPrivate(user: User | null | undefined, merchant: Merchant | null | undefined): boolean {
  if (!isActiveUser(user) || !merchant) return false;
  if (user!.role === "merchant" && user!.merchantId === merchant.id) return true;
  return hasPerm(user, "merchants.review");
}

export function canManageMerchant(user: User | null | undefined, merchant: Merchant | null | undefined): boolean {
  if (!isActiveUser(user) || !merchant) return false;
  if (user!.role === "merchant" && user!.merchantId === merchant.id) return true;
  return hasPerm(user, "merchants.review");
}

/** An order is private to its customer, its merchant, or operations/finance admins. */
export function canViewOrder(user: User | null | undefined, order: Order | null | undefined): boolean {
  if (!isActiveUser(user) || !order) return false;
  if (order.customerUserId && order.customerUserId === user!.id) return true;
  if (user!.role === "merchant" && user!.merchantId === order.merchantId) return true;
  return hasPerm(user, "orders.manage") || hasPerm(user, "cod.reconcile");
}

/** Only the account owner or an accounts.manage admin may access an account record. */
export function canAccessAccount(user: User | null | undefined, targetUserId: string): boolean {
  if (!isActiveUser(user)) return false;
  if (user!.id === targetUserId) return true;
  return hasPerm(user, "accounts.manage");
}

/** Customers may cancel only their OWN order, and only before fulfilment starts. */
export function canCustomerCancelOrder(user: User | null | undefined, order: Order | null | undefined): boolean {
  if (!isActiveUser(user) || !order) return false;
  if (!order.customerUserId || order.customerUserId !== user!.id) return false;
  return ["placed", "confirmed"].includes(order.status);
}
