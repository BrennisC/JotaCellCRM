import { InputError } from "./validation";
import { strongPassword } from "./password";
import { DEFAULT_ROLE, isAdminRole, type AdminRole } from "./roles";

export type NewAdminInput = {
  name: string;
  email: string;
  password: string;
  role: AdminRole;
};

export type RoleUpdateInput = {
  id: string;
  role: AdminRole;
};

export function parseNewAdmin(data: unknown): NewAdminInput {
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new InputError("Solicitud inválida.");
  const input = data as Record<string, unknown>;
  const name = String(input.name ?? "").trim();
  if (name.length < 2 || name.length > 60)
    throw new InputError("Escribe un nombre de 2 a 60 caracteres.");
  const email = String(input.email ?? "")
    .trim()
    .toLowerCase();
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    throw new InputError("Escribe un correo electrónico válido.");
  if (!strongPassword(input.password))
    throw new InputError(
      "La contraseña debe tener 12 o más caracteres con mayúscula, minúscula, número y símbolo.",
    );
  const role =
    input.role === undefined || input.role === null || input.role === ""
      ? DEFAULT_ROLE
      : input.role;
  if (!isAdminRole(role))
    throw new InputError("Selecciona un rol válido: Administrador o Vendedor.");
  return { name, email, password: input.password, role };
}

export function parseRoleUpdate(data: unknown): RoleUpdateInput {
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new InputError("Solicitud inválida.");
  const input = data as Record<string, unknown>;
  const id = typeof input.id === "string" ? input.id.trim() : "";
  if (!id) throw new InputError("Usuario inválido.");
  if (!isAdminRole(input.role))
    throw new InputError("Selecciona un rol válido: Administrador o Vendedor.");
  return { id, role: input.role };
}
