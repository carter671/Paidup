"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { saveInvoice } from "@/server/actions";
import { invoiceTotals } from "@/lib/money";
import { money } from "@/lib/format";

type Line = { description: string; quantity: string; unitAmount: string };
type ClientOption = { id: string; name: string; paymentTermsDays: number };

export function InvoiceForm({
  clients,
  initial,
  plans,
}: {
  clients: ClientOption[];
  plans: boolean;
  initial?: {
    id: string;
    clientId: string;
    issueDate: string;
    dueDate: string;
    taxRate: string;
    discountType: "NONE" | "PERCENT" | "FIXED";
    discountValue: string;
    notes: string;
    lines: Line[];
    installmentCount: string;
    lateFeeRate: string;
  };
}) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>(initial?.lines || [{ description: "", quantity: "1", unitAmount: "" }]);
  const [discountType, setDiscountType] = useState(initial?.discountType || "NONE");
  const [taxRate, setTaxRate] = useState(initial?.taxRate || "0");
  const [discountValue, setDiscountValue] = useState(initial?.discountValue || "0");
  const [error, setError] = useState<string | null>(null);

  const totals = useMemo(() => invoiceTotals({
    lines: lines.map((line) => ({
      quantityHundredths: Math.round(Number(line.quantity || 0) * 100),
      unitAmountCents: Math.round(Number(line.unitAmount || 0) * 100),
    })),
    taxRateBps: Math.round(Number(taxRate || 0) * 100),
    discountType,
    discountValue: discountType === "PERCENT" ? Math.round(Number(discountValue || 0) * 100) : Math.round(Number(discountValue || 0) * 100),
  }), [lines, taxRate, discountType, discountValue]);

  async function submit(formData: FormData, send: boolean) {
    setError(null);
    const result = await saveInvoice({
      id: initial?.id,
      clientId: String(formData.get("clientId") || ""),
      issueDate: String(formData.get("issueDate") || ""),
      dueDate: String(formData.get("dueDate") || ""),
      taxRate,
      discountType,
      discountValue,
      notes: String(formData.get("notes") || ""),
      linesJson: JSON.stringify(lines),
      installmentCount: String(formData.get("installmentCount") || "1"),
      lateFeeRate: String(formData.get("lateFeeRate") || "0"),
      recurring: String(formData.get("recurring") || "NONE"),
      send,
    });
    if (result && "error" in result && result.error) {
      setError(result.error);
      return;
    }
    if (result && "id" in result && result.id) router.push(`/invoices/${result.id}`);
  }

  return (
    <form className="grid gap-8 lg:grid-cols-[1fr_280px]" action={(formData) => submit(formData, false)}>
      <div className="space-y-4 rounded-[10px] border border-cream-200 bg-white p-6">
        <Field label="Client">
          <Select name="clientId" defaultValue={initial?.clientId} required>
            <option value="">Select</option>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </Select>
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Issue date"><Input name="issueDate" type="date" defaultValue={initial?.issueDate} required /></Field>
          <Field label="Due date"><Input name="dueDate" type="date" defaultValue={initial?.dueDate} required /></Field>
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_90px_120px_32px] gap-2 text-[12px] uppercase tracking-[0.06em] text-mute">
            <span>Description</span><span>Qty</span><span>Rate</span><span />
          </div>
          {lines.map((line, index) => (
            <div key={index} className="grid grid-cols-[1fr_90px_120px_32px] gap-2">
              <Input value={line.description} onChange={(event) => update(index, "description", event.target.value)} placeholder="Rough-in, kitchen" />
              <Input className="num" value={line.quantity} onChange={(event) => update(index, "quantity", event.target.value)} />
              <Input className="num" value={line.unitAmount} onChange={(event) => update(index, "unitAmount", event.target.value)} placeholder="0.00" />
              <button type="button" className="text-mute" onClick={() => setLines(lines.filter((_, i) => i !== index))} aria-label="Remove line">×</button>
            </div>
          ))}
          <button type="button" className="text-[14px] underline-offset-4 hover:underline" onClick={() => setLines([...lines, { description: "", quantity: "1", unitAmount: "" }])}>Add a line</button>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Tax %"><Input className="num" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} /></Field>
          <Field label="Discount">
            <Select value={discountType} onChange={(event) => setDiscountType(event.target.value as typeof discountType)}>
              <option value="NONE">None</option>
              <option value="PERCENT">Percent</option>
              <option value="FIXED">Dollars</option>
            </Select>
          </Field>
          <Field label={discountType === "PERCENT" ? "Percent off" : "Dollars off"}>
            <Input className="num" value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} />
          </Field>
        </div>
        <Field label="Repeat">
          <Select name="recurring" defaultValue="NONE">
            <option value="NONE">Don't repeat</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
            <option value="QUARTERLY">Quarterly</option>
          </Select>
        </Field>
        {plans ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Installments"><Input name="installmentCount" className="num" defaultValue={initial?.installmentCount || "1"} /></Field>
            <Field label="Late fee %"><Input name="lateFeeRate" className="num" defaultValue={initial?.lateFeeRate || "0"} /></Field>
          </div>
        ) : <p className="text-[13px] text-mute">Payment plans and late fees turn on with that add-on, or during the trial.</p>}
        <Field label="Note"><Textarea name="notes" defaultValue={initial?.notes} /></Field>
        {error ? <p className="text-[14px] text-overdue">{error}</p> : null}
        <div className="flex gap-3">
          <Button type="submit" variant="secondary">Save draft</Button>
          <Button type="button" onClick={() => {
            const form = document.getElementById("invoice-form") as HTMLFormElement | null;
            const data = new FormData(form || undefined);
            const root = (eventTarget());
            void root;
            const current = new FormData(document.querySelector("form") as HTMLFormElement);
            void submit(current, true);
          }}>Save and send</Button>
        </div>
      </div>
      <aside className="h-fit rounded-[10px] border border-cream-200 bg-white p-5">
        <p className="text-[12px] uppercase tracking-[0.06em] text-mute">Total</p>
        <p className="num mt-2 text-[40px] leading-[44px] font-semibold">{money(totals.totalCents)}</p>
        <dl className="mt-4 space-y-2 text-[14px]">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="num">{money(totals.subtotalCents)}</dd></div>
          <div className="flex justify-between"><dt>Discount</dt><dd className="num">{money(totals.discountCents)}</dd></div>
          <div className="flex justify-between"><dt>Tax</dt><dd className="num">{money(totals.taxCents)}</dd></div>
        </dl>
      </aside>
    </form>
  );

  function update(index: number, key: keyof Line, value: string) {
    setLines(lines.map((line, i) => i === index ? { ...line, [key]: value } : line));
  }
  function eventTarget() { return null; }
}
