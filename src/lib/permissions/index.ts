/**
 * RBAC definitions (single source of truth).
 * Implementation lives in src/lib/logic.ts for backwards compat with the
 * existing handlers; this module is the documented public surface.
 */
export { ADMIN_PERMISSIONS, ADMIN_ROLE_PERMS, hasPerm } from "@/lib/logic";
export type { AdminRole } from "@/lib/types";
