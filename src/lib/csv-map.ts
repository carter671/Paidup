export type ImportEntity = "clients" | "invoices" | "payments" | "transactions";

export const ENTITY_FIELDS: Record<ImportEntity, { key: string; label: string; required: boolean }[]> = {
  clients: [
    { key: "name", label: "Name", required: true },
    { key: "email", label: "Email", required: true },
    { key: "phone", label: "Phone", required: false },
    { key: "contactName", label: "Contact name", required: false },
    { key: "address", label: "Address", required: false },
    { key: "paymentTermsDays", label: "Payment terms (days)", required: false },
  ],
  invoices: [
    { key: "number", label: "Invoice number", required: false },
    { key: "clientName", label: "Client name", required: true },
    { key: "clientEmail", label: "Client email", required: false },
    { key: "description", label: "Line description", required: true },
    { key: "quantity", label: "Quantity", required: false },
    { key: "unitAmount", label: "Unit amount", required: true },
    { key: "issueDate", label: "Issue date", required: false },
    { key: "dueDate", label: "Due date", required: false },
  ],
  payments: [
    { key: "invoiceNumber", label: "Invoice number", required: true },
    { key: "amount", label: "Amount", required: true },
    { key: "paidOn", label: "Paid on", required: false },
    { key: "method", label: "Method", required: false },
    { key: "note", label: "Note", required: false },
  ],
  transactions: [
    { key: "date", label: "Date", required: true },
    { key: "description", label: "Description", required: true },
    { key: "amount", label: "Amount", required: true },
  ],
};

export function applyColumnMapping(
  rows: Record<string, string>[],
  mapping: Record<string, string>,
): Record<string, string>[] {
  return rows.map((row) => {
    const mapped: Record<string, string> = {};
    for (const [field, column] of Object.entries(mapping)) {
      if (!column) continue;
      mapped[field] = (row[column] ?? "").trim();
    }
    return mapped;
  });
}

export function parseAmountToCents(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, "");
  if (!cleaned) return null;
  const negative = /^\(.*\)$/.test(cleaned) || cleaned.startsWith("-");
  const numeric = Number(cleaned.replace(/[()]/g, ""));
  if (!Number.isFinite(numeric)) return null;
  const cents = Math.round(Math.abs(numeric) * 100);
  return negative ? -cents : cents;
}
