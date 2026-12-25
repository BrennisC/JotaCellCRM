export const ADMIN_ROLES = ["ADMIN", "SELLER"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const DEFAULT_ROLE: AdminRole = "SELLER";

export const ROLE_LABELS: Record<AdminRole, string> = {
  ADMIN: "Administrador",
  SELLER: "Vendedor",
};

export const ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  ADMIN:
    "Acceso completo: catálogo, inventario, ventas, reportes, configuración y usuarios.",
  SELLER: "Puede registrar ventas, cobrar cuotas y consultar el inventario.",
};

export type AdminPermission =
  | "dashboard:view"
  | "catalog:manage"
  | "inventory:view"
  | "sales:manage"
  | "reports:view"
  | "users:manage"
  | "settings:manage";

const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  ADMIN: [
    "dashboard:view",
    "catalog:manage",
    "inventory:view",
    "sales:manage",
    "reports:view",
    "users:manage",
    "settings:manage",
  ],
  SELLER: ["dashboard:view", "inventory:view", "sales:manage"],
};

export const isAdminRole = (value: unknown): value is AdminRole =>
  value === "ADMIN" || value === "SELLER";

export const can = (
  role: AdminRole | string | null | undefined,
  permission: AdminPermission,
) => isAdminRole(role) && ROLE_PERMISSIONS[role].includes(permission);
