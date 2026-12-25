export type ExportFormat = "Excel" | "PDF";

export async function exportTable(
  fileBase: string,
  title: string,
  headers: string[],
  rows: (string | number)[][],
  format: ExportFormat,
) {
  const date = new Date().toISOString().slice(0, 10);
  const name = `jottacell-${fileBase}-${date}`;
  if (format === "Excel") {
    const xlsx = await import("xlsx");
    const book = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(
      book,
      xlsx.utils.aoa_to_sheet([headers, ...rows]),
      "Reporte",
    );
    xlsx.writeFile(book, `${name}.xlsx`);
    return;
  }
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "landscape" });
  pdf.setFontSize(15);
  pdf.text(`JOTTACELL - ${title} - ${date}`, 12, 17);
  autoTable(pdf, {
    startY: 23,
    head: [headers],
    body: rows.map((row) => row.map((value) => String(value ?? ""))),
    styles: { fontSize: 8, cellPadding: 2, overflow: "linebreak" },
    headStyles: { fillColor: [23, 35, 61] },
    margin: 12,
  });
  pdf.save(`${name}.pdf`);
}
