"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { exportTable, type ExportFormat } from "@/lib/export-client";

const FORMATS: ExportFormat[] = ["Excel", "PDF"];

export function ExportButtons({
  fileBase,
  title,
  headers,
  rows,
  disabled,
}: {
  fileBase: string;
  title: string;
  headers: string[];
  rows: (string | number)[][];
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState<ExportFormat | "">("");
  const run = async (format: ExportFormat) => {
    setBusy(format);
    try {
      await exportTable(fileBase, title, headers, rows, format);
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "No se pudo descargar.",
      );
    } finally {
      setBusy("");
    }
  };
  return (
    <div className="report-buttons">
      {FORMATS.map((format) => (
        <button
          key={format}
          type="button"
          className="admin-secondary small"
          disabled={disabled || Boolean(busy)}
          onClick={() => void run(format)}
        >
          <Download size={15} />
          {busy === format ? "Generando..." : format}
        </button>
      ))}
    </div>
  );
}
