"use client";
import { useState, type ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  FileText,
  Package,
  Search,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { money, dateKey } from "@/lib/format";
import { creditorLabel, FINANCING_OPTIONS } from "@/lib/financing";
import { paginate } from "@/lib/pagination";
import type { AdminData, Installment, Payment, Product, Sale } from "./types";
import { stateOf } from "./types";
import { PageTitle } from "./form-parts";
import { AdminPager } from "./admin-pager";
import { ExportButtons } from "./export-buttons";

type ReportKey = "sales" | "stock" | "popular" | "payments" | "installments";
type ReportTable = {
  headers: string[];
  rows: (string | number)[][];
};
type VariantEntry = {
  product: Product;
  variant: Product["variants"][number];
};
type PaymentEntry = { sale: Sale; payment: Payment };
type InstallmentEntry = { sale: Sale; item: Installment };

const PAGE_SIZE = 10;
const PAYMENT_KIND: Record<string, string> = {
  initial: "Inicial",
  cash: "Contado",
  installment: "Cuota",
};
const SALES_HEADERS = [
  "Fecha",
  "Código",
  "Marca",
  "Modelo",
  "Comprador",
  "IMEI",
  "Tipo",
  "Financiera",
  "Precio (S/)",
];
const STOCK_HEADERS = [
  "Marca",
  "Modelo",
  "Color",
  "RAM",
  "Almacenamiento",
  "Stock",
  "IMEI disponibles",
  "Precio (S/)",
];
const POPULAR_HEADERS = [
  "#",
  "Marca",
  "Modelo",
  "Vendidos",
  "Total vendido (S/)",
];
const PAYMENT_HEADERS = [
  "Fecha",
  "Venta",
  "Comprador",
  "IMEI",
  "Tipo",
  "Financiera",
  "Referencia",
  "Importe (S/)",
];
const INSTALLMENT_HEADERS = [
  "Venta",
  "Titular",
  "IMEI",
  "Financiera",
  "Cuota",
  "Vencimiento",
  "Estado",
  "Importe (S/)",
  "Pagado (S/)",
  "Saldo (S/)",
];

const reports: {
  key: ReportKey;
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    key: "sales",
    title: "Ventas diarias y mensuales",
    description: "Todas las operaciones con fecha y precio",
    icon: ShoppingBag,
  },
  {
    key: "stock",
    title: "Stock disponible",
    description: "Variantes y existencias actuales",
    icon: Package,
  },
  {
    key: "popular",
    title: "Equipos más vendidos",
    description: "Ranking por modelos registrados",
    icon: BarChart3,
  },
  {
    key: "payments",
    title: "Recaudación e historial",
    description: "Todos los cobros realizados",
    icon: Wallet,
  },
  {
    key: "installments",
    title: "Estado de cuenta y cuotas",
    description: "Deudas, vencimientos y saldos",
    icon: FileText,
  },
];
const reportMeta = (key: ReportKey) =>
  reports.find((report) => report.key === key)!;

const dateOf = (value: string | Date) => dateKey(new Date(value));
const inRange = (value: string | Date, from: string, to: string) => {
  const key = dateOf(value);
  return (!from || key >= from) && (!to || key <= to);
};
const searchable = (...parts: (string | null | undefined)[]) =>
  parts.filter(Boolean).join(" ").toLowerCase();

function salesTable(sales: Sale[]): ReportTable {
  return {
    headers: SALES_HEADERS,
    rows: sales.map((sale) => [
      dateOf(sale.soldAt),
      sale.code,
      sale.variant.product.brand,
      sale.variant.product.model,
      sale.buyerName,
      sale.imei || "—",
      sale.type === "cash" ? "Contado" : "Cuotas",
      sale.type === "installments" ? creditorLabel(sale.creditor) : "—",
      sale.priceCents / 100,
    ]),
  };
}

function variantsTable(entries: VariantEntry[]): ReportTable {
  return {
    headers: STOCK_HEADERS,
    rows: entries.map(({ product, variant }) => [
      product.brand,
      product.model,
      variant.color,
      variant.ram,
      variant.storage,
      variant.stock,
      variant.serials.filter((serial) => !serial.sold).length,
      (variant.salePriceCents ?? variant.priceCents) / 100,
    ]),
  };
}

function stockTable(products: Product[]): ReportTable {
  return variantsTable(
    products.flatMap((product) =>
      product.variants.map((variant) => ({ product, variant })),
    ),
  );
}

function popularTable(sales: Sale[]): ReportTable {
  const ranking = new Map<
    string,
    { brand: string; model: string; units: number; total: number }
  >();
  sales.forEach((sale) => {
    const brand = sale.variant.product.brand;
    const model = sale.variant.product.model;
    const key = `${brand}\u0000${model}`;
    const current = ranking.get(key) ?? { brand, model, units: 0, total: 0 };
    current.units += 1;
    current.total += sale.priceCents / 100;
    ranking.set(key, current);
  });
  const rows = [...ranking.values()]
    .sort((a, b) => b.units - a.units || b.total - a.total)
    .map((item, index) => [
      index + 1,
      item.brand,
      item.model,
      item.units,
      item.total,
    ]);
  return { headers: POPULAR_HEADERS, rows };
}

function paymentsTable(entries: PaymentEntry[]): ReportTable {
  return {
    headers: PAYMENT_HEADERS,
    rows: entries.map(({ sale, payment }) => [
      dateOf(payment.paidAt),
      sale.code,
      sale.buyerName,
      sale.imei || "—",
      PAYMENT_KIND[payment.kind] || payment.kind,
      sale.type === "installments" ? creditorLabel(sale.creditor) : "—",
      payment.reference || "—",
      payment.amountCents / 100,
    ]),
  };
}

function installmentsTable(entries: InstallmentEntry[]): ReportTable {
  return {
    headers: INSTALLMENT_HEADERS,
    rows: entries.map(({ sale, item }) => [
      sale.code,
      sale.buyerName,
      sale.imei || "—",
      creditorLabel(sale.creditor),
      item.number,
      dateOf(item.dueAt),
      stateOf(item),
      item.amountCents / 100,
      item.paidCents / 100,
      (item.amountCents - item.paidCents) / 100,
    ]),
  };
}

function allPayments(sales: Sale[]): PaymentEntry[] {
  return sales
    .flatMap((sale) => sale.payments.map((payment) => ({ sale, payment })))
    .sort(
      (a, b) =>
        new Date(b.payment.paidAt).getTime() -
        new Date(a.payment.paidAt).getTime(),
    );
}

function allInstallments(sales: Sale[]): InstallmentEntry[] {
  return sales
    .flatMap((sale) => sale.installments.map((item) => ({ sale, item })))
    .sort(
      (a, b) =>
        new Date(a.item.dueAt).getTime() - new Date(b.item.dueAt).getTime(),
    );
}

function reportTable(key: ReportKey, data: AdminData): ReportTable {
  if (key === "sales") return salesTable(data.sales);
  if (key === "stock") return stockTable(data.products);
  if (key === "popular") return popularTable(data.sales);
  if (key === "payments") return paymentsTable(allPayments(data.sales));
  return installmentsTable(allInstallments(data.sales));
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="admin-search">
      <Search size={18} />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}

function Filters({
  children,
  onClear,
}: {
  children: ReactNode;
  onClear: () => void;
}) {
  return (
    <div className="admin-filters report-filters">
      {children}
      <button type="button" className="admin-secondary" onClick={onClear}>
        Limpiar
      </button>
    </div>
  );
}

function DateRange({
  from,
  to,
  onFrom,
  onTo,
}: {
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
}) {
  return (
    <>
      <label>
        Desde
        <input
          type="date"
          value={from}
          onChange={(event) => onFrom(event.target.value)}
        />
      </label>
      <label>
        Hasta
        <input
          type="date"
          value={to}
          onChange={(event) => onTo(event.target.value)}
        />
      </label>
    </>
  );
}

function ReportTablePanel({
  title,
  subtitle,
  table,
  page,
  onPage,
  fileBase,
  emptyTitle,
  emptyText,
  filterBar,
}: {
  title: string;
  subtitle: string;
  table: ReportTable;
  page: number;
  onPage: (page: number) => void;
  fileBase: string;
  emptyTitle: string;
  emptyText: string;
  filterBar: ReactNode;
}) {
  const paged = paginate(table.rows, page, PAGE_SIZE);
  return (
    <>
      {filterBar}
      <div className="admin-panel table-panel">
        <div className="admin-panel-head">
          <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <ExportButtons
            fileBase={fileBase}
            title={title}
            headers={table.headers}
            rows={table.rows}
            disabled={!table.rows.length}
          />
        </div>
        {paged.items.length ? (
          <div className="report-table-wrap">
            <table className="report-table">
              <thead>
                <tr>
                  {table.headers.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paged.items.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="admin-empty">
            <FileText size={28} />
            <h3>{emptyTitle}</h3>
            <p>{emptyText}</p>
          </div>
        )}
        <AdminPager
          page={paged.page}
          pages={paged.pages}
          onChange={onPage}
          label={`Páginas de ${title}`}
        />
      </div>
    </>
  );
}

function SalesReportView({ data }: { data: AdminData }) {
  const [query, setQuery] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [type, setType] = useState(""),
    [page, setPage] = useState(1);
  const sales = data.sales.filter((sale) => {
    if (type && sale.type !== type) return false;
    if (!inRange(sale.soldAt, from, to)) return false;
    return searchable(
      sale.code,
      sale.buyerName,
      sale.buyerDocument,
      sale.variant.product.brand,
      sale.variant.product.model,
      sale.imei,
      sale.type === "installments" ? creditorLabel(sale.creditor) : "Contado",
    ).includes(query.trim().toLowerCase());
  });
  const total = sales.reduce((sum, sale) => sum + sale.priceCents, 0);
  return (
    <ReportTablePanel
      title="Ventas diarias y mensuales"
      subtitle={`${sales.length} operaciones · Total ${money(total)}`}
      table={salesTable(sales)}
      page={page}
      onPage={setPage}
      fileBase="ventas"
      emptyTitle="No hay ventas para estos filtros"
      emptyText="Ajusta el período, el tipo de venta o la búsqueda."
      filterBar={
        <Filters
          onClear={() => {
            setQuery("");
            setFrom("");
            setTo("");
            setType("");
            setPage(1);
          }}
        >
          <SearchBox
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(1);
            }}
            placeholder="Buscar código, comprador, IMEI o modelo..."
          />
          <label>
            Tipo
            <select
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="cash">Contado</option>
              <option value="installments">Cuotas</option>
            </select>
          </label>
          <DateRange
            from={from}
            to={to}
            onFrom={(value) => {
              setFrom(value);
              setPage(1);
            }}
            onTo={(value) => {
              setTo(value);
              setPage(1);
            }}
          />
        </Filters>
      }
    />
  );
}

function StockReportView({ data }: { data: AdminData }) {
  const [query, setQuery] = useState(""),
    [brand, setBrand] = useState(""),
    [availability, setAvailability] = useState(""),
    [page, setPage] = useState(1);
  const brands = [...new Set(data.products.map((item) => item.brand))].sort();
  const entries = data.products
    .flatMap((product) =>
      product.variants.map((variant) => ({ product, variant })),
    )
    .filter(({ product, variant }) => {
      if (brand && product.brand !== brand) return false;
      if (availability === "stock" && variant.stock <= 0) return false;
      if (availability === "empty" && variant.stock > 0) return false;
      return searchable(
        product.brand,
        product.model,
        variant.color,
        variant.ram,
        variant.storage,
        ...variant.serials.map((serial) => serial.imei),
      ).includes(query.trim().toLowerCase());
    });
  const units = entries.reduce((sum, entry) => sum + entry.variant.stock, 0);
  return (
    <ReportTablePanel
      title="Stock disponible"
      subtitle={`${entries.length} variantes · ${units} unidades disponibles`}
      table={variantsTable(entries)}
      page={page}
      onPage={setPage}
      fileBase="stock"
      emptyTitle="No hay variantes para estos filtros"
      emptyText="Prueba con otra marca, disponibilidad o búsqueda."
      filterBar={
        <Filters
          onClear={() => {
            setQuery("");
            setBrand("");
            setAvailability("");
            setPage(1);
          }}
        >
          <SearchBox
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(1);
            }}
            placeholder="Buscar modelo, color, capacidad o IMEI..."
          />
          <label>
            Marca
            <select
              value={brand}
              onChange={(event) => {
                setBrand(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas</option>
              {brands.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label>
            Existencias
            <select
              value={availability}
              onChange={(event) => {
                setAvailability(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas</option>
              <option value="stock">Con stock</option>
              <option value="empty">Agotadas</option>
            </select>
          </label>
        </Filters>
      }
    />
  );
}

function PopularReportView({ data }: { data: AdminData }) {
  const [query, setQuery] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [page, setPage] = useState(1);
  const sales = data.sales.filter((sale) => {
    if (!inRange(sale.soldAt, from, to)) return false;
    return searchable(
      sale.variant.product.brand,
      sale.variant.product.model,
    ).includes(query.trim().toLowerCase());
  });
  return (
    <ReportTablePanel
      title="Equipos más vendidos"
      subtitle={`${sales.length} equipos vendidos en el período`}
      table={popularTable(sales)}
      page={page}
      onPage={setPage}
      fileBase="mas-vendidos"
      emptyTitle="Todavía no hay ventas en este período"
      emptyText="Cambia las fechas o registra nuevas ventas."
      filterBar={
        <Filters
          onClear={() => {
            setQuery("");
            setFrom("");
            setTo("");
            setPage(1);
          }}
        >
          <SearchBox
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(1);
            }}
            placeholder="Buscar marca o modelo..."
          />
          <DateRange
            from={from}
            to={to}
            onFrom={(value) => {
              setFrom(value);
              setPage(1);
            }}
            onTo={(value) => {
              setTo(value);
              setPage(1);
            }}
          />
        </Filters>
      }
    />
  );
}

function PaymentsReportView({ data }: { data: AdminData }) {
  const [query, setQuery] = useState(""),
    [kind, setKind] = useState(""),
    [creditor, setCreditor] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [page, setPage] = useState(1);
  const entries = allPayments(data.sales).filter(({ sale, payment }) => {
    if (kind && payment.kind !== kind) return false;
    if (creditor && sale.creditor !== creditor) return false;
    if (!inRange(payment.paidAt, from, to)) return false;
    return searchable(
      sale.code,
      sale.buyerName,
      sale.buyerDocument,
      sale.imei,
      payment.reference,
      PAYMENT_KIND[payment.kind],
      sale.type === "installments" ? creditorLabel(sale.creditor) : "Contado",
    ).includes(query.trim().toLowerCase());
  });
  const total = entries.reduce(
    (sum, entry) => sum + entry.payment.amountCents,
    0,
  );
  return (
    <ReportTablePanel
      title="Recaudación e historial"
      subtitle={`${entries.length} cobros · Total ${money(total)}`}
      table={paymentsTable(entries)}
      page={page}
      onPage={setPage}
      fileBase="cobros"
      emptyTitle="No hay cobros para estos filtros"
      emptyText="Ajusta el tipo de cobro, la financiera o el período."
      filterBar={
        <Filters
          onClear={() => {
            setQuery("");
            setKind("");
            setCreditor("");
            setFrom("");
            setTo("");
            setPage(1);
          }}
        >
          <SearchBox
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(1);
            }}
            placeholder="Buscar venta, comprador, IMEI o referencia..."
          />
          <label>
            Tipo de cobro
            <select
              value={kind}
              onChange={(event) => {
                setKind(event.target.value);
                setPage(1);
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
              value={creditor}
              onChange={(event) => {
                setCreditor(event.target.value);
                setPage(1);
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
          <DateRange
            from={from}
            to={to}
            onFrom={(value) => {
              setFrom(value);
              setPage(1);
            }}
            onTo={(value) => {
              setTo(value);
              setPage(1);
            }}
          />
        </Filters>
      }
    />
  );
}

function InstallmentsReportView({ data }: { data: AdminData }) {
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [creditor, setCreditor] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [page, setPage] = useState(1);
  const entries = allInstallments(data.sales).filter(({ sale, item }) => {
    if (status && stateOf(item) !== status) return false;
    if (creditor && sale.creditor !== creditor) return false;
    if (!inRange(item.dueAt, from, to)) return false;
    return searchable(
      sale.code,
      sale.buyerName,
      sale.buyerDocument,
      sale.imei,
      sale.variant.product.brand,
      sale.variant.product.model,
      creditorLabel(sale.creditor),
    ).includes(query.trim().toLowerCase());
  });
  const pending = entries.reduce(
    (sum, entry) => sum + entry.item.amountCents - entry.item.paidCents,
    0,
  );
  return (
    <ReportTablePanel
      title="Estado de cuenta y cuotas"
      subtitle={`${entries.length} cuotas · Saldo pendiente ${money(pending)}`}
      table={installmentsTable(entries)}
      page={page}
      onPage={setPage}
      fileBase="cuotas"
      emptyTitle="No hay cuotas para estos filtros"
      emptyText="Ajusta el estado, la financiera o el vencimiento."
      filterBar={
        <Filters
          onClear={() => {
            setQuery("");
            setStatus("");
            setCreditor("");
            setFrom("");
            setTo("");
            setPage(1);
          }}
        >
          <SearchBox
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(1);
            }}
            placeholder="Buscar venta, titular, IMEI o modelo..."
          />
          <label>
            Estado
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option>Pendiente</option>
              <option>Parcial</option>
              <option>Pagada</option>
              <option>Vencida</option>
            </select>
          </label>
          <label>
            Financiera
            <select
              value={creditor}
              onChange={(event) => {
                setCreditor(event.target.value);
                setPage(1);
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
          <DateRange
            from={from}
            to={to}
            onFrom={(value) => {
              setFrom(value);
              setPage(1);
            }}
            onTo={(value) => {
              setTo(value);
              setPage(1);
            }}
          />
        </Filters>
      }
    />
  );
}

export function ReportsSection({ data }: { data: AdminData }) {
  const [view, setView] = useState<ReportKey | null>(null);
  if (view) {
    const meta = reportMeta(view);
    return (
      <>
        <PageTitle
          tag="REPORTE EN PANTALLA"
          title={meta.title}
          description={meta.description}
          action={
            <button
              type="button"
              className="admin-secondary"
              onClick={() => setView(null)}
            >
              <ArrowLeft size={17} /> Volver a reportes
            </button>
          }
        />
        {view === "sales" && <SalesReportView data={data} />}
        {view === "stock" && <StockReportView data={data} />}
        {view === "popular" && <PopularReportView data={data} />}
        {view === "payments" && <PaymentsReportView data={data} />}
        {view === "installments" && <InstallmentsReportView data={data} />}
      </>
    );
  }
  const payments = data.sales.flatMap((s) => s.payments),
    month = new Date().toISOString().slice(0, 7),
    due = data.sales.reduce(
      (n, s) =>
        n +
        Math.max(
          0,
          s.priceCents - s.payments.reduce((a, p) => a + p.amountCents, 0),
        ),
      0,
    );
  return (
    <>
      <PageTitle
        tag="TUS NÚMEROS"
        title="Reportes"
        description="Haz clic en un reporte para ver la tabla y descargarla en Excel o PDF."
      />
      <div className="report-summary">
        <div>
          <span className="stat-icon sage">
            <Wallet size={20} />
          </span>
          <small>RECAUDACIÓN TOTAL</small>
          <strong>
            {money(payments.reduce((n, p) => n + p.amountCents, 0))}
          </strong>
        </div>
        <div>
          <span className="stat-icon blue">
            <ArrowDownLeft size={20} />
          </span>
          <small>INGRESOS DEL MES</small>
          <strong>
            {money(
              payments
                .filter((p) => p.paidAt.slice(0, 7) === month)
                .reduce((n, p) => n + p.amountCents, 0),
            )}
          </strong>
        </div>
        <div>
          <span className="stat-icon rose">
            <BarChart3 size={20} />
          </span>
          <small>POR COBRAR</small>
          <strong>{money(due)}</strong>
        </div>
      </div>
      <div className="admin-panel table-panel">
        <div className="admin-panel-head">
          <div>
            <h2>Ver y descargar información</h2>
            <p>
              Abre cada reporte para filtrar la tabla o descargarlo directamente
            </p>
          </div>
        </div>
        {reports.map(({ key, title, description, icon: Icon }) => {
          const table = reportTable(key, data);
          return (
            <div className="report-row" key={key}>
              <button
                type="button"
                className="report-open"
                onClick={() => setView(key)}
                aria-label={`Ver tabla de ${title}`}
              >
                <span className="stat-icon lavender">
                  <Icon size={21} />
                </span>
                <span className="admin-row-main">
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <span className="report-open-cta">
                  Ver tabla <ArrowRight size={15} />
                </span>
              </button>
              <ExportButtons
                fileBase={`reporte-${key}`}
                title={title}
                headers={table.headers}
                rows={table.rows}
                disabled={!table.rows.length}
              />
            </div>
          );
        })}
      </div>
    </>
  );
}
