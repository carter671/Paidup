import { prisma } from "@/lib/db";
import { authenticateApi } from "@/lib/api-auth";
import { randomToken } from "@/lib/ids";
import { invoiceSnapshot } from "@/lib/invoice-math";
import { recordPayment } from "@/lib/payments";
import { emitEvent } from "@/lib/outbound";

async function guard(request: Request) {
  const auth = await authenticateApi(request);
  if (!auth) return { error: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  if ("error" in auth) return { error: Response.json({ error: "Rate limit exceeded." }, { status: 429 }) };
  return { workspaceId: auth.workspaceId };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const resource = url.searchParams.get("resource");
  const gate = await guard(request);
  if ("error" in gate) return gate.error;
  if (resource === "clients") {
    const clients = await prisma.client.findMany({ where: { workspaceId: gate.workspaceId, archived: false }, orderBy: { name: "asc" } });
    return Response.json({ data: clients });
  }
  if (resource === "invoices") {
    const invoices = await prisma.invoice.findMany({
      where: { workspaceId: gate.workspaceId },
      include: { lines: true, payments: true, client: true },
      orderBy: { createdAt: "desc" },
    });
    return Response.json({
      data: invoices.map((invoice) => ({ ...invoice, ...invoiceSnapshot(invoice) })),
    });
  }
  if (resource === "payments") {
    const payments = await prisma.payment.findMany({ where: { workspaceId: gate.workspaceId }, orderBy: { paidAt: "desc" } });
    return Response.json({ data: payments });
  }
  return Response.json({
    resources: ["clients", "invoices", "payments"],
    auth: "Bearer pu_test_...",
  });
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const resource = url.searchParams.get("resource");
  const gate = await guard(request);
  if ("error" in gate) return gate.error;
  const body = (await request.json()) as Record<string, unknown>;
  if (resource === "clients") {
    const client = await prisma.client.create({
      data: {
        workspaceId: gate.workspaceId,
        name: String(body.name || ""),
        email: String(body.email || ""),
        phone: body.phone ? String(body.phone) : null,
      },
    });
    await emitEvent(gate.workspaceId, "client.created", { id: client.id, name: client.name });
    return Response.json({ data: client }, { status: 201 });
  }
  if (resource === "payments") {
    const payment = await recordPayment({
      invoiceId: String(body.invoiceId),
      amountCents: Number(body.amountCents),
      method: "MANUAL",
      note: body.note ? String(body.note) : "API payment",
    });
    return Response.json({ data: payment }, { status: 201 });
  }
  if (resource === "invoices") {
    const workspace = await prisma.workspace.update({
      where: { id: gate.workspaceId },
      data: { nextInvoiceNumber: { increment: 1 } },
    });
    const invoice = await prisma.invoice.create({
      data: {
        workspaceId: gate.workspaceId,
        clientId: String(body.clientId),
        number: `INV-${workspace.nextInvoiceNumber}`,
        status: "DRAFT",
        issueDate: new Date(),
        dueDate: new Date(String(body.dueDate || Date.now())),
        publicToken: randomToken(16),
        lines: {
          create: [{
            description: String(body.description || "Service"),
            quantityHundredths: Number(body.quantityHundredths || 100),
            unitAmountCents: Number(body.unitAmountCents || 0),
          }],
        },
      },
    });
    return Response.json({ data: invoice }, { status: 201 });
  }
  return Response.json({ error: "Unknown resource." }, { status: 404 });
}
