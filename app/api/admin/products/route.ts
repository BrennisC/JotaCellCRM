import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { guarded, InputError, required } from "@/lib/api";
import { parseDate } from "@/lib/finance";

import { validImageUrl } from "@/lib/r2";
import { variantValues } from "@/lib/variant-input";

export const runtime = "nodejs";
const allowedSpecs = [
  "Pantalla",
  "Dimensiones y peso",
  "Procesador",
  "Memoria",
  "Cámaras",
  "Batería",
  "Conectividad",
  "Sistema operativo",
  "Otras características",
];
function registrationDate(value: unknown) {
  if (value === undefined || value === null || value === "") return new Date();
  try {
    return parseDate(value);
  } catch {
    throw new InputError("Fecha de registro inválida.");
  }
}
export async function POST(request: NextRequest) {
  return guarded(
    request,
    async (adminId) => {
      const d = await request.json();
      const slug = required(d.slug, "Identificador").toLowerCase();
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
        throw new InputError(
          "El identificador debe contener letras minúsculas, números o guiones.",
        );
      if (
        !Array.isArray(d.images) ||
        d.images.some((x: unknown) => !validImageUrl(x))
      )
        throw new InputError("Imágenes inválidas.");
      const specs =
        d.specs && typeof d.specs === "object" && !Array.isArray(d.specs)
          ? d.specs
          : {};
      if (
        Object.keys(specs).some((k) => !allowedSpecs.includes(k)) ||
        Object.values(specs).some(
          (v) =>
            !v ||
            typeof v !== "object" ||
            Array.isArray(v) ||
            Object.values(v).some((x) => typeof x !== "string"),
        )
      )
        throw new InputError("Especificaciones inválidas.");
      const values = {
        slug,
        brand: required(d.brand, "Marca"),
        model: required(d.model, "Modelo"),
        description: String(d.description || ""),
        warranty: String(d.warranty || "12 meses"),
        featured: d.featured === true,
        published: d.published === true,
        images: d.images as Prisma.InputJsonValue,
        specs: specs as Prisma.InputJsonValue,
        fechaRegistro: registrationDate(d.fechaRegistro),
      };
      const quick =
        d.variant && typeof d.variant === "object" && !Array.isArray(d.variant)
          ? variantValues(d.variant as Record<string, unknown>)
          : null;
      const [product, newVariant] = await prisma.$transaction(async (tx) => {
        const saved = d.id
          ? await tx.product.update({
              where: { id: String(d.id) },
              data: values,
            })
          : await tx.product.create({ data: values });
        const hasVariants =
          (await tx.variant.count({ where: { productId: saved.id } })) > 0;
        const variant =
          quick && !hasVariants
            ? await tx.variant.create({
                data: { productId: saved.id, ...quick },
              })
            : null;
        return [saved, variant] as const;
      });
      const legacyIds = (d.images as string[])
        .filter((url) => url.startsWith("/api/images/"))
        .map((url) => url.split("/").pop()!);
      await prisma.$transaction([
        ...(legacyIds.length
          ? [
              prisma.productImage.updateMany({
                where: { id: { in: legacyIds }, productId: null },
                data: { productId: product.id },
              }),
            ]
          : []),
        prisma.auditLog.create({
          data: {
            adminId,
            action: d.id ? "product.updated" : "product.created",
            entity: "product",
            entityId: product.id,
          },
        }),
        ...(newVariant
          ? [
              prisma.auditLog.create({
                data: {
                  adminId,
                  action: "variant.created",
                  entity: "variant",
                  entityId: newVariant.id,
                  detail: { stock: newVariant.stock },
                },
              }),
            ]
          : []),
      ]);
      return NextResponse.json({ id: product.id });
    },
    { permission: "catalog:manage" },
  );
}

export async function PATCH(request: NextRequest) {
  return guarded(
    request,
    async (adminId) => {
      const d = await request.json();
      const productId = required(d.productId, "Producto");
      const values = variantValues(d);
      const variant = d.id
        ? await prisma.variant.update({
            where: { id: String(d.id), productId },
            data: values,
          })
        : await prisma.variant.create({ data: { productId, ...values } });
      await prisma.auditLog.create({
        data: {
          adminId,
          action: d.id ? "variant.updated" : "variant.created",
          entity: "variant",
          entityId: variant.id,
          detail: { stock: values.stock },
        },
      });
      return NextResponse.json({ id: variant.id });
    },
    { permission: "catalog:manage" },
  );
}

export async function DELETE(request: NextRequest) {
  return guarded(
    request,
    async (adminId) => {
      const { id } = await request.json();
      const product = await prisma.product.findUnique({
        where: { id: required(id, "Producto") },
        include: {
          variants: { select: { _count: { select: { sales: true } } } },
        },
      });
      if (!product) throw new InputError("Producto no encontrado.");
      const hasSales = product.variants.some((v) => v._count.sales > 0);
      if (hasSales) {
        await prisma.product.update({
          where: { id: product.id },
          data: { published: false, featured: false },
        });
      } else {
        await prisma.product.delete({ where: { id: product.id } });
      }
      await prisma.auditLog.create({
        data: {
          adminId,
          action: hasSales ? "product.archived" : "product.deleted",
          entity: "product",
          entityId: product.id,
        },
      });
      return NextResponse.json({ archived: hasSales });
    },
    { permission: "catalog:manage" },
  );
}
