import { expect, test } from "bun:test";
import { ADMIN_ROLES, can, isAdminRole, ROLE_LABELS } from "./roles";

test("recognizes only supported roles", () => {
  for (const role of ADMIN_ROLES) expect(isAdminRole(role)).toBe(true);
  expect(isAdminRole("OWNER")).toBe(false);
  expect(isAdminRole(null)).toBe(false);
  expect(isAdminRole("")).toBe(false);
});

test("seller can sell and view but cannot manage the business", () => {
  expect(can("SELLER", "dashboard:view")).toBe(true);
  expect(can("SELLER", "inventory:view")).toBe(true);
  expect(can("SELLER", "sales:manage")).toBe(true);
  expect(can("SELLER", "catalog:manage")).toBe(false);
  expect(can("SELLER", "reports:view")).toBe(false);
  expect(can("SELLER", "users:manage")).toBe(false);
  expect(can("SELLER", "settings:manage")).toBe(false);
});

test("admin keeps full access and unknown roles get nothing", () => {
  expect(can("ADMIN", "users:manage")).toBe(true);
  expect(can("ADMIN", "settings:manage")).toBe(true);
  expect(can("ADMIN", "catalog:manage")).toBe(true);
  expect(can("ADMIN", "reports:view")).toBe(true);
  expect(can("UNKNOWN", "dashboard:view")).toBe(false);
  expect(can(undefined, "dashboard:view")).toBe(false);
});

test("roles expose Spanish labels", () => {
  expect(ROLE_LABELS.ADMIN).toBe("Administrador");
  expect(ROLE_LABELS.SELLER).toBe("Vendedor");
});
