import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { guarded, InputError, integer, required } from "@/lib/api";
import { parseDate, schedule, toCents } from "@/lib/finance";
import { financingFor, isCreditor } from "@/lib/financing";
import { nextSaleCode } from "@/lib/sale-code";

export const runtime = "nodejs";
async function generateSaleCode(tx: Prisma.TransactionClient) {
  const rows = await tx.sale.findMany({ select: { code: true } });
  return nextSaleCode(rows.map((row) => row.code));
}
function input<T>(task: () => T): T {
  try {
    return task();
  } catch (error) {
    throw new InputError(
      error instanceof Error ? error.message : "Datos inválidos.",
    );
  }
}
export async function POST(request: NextRequest) {
  return guarded(
    request,
    async (adminId) => {
      const d = await request.json();
      const variantId = required(d.variantId, "Variante");
      const type = String(d.type);
      if (!["cash", "installments"].includes(type))
        throw new InputError("Tipo de venta inválido.");
      const soldAt = input(() => parseDate(d.date)),
        priceCents = input(() => toCents(d.price)),
        downCents = input(() => toCents(d.down ?? "0"));
      if (
        priceCents <= 0 ||
        downCents > priceCents ||
        (type === "cash" && downCents !== 0)
      )
        throw new InputError("Condiciones de venta inválidas.");
      let creditor: string | null = null,
        frequency = "monthly",
        installmentsNo = 0,
        plan: ReturnType<typeof schedule> = [];
      if (type === "installments") {
        if (!isCreditor(d.creditor))
          throw new InputError("Selecciona la financiera del crédito.");
        const option = financingFor(d.creditor)!;
        creditor = option.id;
        frequency = option.frequency;
        installmentsNo = integer(d.installmentsNo, "Cuotas");
        if (installmentsNo < 1)
          throw new InputError("La cantidad de cuotas debe ser mayor a cero.");
        plan = input(() =>
          schedule(soldAt, installmentsNo, frequency, priceCents - downCents),
        );
      }
      const imei = String(d.imei || "").trim();
      // Serializable transaction plus conditional stock decrement prevents overselling under concurrent requests.
      const sale = await prisma.$transaction(
        async (tx) => {
          const variant = await tx.variant.updateMany({
            where: { id: variantId, stock: { gt: 0 } },
            data: { stock: { decrement: 1 } },
          });
          if (variant.count !== 1)
            throw new InputError("No hay stock disponible para esta variante.");
          if (imei) {
            const serial = await tx.deviceSerial.updateMany({
              where: { variantId, imei, sold: false },
              data: { sold: true },
            });
            if (serial.count !== 1)
              throw new InputError("IMEI no registrado o ya vendido.");
          }
          const code = await generateSaleCode(tx);
          const created = await tx.sale.create({
            data: {
              code,
              soldAt,
              variantId,
              imei: imei || null,
              buyerName: required(d.buyerName, "Comprador"),
              buyerDocument: required(d.buyerDocument, "Documento"),
              buyerPhone: String(d.buyerPhone || ""),
              priceCents,
              downCents,
              type,
              creditor,
              frequency,
              installmentsNo,
              installments: { create: plan },
            },
          });
          if (type === "cash")
            await tx.payment.create({
              data: {
                saleId: created.id,
                amountCents: priceCents,
                kind: "cash",
                paidAt: soldAt,
                reference: "Venta al contado",
              },
            });
          await tx.auditLog.create({
            data: {
              adminId,
              action: "sale.created",
              entity: "sale",
              entityId: created.id,
              detail: {
                priceCents,
                type,
                creditor,
              } as Prisma.InputJsonValue,
            },
          });
          return created;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return NextResponse.json({ id: sale.id });
    },
    { permission: "sales:manage" },
  );
}

export async function PATCH(request: NextRequest) {
  return guarded(
    request,
    async (adminId) => {
      const d = await request.json();
      const id = required(d.id, "Venta");
      const sale = await prisma.sale.update({
        where: { id },
        data: {
          buyerName: required(d.buyerName, "Comprador"),
          buyerDocument: required(d.buyerDocument, "Documento"),
          buyerPhone: String(d.buyerPhone || ""),
        },
      });
      await prisma.auditLog.create({
        data: {
          adminId,
          action: "sale.updated",
          entity: "sale",
          entityId: sale.id,
        },
      });
      return NextResponse.json({ ok: true });
    },
    { permission: "sales:manage" },
  );
}

export async function DELETE(request: NextRequest) {
  return guarded(
    request,
    async (adminId) => {
      const d = await request.json();
      const id = required(d.id, "Venta");
      await prisma.$transaction(
        async (tx) => {
          const sale = await tx.sale.findUnique({
            where: { id },
            select: {
              id: true,
              code: true,
              variantId: true,
              imei: true,
              priceCents: true,
              type: true,
              creditor: true,
              buyerName: true,
            },
          });
          if (!sale) throw new InputError("Venta no encontrada.");
          await tx.variant.update({
            where: { id: sale.variantId },
            data: { stock: { increment: 1 } },
          });
          if (sale.imei)
            await tx.deviceSerial.updateMany({
              where: {
                variantId: sale.variantId,
                imei: sale.imei,
                sold: true,
              },
              data: { sold: false },
            });
          await tx.sale.delete({ where: { id: sale.id } });
          await tx.auditLog.create({
            data: {
              adminId,
              action: "sale.deleted",
              entity: "sale",
              entityId: sale.id,
              detail: {
                code: sale.code,
                buyerName: sale.buyerName,
                priceCents: sale.priceCents,
                type: sale.type,
                creditor: sale.creditor,
                imei: sale.imei,
              } as Prisma.InputJsonValue,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return NextResponse.json({ ok: true });
    },
    { permission: "sales:manage" },
  );
}
