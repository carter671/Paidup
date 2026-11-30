export type OpenInvoice = {
  id: string;
  number: string;
  clientName: string;
  balanceCents: number;
};

export function matchDeposit(
  description: string,
  amountCents: number,
  invoices: OpenInvoice[],
): { invoiceId: string; confidence: number } | null {
  if (amountCents <= 0) return null;
  const text = description.toLowerCase();
  let best: { invoiceId: string; confidence: number } | null = null;
  for (const invoice of invoices) {
    if (invoice.balanceCents <= 0) continue;
    const numberHit = text.includes(invoice.number.toLowerCase());
    const nameHit = text.includes(invoice.clientName.toLowerCase());
    const amountHit = invoice.balanceCents === amountCents;
    let confidence = 0;
    if (numberHit && amountHit) confidence = 99;
    else if (numberHit) confidence = 93;
    else if (nameHit && amountHit) confidence = 90;
    else if (amountHit) confidence = 70;
    else if (nameHit) confidence = 55;
    if (confidence > 0 && (!best || confidence > best.confidence)) {
      best = { invoiceId: invoice.id, confidence };
    }
  }
  return best;
}
