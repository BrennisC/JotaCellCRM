import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { guarded, InputError } from "@/lib/api";
import { parseNewAdmin, parseRoleUpdate } from "@/lib/admin-users";
import { adminAuthClient, adminAuthConfigured } from "@/lib/supabase-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  return guarded(
    request,
    async (adminId) => {
      if (!adminAuthConfigured())
        throw new InputError(
          "Para crear usuarios falta configurar SUPABASE_SERVICE_ROLE_KEY en el servidor.",
        );
      const data = parseNewAdmin(await request.json().catch(() => null));
      const existing = await prisma.admin.findUnique({
        where: { email: data.email },
      });
      if (existing)
        throw new InputError(
          "Ya existe un usuario con ese correo electrónico.",
        );
      const client = adminAuthClient();
      const { data: created, error } = await client.auth.admin.createUser({
        email: data.email,
        password: data.password,
        email_confirm: true,
        user_metadata: { name: data.name, role: data.role },
      });
      if (error || !created.user) {
        const code = error?.code ?? "";
        if (
          error?.status === 422 ||
          /email_exists|user_already_exists|duplicate/i.test(code)
        )
          throw new InputError(
            "Ya existe una cuenta de Auth con ese correo electrónico.",
          );
        console.error("Supabase user creation failed", error);
        throw new InputError("No se pudo crear el usuario en Supabase Auth.");
      }
      let saved;
      try {
        saved = await prisma.$transaction(async (tx) => {
          const admin = await tx.admin.create({
            data: {
              name: data.name,
              email: data.email,
              role: data.role,
              supabaseUserId: created.user.id,
            },
          });
          await tx.auditLog.create({
            data: {
              adminId,
              action: "admin.created",
              entity: "admin",
              entityId: admin.id,
              detail: {
                email: data.email,
                name: data.name,
                role: data.role,
              },
            },
          });
          return admin;
        });
      } catch (cause) {
        await client.auth.admin.deleteUser(created.user.id).catch(() => null);
        const code = (cause as { code?: string }).code;
        if (code === "P2002")
          throw new InputError(
            "Ya existe un usuario con ese correo electrónico.",
          );
        throw cause;
      }
      return NextResponse.json({ ok: true, id: saved.id });
    },
    { permission: "users:manage" },
  );
}

export async function PATCH(request: NextRequest) {
  return guarded(
    request,
    async (adminId) => {
      const data = parseRoleUpdate(await request.json().catch(() => null));
      if (data.id === adminId)
        throw new InputError("No puedes cambiar tu propio rol.");
      const target = await prisma.admin.findUnique({ where: { id: data.id } });
      if (!target) throw new InputError("El usuario ya no existe.");
      if (target.role === data.role) return NextResponse.json({ ok: true });
      await prisma.$transaction([
        prisma.admin.update({
          where: { id: target.id },
          data: { role: data.role },
        }),
        prisma.auditLog.create({
          data: {
            adminId,
            action: "admin.role_updated",
            entity: "admin",
            entityId: target.id,
            detail: {
              email: target.email,
              from: target.role,
              to: data.role,
            },
          },
        }),
      ]);
      return NextResponse.json({ ok: true });
    },
    { permission: "users:manage" },
  );
}

export async function DELETE(request: NextRequest) {
  return guarded(
    request,
    async (adminId) => {
      const body = await request.json().catch(() => null);
      const id =
        body && typeof body === "object" && typeof body.id === "string"
          ? body.id
          : "";
      if (!id) throw new InputError("Usuario inválido.");
      if (id === adminId)
        throw new InputError("No puedes eliminar tu propia cuenta.");
      if (!adminAuthConfigured())
        throw new InputError(
          "Para eliminar usuarios falta configurar SUPABASE_SERVICE_ROLE_KEY en el servidor.",
        );
      const target = await prisma.admin.findUnique({ where: { id } });
      if (!target) throw new InputError("El usuario ya no existe.");
      const activity = await prisma.auditLog.count({
        where: { adminId: target.id },
      });
      if (activity > 0)
        throw new InputError(
          "No se puede eliminar: el usuario tiene actividad registrada en el sistema.",
        );
      const client = adminAuthClient();
      const { error } = await client.auth.admin.deleteUser(
        target.supabaseUserId,
      );
      if (error && error.status !== 404 && error.code !== "user_not_found") {
        console.error("Supabase user deletion failed", error);
        throw new InputError(
          "No se pudo eliminar el usuario de Supabase Auth.",
        );
      }
      await prisma.$transaction(async (tx) => {
        await tx.admin.delete({ where: { id: target.id } });
        await tx.auditLog.create({
          data: {
            adminId,
            action: "admin.deleted",
            entity: "admin",
            entityId: target.id,
            detail: {
              email: target.email,
              name: target.name,
              role: target.role,
            },
          },
        });
      });
      return NextResponse.json({ ok: true });
    },
    { permission: "users:manage" },
  );
}
