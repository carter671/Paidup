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
  const [discountUnit, setDiscountUnit] = useState<"PERCENT" | "FIXED">(initial?.discountType === "FIXED" ? "FIXED" : "PERCENT");
  const [taxRate, setTaxRate] = useState(initial?.taxRate || "0");
  const [discountValue, setDiscountValue] = useState(initial?.discountValue || "0");
  const discountType: "NONE" | "PERCENT" | "FIXED" = Number(discountValue || 0) > 0 ? discountUnit : "NONE";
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
          <div className="grid grid-cols-[1fr_90px_120px_32px] gap-2 text-[13px] text-secondary">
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
          <Button type="button" variant="secondary" onClick={() => setLines([...lines, { description: "", quantity: "1", unitAmount: "" }])}>+ Add line</Button>
        </div>
        <div className="grid gap-4 md:grid-cols-[160px_1fr]">
          <Field label="Tax %"><Input className="num" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} /></Field>
          <Field label="Discount">
            <div className="flex gap-2">
              <div className="grid shrink-0 grid-cols-2 overflow-hidden rounded-[10px] border border-cream-300" role="group" aria-label="Discount type">
                {(["PERCENT", "FIXED"] as const).map((unit, index) => (
                  <button
                    key={unit}
                    type="button"
                    aria-pressed={discountUnit === unit}
                    onClick={() => setDiscountUnit(unit)}
                    className={`h-11 w-11 text-[15px] font-medium transition-colors ${index ? "border-l border-cream-300" : ""} ${
                      discountUnit === unit ? "bg-green-50 text-green-700 shadow-[inset_0_0_0_1px_#15803d]" : "bg-white text-secondary hover:bg-cream-50"
                    }`}
                  >
                    {unit === "PERCENT" ? "%" : "$"}
                  </button>
                ))}
              </div>
              <Input className="num" value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} aria-label={discountUnit === "PERCENT" ? "Percent off" : "Dollars off"} />
            </div>
          </Field>
        </div>
        <details className="rounded-[10px] border border-cream-200 px-4 py-3">
          <summary className="cursor-pointer text-[14px] font-medium">More options</summary>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Field label="Repeat">
              <Select name="recurring" defaultValue="NONE">
                <option value="NONE">Don't repeat</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
              </Select>
            </Field>
            {plans ? (
              <>
                <Field label="Installments"><Input name="installmentCount" className="num" defaultValue={initial?.installmentCount || "1"} /></Field>
                <Field label="Late fee %"><Input name="lateFeeRate" className="num" defaultValue={initial?.lateFeeRate || "0"} /></Field>
              </>
            ) : null}
          </div>
        </details>
        <Field label="Note"><Textarea name="notes" defaultValue={initial?.notes} /></Field>
        {error ? <p className="text-[14px] text-overdue">{error}</p> : null}
        <div className="flex gap-3">
          <Button type="submit" variant="secondary">Save draft</Button>
          <Button type="button" onClick={(event) => {
            const form = (event.currentTarget as HTMLButtonElement).closest("form");
            if (form) void submit(new FormData(form), true);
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
}
