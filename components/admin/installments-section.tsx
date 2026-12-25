"use client";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  CreditCard,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { money, day, dateKey } from "@/lib/format";
import { creditorLabel, FINANCING_OPTIONS } from "@/lib/financing";
import type { AdminData, Sale } from "./types";
import { stateOf } from "./types";
import { Actions, Badge, Field, Modal, PageTitle } from "./form-parts";
import { SearchSelect } from "./search-select";
import { AdminPager } from "./admin-pager";
import { ExportButtons } from "./export-buttons";
import { paginate } from "@/lib/pagination";
type Submit = (
  path: string,
  body: Record<string, unknown>,
  method?: string,
) => Promise<unknown>;
const pendingOf = (sale: Sale) =>
  Math.max(
    0,
    sale.priceCents - sale.payments.reduce((n, p) => n + p.amountCents, 0),
  );
const kindLabel = (kind: string) =>
  kind === "initial" ? "Inicial" : kind === "cash" ? "Contado" : "Cuota";
const STATUS_OPTIONS = ["Pendiente", "Parcial", "Pagada", "Vencida"];
const STATE_PRIORITY: Record<string, number> = {
  Vencida: 4,
  Parcial: 3,
  Pendiente: 2,
  Pagada: 1,
};
const saleState = (sale: Sale) =>
  sale.installments.reduce(
    (worst, item) =>
      (STATE_PRIORITY[stateOf(item)] ?? 0) > (STATE_PRIORITY[worst] ?? 0)
        ? stateOf(item)
        : worst,
    "Pagada",
  );
const stateTone = (state: string) =>
  state === "Pagada"
    ? "green"
    : state === "Vencida"
      ? "red"
      : state === "Parcial"
        ? "blue"
        : "neutral";
const detailTableHeaders = [
  "Cuota",
  "Vencimiento",
  "Estado",
  "Importe (S/)",
  "Pagado (S/)",
  "Saldo (S/)",
];
const summaryTableHeaders = [
  "Venta",
  "Comprador",
  "Documento",
  "Teléfono",
  "Modelo",
  "IMEI",
  "Financiera",
  "Cuotas",
  "Pagadas",
  "Saldo (S/)",
  "Estado",
];
export function InstallmentsSection({
  data,
  submit,
}: {
  data: AdminData;
  submit: Submit;
}) {
  const [saleId, setSaleId] = useState(""),
    [kind, setKind] = useState("installment"),
    [modal, setModal] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [statusFilter, setStatusFilter] = useState(""),
    [creditorFilter, setCreditorFilter] = useState(""),
    [dueFrom, setDueFrom] = useState(""),
    [dueTo, setDueTo] = useState(""),
    [schedulePage, setSchedulePage] = useState(1),
    [paymentQuery, setPaymentQuery] = useState(""),
    [paymentKind, setPaymentKind] = useState(""),
    [paymentCreditor, setPaymentCreditor] = useState(""),
    [paymentPage, setPaymentPage] = useState(1),
    [removing, setRemoving] = useState(""),
    [openSaleId, setOpenSaleId] = useState<string | null>(null);
  const removeSale = async (sale: Sale) => {
    if (
      !window.confirm(
        `¿Eliminar la venta ${sale.code} de ${sale.buyerName}? Se borrarán sus cuotas y pagos, y se restaurará el stock y el IMEI si estaba registrado.`,
      )
    )
      return;
    setRemoving(`sale-${sale.id}`);
    try {
      await submit("sales", { id: sale.id }, "DELETE");
      setOpenSaleId((current) => (current === sale.id ? null : current));
    } catch {
    } finally {
      setRemoving("");
    }
  };
  const removePayment = async (sale: Sale, paymentId: string) => {
    if (
      !window.confirm(
        `¿Eliminar este cobro de la venta ${sale.code} (${sale.buyerName})? Se recalculará el saldo de la cuota.`,
      )
    )
      return;
    setRemoving(`payment-${paymentId}`);
    try {
      await submit("payments", { id: paymentId }, "DELETE");
    } catch {
    } finally {
      setRemoving("");
    }
  };
  const installmentSales = data.sales.filter(
    (s) => s.type === "installments" && s.status === "active",
  );
  const selected = installmentSales.find((s) => s.id === saleId);
  const saleItems = installmentSales.map((s) => ({
    id: s.id,
    label: `${s.code} · ${s.buyerName}`,
    meta: money(pendingOf(s)),
    keywords: [
      s.buyerDocument,
      s.buyerPhone,
      s.variant.product.brand,
      s.variant.product.model,
      s.imei ?? "",
      creditorLabel(s.creditor),
    ].join(" "),
  }));
  const initialPaid =
    selected?.payments
      .filter((p) => p.kind === "initial")
      .reduce((n, p) => n + p.amountCents, 0) || 0;
  const balance =
    kind === "initial"
      ? (selected?.downCents || 0) - initialPaid
      : selected?.installments.reduce(
          (n, i) => n + i.amountCents - i.paidCents,
          0,
        ) || 0;
  const openSale = openSaleId
    ? data.sales.find((s) => s.id === openSaleId)
    : undefined;
  const allInstallments = data.sales.flatMap((sale) =>
    sale.installments.map((item) => ({ sale, item })),
  );
  const saleBalance = (sale: Sale) =>
    sale.installments.reduce(
      (sum, item) => sum + item.amountCents - item.paidCents,
      0,
    );
  const filteredSales = data.sales
    .filter((sale) => {
      if (sale.type !== "installments") return false;
      if (creditorFilter && sale.creditor !== creditorFilter) return false;
      if (
        statusFilter &&
        !sale.installments.some((item) => stateOf(item) === statusFilter)
      )
        return false;
      if (dueFrom || dueTo) {
        const matchesDue = sale.installments.some((item) => {
          const due = dateKey(new Date(item.dueAt));
          return (!dueFrom || due >= dueFrom) && (!dueTo || due <= dueTo);
        });
        if (!matchesDue) return false;
      }
      return `${sale.code} ${sale.buyerName} ${sale.buyerDocument} ${
        sale.buyerPhone
      } ${sale.variant.product.brand} ${sale.variant.product.model} ${
        sale.imei ?? ""
      } ${creditorLabel(sale.creditor)}`
        .toLowerCase()
        .includes(query.trim().toLowerCase());
    })
    .sort(
      (a, b) => new Date(b.soldAt).getTime() - new Date(a.soldAt).getTime(),
    );
  const salesRows = paginate(filteredSales, schedulePage, 7);
  const filteredSalesBalance = filteredSales.reduce(
    (sum, sale) => sum + saleBalance(sale),
    0,
  );
  const summaryTableRows = filteredSales.map((sale) => {
    const items = sale.installments;
    const paidCount = items.filter((item) => stateOf(item) === "Pagada").length;
    return [
      sale.code,
      sale.buyerName,
      sale.buyerDocument,
      sale.buyerPhone || "—",
      `${sale.variant.product.brand} ${sale.variant.product.model}`,
      sale.imei || "—",
      creditorLabel(sale.creditor),
      items.length,
      paidCount,
      pendingOf(sale) / 100,
      saleState(sale),
    ];
  });
  const allPayments = data.sales
    .flatMap((sale) => sale.payments.map((payment) => ({ sale, payment })))
    .sort(
      (a, b) =>
        new Date(b.payment.paidAt).getTime() -
        new Date(a.payment.paidAt).getTime(),
    );
  const filteredPayments = allPayments.filter(({ sale, payment }) => {
    if (paymentKind && payment.kind !== paymentKind) return false;
    if (paymentCreditor && sale.creditor !== paymentCreditor) return false;
    return `${sale.code} ${sale.buyerName} ${sale.imei ?? ""} ${
      payment.reference
    } ${creditorLabel(sale.creditor)}`
      .toLowerCase()
      .includes(paymentQuery.trim().toLowerCase());
  });
  const paymentRows = paginate(filteredPayments, paymentPage, 7);
  const paymentsTotal = filteredPayments.reduce(
    (sum, { payment }) => sum + payment.amountCents,
    0,
  );
  const paymentTableHeaders = [
    "Fecha",
    "Venta",
    "Comprador",
    "IMEI",
    "Financiera",
    "Tipo",
    "Referencia",
    "Importe (S/)",
  ];
  const paymentTableRows = filteredPayments.map(({ sale, payment }) => [
    dateKey(new Date(payment.paidAt)),
    sale.code,
    sale.buyerName,
    sale.imei || "—",
    sale.type === "installments" ? creditorLabel(sale.creditor) : "—",
    kindLabel(payment.kind),
    payment.reference || "—",
    payment.amountCents / 100,
  ]);
  const openCuotas = openSale
    ? [...openSale.installments].sort((a, b) => a.number - b.number)
    : [];
  const openPayments = openSale
    ? [...openSale.payments].sort(
        (a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime(),
      )
    : [];
  const openPaid = openPayments.reduce(
    (sum, payment) => sum + payment.amountCents,
    0,
  );
  const openPaidCount = openCuotas.filter(
    (item) => stateOf(item) === "Pagada",
  ).length;
  const openCuotaRows = openCuotas.map((item) => [
    item.number,
    dateKey(new Date(item.dueAt)),
    stateOf(item),
    item.amountCents / 100,
    item.paidCents / 100,
    (item.amountCents - item.paidCents) / 100,
  ]);
  return (
    <>
      {openSale ? (
        <>
          <PageTitle
            tag="DETALLE DE CUOTAS"
            title={openSale.buyerName}
            description={`${openSale.code} · ${openSale.variant.product.brand} ${openSale.variant.product.model} · IMEI ${openSale.imei || "—"} · ${creditorLabel(openSale.creditor)}`}
            action={
              <div className="sale-detail-actions">
                <button
                  className="admin-secondary"
                  onClick={() => setOpenSaleId(null)}
                >
                  <ArrowLeft size={17} /> Volver a cuotas
                </button>
                <button
                  className="admin-primary"
                  onClick={() => {
                    setSaleId(openSale.id);
                    setKind("installment");
                    setModal(true);
                  }}
                >
                  <Plus size={18} /> Registrar pago
                </button>
              </div>
            }
          />
          <div className="sale-detail-cards">
            <div>
              <small>PRECIO FINAL</small>
              <strong>{money(openSale.priceCents)}</strong>
            </div>
            <div>
              <small>PAGADO</small>
              <strong>{money(openPaid)}</strong>
            </div>
            <div>
              <small>SALDO PENDIENTE</small>
              <strong>{money(pendingOf(openSale))}</strong>
            </div>
            <div>
              <small>CUOTAS PAGADAS</small>
              <strong>
                {openPaidCount} de {openCuotas.length}
              </strong>
            </div>
          </div>
          <div className="admin-panel table-panel">
            <div className="admin-panel-head">
              <div>
                <h2>Cuotas de esta venta</h2>
                <p>
                  {openCuotas.length} cuotas · Saldo{" "}
                  {money(saleBalance(openSale))}
                </p>
              </div>
              <div className="report-row-actions">
                <ExportButtons
                  fileBase={`cuotas-${openSale.code}`}
                  title={`Cuotas ${openSale.code} - ${openSale.buyerName}`}
                  headers={detailTableHeaders}
                  rows={openCuotaRows}
                  disabled={!openCuotas.length}
                />
                <button
                  type="button"
                  className="admin-secondary sale-delete-btn"
                  disabled={removing === `sale-${openSale.id}`}
                  onClick={() => void removeSale(openSale)}
                >
                  <Trash2 size={15} />{" "}
                  {removing === `sale-${openSale.id}`
                    ? "Eliminando..."
                    : "Eliminar venta"}
                </button>
              </div>
            </div>
            {openCuotas.length ? (
              <div className="report-table-wrap">
                <table className="report-table">
                  <thead>
                    <tr>
                      {detailTableHeaders.map((header) => (
                        <th key={header}>{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {openCuotas.map((item) => (
                      <tr key={item.id}>
                        <td>{String(item.number).padStart(2, "0")}</td>
                        <td>{day(item.dueAt)}</td>
                        <td>
                          <Badge tone={stateTone(stateOf(item))}>
                            {stateOf(item)}
                          </Badge>
                        </td>
                        <td>{money(item.amountCents)}</td>
                        <td>{money(item.paidCents)}</td>
                        <td>{money(item.amountCents - item.paidCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="admin-empty">
                <CreditCard size={28} />
                <h3>Esta venta no tiene cuotas</h3>
                <p>Registra un pago o revisa la configuración de la venta.</p>
              </div>
            )}
          </div>
          <div className="admin-panel table-panel payments-history">
            <div className="admin-panel-head">
              <div>
                <h2>Cobros de esta venta</h2>
                <p>
                  {openPayments.length} cobros · Total {money(openPaid)}
                </p>
              </div>
            </div>
            {openPayments.length ? (
              openPayments.map((payment) => (
                <div className="recent-row" key={payment.id}>
                  <span className="stat-icon sage">
                    <CreditCard size={17} />
                  </span>
                  <div>
                    <strong>{kindLabel(payment.kind)}</strong>
                    <small>
                      {day(payment.paidAt)}
                      {payment.reference ? ` · ${payment.reference}` : ""}
                    </small>
                  </div>
                  <strong>+ {money(payment.amountCents)}</strong>
                  <button
                    type="button"
                    className="payment-delete-btn"
                    title="Eliminar cobro"
                    aria-label={`Eliminar cobro de ${openSale.buyerName}`}
                    disabled={removing === `payment-${payment.id}`}
                    onClick={() => void removePayment(openSale, payment.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            ) : (
              <div className="admin-empty">
                <CreditCard size={28} />
                <h3>Sin cobros registrados</h3>
                <p>Los pagos de esta venta aparecerán aquí.</p>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <PageTitle
            tag="CONTROL FINANCIERO"
            title="Cuotas y pagos"
            description="Elige un comprador para ver el detalle de sus cuotas."
            action={
              <button
                className="admin-primary"
                disabled={!installmentSales.length}
                onClick={() => {
                  setSaleId(installmentSales[0]?.id || "");
                  setKind("installment");
                  setModal(true);
                }}
              >
                <Plus size={18} /> Registrar pago
              </button>
            }
          />
          <div className="installment-overview">
            <div>
              <span className="stat-icon sage">
                <CreditCard size={22} />
              </span>
              <small>PENDIENTES</small>
              <strong>
                {
                  allInstallments.filter(
                    ({ item }) => stateOf(item) === "Pendiente",
                  ).length
                }
              </strong>
            </div>
            <div>
              <span className="stat-icon rose">
                <Clock3 size={22} />
              </span>
              <small>VENCIDAS</small>
              <strong>
                {
                  allInstallments.filter(
                    ({ item }) => stateOf(item) === "Vencida",
                  ).length
                }
              </strong>
            </div>
            <div>
              <span className="stat-icon blue">
                <ShoppingBag size={22} />
              </span>
              <small>POR COBRAR</small>
              <strong>
                {money(
                  data.sales.reduce(
                    (sum, s) =>
                      sum +
                      Math.max(
                        0,
                        s.priceCents -
                          s.payments.reduce((n, p) => n + p.amountCents, 0),
                      ),
                    0,
                  ),
                )}
              </strong>
            </div>
          </div>
          <div className="admin-filters">
            <div className="admin-search">
              <Search size={18} />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSchedulePage(1);
                }}
                placeholder="Buscar comprador, venta, IMEI o celular..."
              />
            </div>
            <label>
              Estado
              <select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setSchedulePage(1);
                }}
              >
                <option value="">Todos los estados</option>
                {STATUS_OPTIONS.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>
            <label>
              Financiera
              <select
                value={creditorFilter}
                onChange={(event) => {
                  setCreditorFilter(event.target.value);
                  setSchedulePage(1);
                }}
              >
                <option value="">Todas</option>
                {FINANCING_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Vence desde
              <input
                type="date"
                value={dueFrom}
                onChange={(event) => {
                  setDueFrom(event.target.value);
                  setSchedulePage(1);
                }}
              />
            </label>
            <label>
              Vence hasta
              <input
                type="date"
                value={dueTo}
                onChange={(event) => {
                  setDueTo(event.target.value);
                  setSchedulePage(1);
                }}
              />
            </label>
            <button
              type="button"
              className="admin-secondary"
              onClick={() => {
                setQuery("");
                setStatusFilter("");
                setCreditorFilter("");
                setDueFrom("");
                setDueTo("");
                setSchedulePage(1);
              }}
            >
              Limpiar
            </button>
          </div>
          <div className="admin-panel table-panel">
            <div className="admin-panel-head">
              <div>
                <h2>Cuotas por comprador</h2>
                <p>
                  {filteredSales.length} compradores · Saldo{" "}
                  {money(filteredSalesBalance)}
                </p>
              </div>
              <ExportButtons
                fileBase="cuotas-por-comprador"
                title="Cuotas por comprador"
                headers={summaryTableHeaders}
                rows={summaryTableRows}
                disabled={!filteredSales.length}
              />
            </div>
            {salesRows.items.length ? (
              salesRows.items.map((sale) => {
                const items = sale.installments;
                const paidCount = items.filter(
                  (item) => stateOf(item) === "Pagada",
                ).length;
                const nextDue = items
                  .filter((item) => item.paidCents < item.amountCents)
                  .sort(
                    (a, b) =>
                      new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime(),
                  )[0];
                return (
                  <button
                    type="button"
                    className="sale-row"
                    key={sale.id}
                    onClick={() => setOpenSaleId(sale.id)}
                    aria-label={`Ver cuotas de ${sale.buyerName}`}
                  >
                    <span className="stat-icon lavender">
                      <ShoppingBag size={20} />
                    </span>
                    <div className="admin-row-main">
                      <strong>{sale.buyerName}</strong>
                      <small>
                        {sale.code} · {sale.variant.product.brand}{" "}
                        {sale.variant.product.model} · IMEI {sale.imei || "—"}
                      </small>
                      <small>
                        {creditorLabel(sale.creditor)} · {paidCount}/
                        {items.length} cuotas pagadas
                        {nextDue ? ` · Vence ${day(nextDue.dueAt)}` : ""}
                      </small>
                    </div>
                    <strong>{money(pendingOf(sale))}</strong>
                    <Badge tone={stateTone(saleState(sale))}>
                      {saleState(sale)}
                    </Badge>
                    <ArrowRight size={18} />
                  </button>
                );
              })
            ) : (
              <div className="admin-empty">
                <CreditCard size={28} />
                <h3>No hay compradores con cuotas</h3>
                <p>
                  Las ventas a plazos aparecerán aquí como una sola fila por
                  comprador. Ajusta los filtros o registra una venta en cuotas.
                </p>
              </div>
            )}
            <AdminPager
              page={salesRows.page}
              pages={salesRows.pages}
              onChange={setSchedulePage}
              label="Páginas de cuotas por comprador"
            />
          </div>
          <div className="admin-filters payments-filters">
            <div className="admin-search">
              <Search size={18} />
              <input
                value={paymentQuery}
                onChange={(event) => {
                  setPaymentQuery(event.target.value);
                  setPaymentPage(1);
                }}
                placeholder="Buscar cobro, venta, titular o IMEI..."
              />
            </div>
            <label>
              Tipo
              <select
                value={paymentKind}
                onChange={(event) => {
                  setPaymentKind(event.target.value);
                  setPaymentPage(1);
                }}
              >
                <option value="">Todos</option>
                <option value="cash">Contado</option>
                <option value="initial">Inicial</option>
                <option value="installment">Cuota</option>
              </select>
            </label>
            <label>
              Financiera
              <select
                value={paymentCreditor}
                onChange={(event) => {
                  setPaymentCreditor(event.target.value);
                  setPaymentPage(1);
                }}
              >
                <option value="">Todas</option>
                {FINANCING_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="admin-secondary"
              onClick={() => {
                setPaymentQuery("");
                setPaymentKind("");
                setPaymentCreditor("");
                setPaymentPage(1);
              }}
            >
              Limpiar
            </button>
          </div>
          <div className="admin-panel table-panel payments-history">
            <div className="admin-panel-head">
              <div>
                <h2>Historial de pagos</h2>
                <p>
                  {filteredPayments.length} cobros · Total{" "}
                  {money(paymentsTotal)}
                </p>
              </div>
              <ExportButtons
                fileBase="pagos"
                title="Historial de pagos"
                headers={paymentTableHeaders}
                rows={paymentTableRows}
                disabled={!filteredPayments.length}
              />
            </div>
            {paymentRows.items.length ? (
              paymentRows.items.map(({ sale, payment }) => (
                <div className="recent-row" key={payment.id}>
                  <span className="stat-icon sage">
                    <CreditCard size={17} />
                  </span>
                  <div>
                    <strong>{sale.buyerName}</strong>
                    <small>
                      {sale.code} · {kindLabel(payment.kind)} ·{" "}
                      {day(payment.paidAt)}
                      {sale.imei ? ` · IMEI ${sale.imei}` : ""}
                      {sale.type === "installments"
                        ? ` · ${creditorLabel(sale.creditor)}`
                        : ""}
                    </small>
                  </div>
                  <strong>+ {money(payment.amountCents)}</strong>
                  <button
                    type="button"
                    className="payment-delete-btn"
                    title="Eliminar cobro"
                    aria-label={`Eliminar cobro de ${sale.buyerName}`}
                    disabled={removing === `payment-${payment.id}`}
                    onClick={() => void removePayment(sale, payment.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            ) : (
              <div className="admin-empty">
                <CreditCard size={28} />
                <h3>No hay cobros para mostrar</h3>
                <p>Ajustá los filtros o registrá un pago manual.</p>
              </div>
            )}
            <AdminPager
              page={paymentRows.page}
              pages={paymentRows.pages}
              onChange={setPaymentPage}
              label="Páginas del historial de pagos"
            />
          </div>
        </>
      )}
      {modal && (
        <Modal title="Registrar pago manual" onClose={() => setModal(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await submit("payments", {
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                  saleId,
                  kind,
                  key: crypto.randomUUID(),
                });
                setPaymentPage(1);
                setModal(false);
              } catch (ex) {
                setError((ex as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="admin-form-grid">
              <Field label="Venta">
                <SearchSelect
                  options={saleItems}
                  value={saleId}
                  onChange={setSaleId}
                  placeholder="Buscar código o comprador..."
                  empty="No hay ventas a cuotas activas."
                />
              </Field>
              <Field label="Tipo">
                <select value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="installment">Cuotas</option>
                  <option value="initial">Inicial</option>
                </select>
              </Field>
              <Field label="Importe">
                <input
                  name="amount"
                  type="number"
                  min="0.01"
                  max={balance / 100}
                  step="0.01"
                  required
                  key={saleId}
                />
              </Field>
              <Field label="Fecha de pago">
                <input
                  name="date"
                  type="date"
                  defaultValue={dateKey(new Date())}
                  required
                />
              </Field>
              <Field label="Referencia (opcional)">
                <input name="reference" placeholder="Recibo o comprobante" />
              </Field>
            </div>
            <p className="form-help">
              Saldo de {kind === "initial" ? "inicial" : "cuotas"}:{" "}
              <strong>{money(balance)}</strong>. Los abonos se aplican primero a
              las cuotas más antiguas, incluidos los adelantados.
            </p>
            {error && <p className="form-error">{error}</p>}
            <Actions
              busy={busy || !selected || !balance}
              cancel={() => setModal(false)}
              label="Registrar cobro"
            />
          </form>
        </Modal>
      )}
    </>
  );
}
