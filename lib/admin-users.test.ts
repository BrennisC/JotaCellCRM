import { expect, test } from "bun:test";
import { InputError } from "./validation";
import { parseNewAdmin, parseRoleUpdate } from "./admin-users";

const valid = {
  name: "  Ana López  ",
  email: "  Ana@Ejemplo.com ",
  password: "ClaveSegura#2026",
};

test("normalizes a valid new seller and defaults to least privilege", () => {
  expect(parseNewAdmin(valid)).toEqual({
    name: "Ana López",
    email: "ana@ejemplo.com",
    password: "ClaveSegura#2026",
    role: "SELLER",
  });
});

test("accepts an explicit admin role", () => {
  expect(parseNewAdmin({ ...valid, role: "ADMIN" })).toMatchObject({
    email: "ana@ejemplo.com",
    role: "ADMIN",
  });
});

test("rejects incomplete, weak or unknown-role new admins", () => {
  expect(() => parseNewAdmin(null)).toThrow(InputError);
  expect(() => parseNewAdmin({ ...valid, name: "A" })).toThrow(InputError);
  expect(() => parseNewAdmin({ ...valid, email: "sin-correo" })).toThrow(
    InputError,
  );
  expect(() => parseNewAdmin({ ...valid, password: "corta" })).toThrow(
    InputError,
  );
  expect(() =>
    parseNewAdmin({ ...valid, password: "sinSimbolosNiNumeros" }),
  ).toThrow(InputError);
  expect(() => parseNewAdmin({ ...valid, role: "OWNER" })).toThrow(InputError);
});

test("validates role updates", () => {
  expect(parseRoleUpdate({ id: " admin_1 ", role: "SELLER" })).toEqual({
    id: "admin_1",
    role: "SELLER",
  });
  expect(() => parseRoleUpdate({ id: "", role: "SELLER" })).toThrow(InputError);
  expect(() => parseRoleUpdate({ id: "admin_1", role: "OWNER" })).toThrow(
    InputError,
  );
  expect(() => parseRoleUpdate(null)).toThrow(InputError);
});
