import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdmin } from "@/lib/security";
import { can } from "@/lib/roles";
import { adminAuthConfigured } from "@/lib/supabase-auth";

export const runtime = "nodejs";
export async function GET() {
  try {
    const admin = await getAdmin();
    if (!admin)
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    const canManageUsers =
      can(admin.role, "users:manage") && adminAuthConfigured();
    const [products, sales, settings, admins] = await Promise.all([
      prisma.product.findMany({
        include: { variants: { include: { serials: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.sale.findMany({
        include: {
          variant: { include: { product: true } },
          installments: { orderBy: { number: "asc" } },
          payments: { orderBy: { paidAt: "desc" } },
        },
        orderBy: { soldAt: "desc" },
      }),
      can(admin.role, "settings:manage")
        ? prisma.storeSettings.findUnique({ where: { id: 1 } })
        : Promise.resolve(null),
      can(admin.role, "users:manage")
        ? prisma.admin.findMany({
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              createdAt: true,
            },
            orderBy: { createdAt: "asc" },
          })
        : Promise.resolve([]),
    ]);
    return NextResponse.json({
      products,
      sales,
      settings,
      admins,
      canManageUsers,
      admin: { name: admin.name, email: admin.email, role: admin.role },
    });
  } catch (e) {
    console.error("Admin data failed", e);
    return NextResponse.json(
      { error: "No se pudieron cargar los datos." },
      { status: 503 },
    );
  }
}
