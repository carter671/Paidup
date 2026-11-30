"use client";

import { useState } from "react";
import * as XLSX from "xlsx";
import { ENTITY_FIELDS, type ImportEntity } from "@/lib/csv-map";
import { importFile } from "@/server/actions";
import { Button, Select } from "@/components/ui";

export function ImportPanel() {
  const [entity, setEntity] = useState<ImportEntity>("transactions");
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="rounded-[10px] border border-cream-200 bg-white p-5">
      <h2 className="text-[18px] font-semibold">Import CSV or Excel</h2>
      <p className="mt-1 text-[14px] text-secondary">Map columns, then import clients, invoices, payments, or bank lines.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Select value={entity} onChange={(event) => setEntity(event.target.value as ImportEntity)} className="max-w-[200px]">
          <option value="transactions">Bank lines</option>
          <option value="clients">Clients</option>
          <option value="invoices">Invoices</option>
          <option value="payments">Payments</option>
        </Select>
        <input
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
            const sheet = book.Sheets[book.SheetNames[0]];
            const parsed = XLSX.utils.sheet_to_json<Record<string, string>>(sheet, { defval: "", raw: false });
            setRows(parsed);
            setColumns(parsed[0] ? Object.keys(parsed[0]) : []);
          }}
        />
      </div>
      {columns.length > 0 ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {ENTITY_FIELDS[entity].map((field) => (
            <label key={field.key} className="text-[14px]">
              <span className="mb-1 block text-secondary">{field.label}{field.required ? " *" : ""}</span>
              <Select value={mapping[field.key] || ""} onChange={(event) => setMapping({ ...mapping, [field.key]: event.target.value })}>
                <option value="">Skip</option>
                {columns.map((column) => <option key={column} value={column}>{column}</option>)}
              </Select>
            </label>
          ))}
          <Button
            type="button"
            onClick={async () => {
              const result = await importFile(entity, JSON.stringify(mapping), JSON.stringify(rows));
              setMessage(`Imported ${result.created}.`);
            }}
          >
            Import {rows.length} rows
          </Button>
        </div>
      ) : null}
      {message ? <p className="mt-3 text-[14px]">{message}</p> : null}
    </div>
  );
}
