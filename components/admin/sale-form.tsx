"use client";
import { useState } from "react";
import { dateKey } from "@/lib/format";
import { FINANCING_OPTIONS } from "@/lib/financing";
import type { AdminData, Sale } from "./types";
import { Actions, Field, Modal } from "./form-parts";
import { VariantSearch } from "./variant-search";
export function SaleForm({
  data,
  editing,
  submit,
  onClose,
}: {
  data: AdminData;
  editing: Sale | null;
  submit: (
    path: string,
    body: Record<string, unknown>,
    method?: string,
  ) => Promise<unknown>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [variantId, setVariantId] = useState(""),
    [type, setType] = useState("cash"),
    [creditor, setCreditor] = useState("EFECTIBANK");
  const variants = data.products
    .flatMap((p) => p.variants.map((v) => ({ ...v, product: p })))
    .filter((v) => v.stock > 0);
  const current = variants.find((v) => v.id === variantId);
  const financing = FINANCING_OPTIONS.find((option) => option.id === creditor);
  return (
    <Modal
      title={editing ? "Editar comprador" : "Registrar nueva venta"}
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          if (!editing && (!variantId || !current)) {
            setError(
              variants.length
                ? "Selecciona el celular y su variante antes de continuar."
                : "No hay modelos con stock disponible para registrar una venta.",
            );
            return;
          }
          if (!editing && current && current.stock <= 0) {
            setError("No hay stock disponible para este modelo.");
            return;
          }
          setBusy(true);
          try {
            const values = Object.fromEntries(new FormData(e.currentTarget));
            await submit(
              "sales",
              editing
                ? { ...values, id: editing.id }
                : { ...values, variantId, type },
              editing ? "PATCH" : "POST",
            );
            onClose();
          } catch (ex) {
            setError((ex as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="admin-form-grid">
          {!editing && (
            <>
              <Field label="Fecha">
                <input
                  name="date"
                  type="date"
                  defaultValue={dateKey(new Date())}
                  required
                />
              </Field>
              <Field label="Celular y variante">
                <VariantSearch
                  options={variants}
                  value={variantId}
                  onChange={setVariantId}
                />
              </Field>
              <Field label="IMEI (opcional)">
                <select name="imei" defaultValue="" key={variantId}>
                  <option value="">Sin IMEI</option>
                  {current?.serials
                    .filter((s) => !s.sold)
                    .map((s) => (
                      <option key={s.id} value={s.imei}>
                        {s.imei}
                      </option>
                    ))}
                </select>
              </Field>
            </>
          )}
          <Field label="Comprador">
            <input
              name="buyerName"
              defaultValue={editing?.buyerName}
              required
            />
          </Field>
          <Field label="Documento">
            <input
              name="buyerDocument"
              defaultValue={editing?.buyerDocument}
              required
            />
          </Field>
          <Field label="Teléfono">
            <input
              name="buyerPhone"
              type="tel"
              defaultValue={editing?.buyerPhone}
            />
          </Field>
          {!editing && (
            <>
              <Field label="Precio final (S/)">
                <input
                  name="price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  defaultValue={
                    current
                      ? (current.salePriceCents ?? current.priceCents) / 100
                      : undefined
                  }
                  key={variantId}
                />
              </Field>
              <Field label="Tipo de venta">
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="cash">Contado</option>
                  <option value="installments">En cuotas</option>
                </select>
              </Field>
              {type === "installments" && (
                <>
                  <Field label="Inicial acordada">
                    <input
                      name="down"
                      type="number"
                      min="0"
                      step="0.01"
                      defaultValue="0"
                      required
                    />
                  </Field>
                  <Field label="Crédito / financiera">
                    <select
                      name="creditor"
                      value={creditor}
                      onChange={(e) => setCreditor(e.target.value)}
                    >
                      {FINANCING_OPTIONS.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label} · {option.frequencyLabel}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Número de cuotas">
                    <input
                      name="installmentsNo"
                      type="number"
                      min="1"
                      max="240"
                      defaultValue="12"
                      required
                    />
                  </Field>
                  <p className="form-help sale-financing-help">
                    {financing
                      ? `Cronograma ${financing.frequencyPlural} generado automáticamente según la financiera.`
                      : ""}
                  </p>
                </>
              )}
            </>
          )}
        </div>
        {!editing && (
          <p className="form-help">
            El código de operación se genera automáticamente (VEN-001,
            VEN-002...). En ventas al contado se registra el cobro completo. En
            cuotas se crea el cronograma; la inicial se registra como pago
            manual.
          </p>
        )}
        {editing && (
          <p className="form-help">
            El precio, el equipo y los cobros se conservan para proteger el
            historial de la operación.
          </p>
        )}
        {error && <p className="form-error">{error}</p>}
        <Actions
          busy={busy || (!editing && !variants.length)}
          cancel={onClose}
          label={editing ? "Actualizar datos" : "Registrar venta"}
        />
      </form>
    </Modal>
  );
}
