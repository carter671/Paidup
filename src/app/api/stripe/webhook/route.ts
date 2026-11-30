import { prisma } from "@/lib/db";
import { setupFeeDecision } from "@/lib/billing-rules";
import { recordPayment } from "@/lib/payments";
import { addonCatalog } from "@/lib/plans";
import { getStripe } from "@/lib/stripe";
import type { BillingStatus } from "@prisma/client";
import type Stripe from "stripe";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Webhook secret is not set." }, { status: 500 });
  const stripe = getStripe();
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "Missing signature." }, { status: 400 });
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid signature." }, { status: 400 });
  }

  if (event.type === "payment_intent.succeeded") {
    const intent = event.data.object as Stripe.PaymentIntent;
    const invoiceId = intent.metadata.invoiceId;
    if (invoiceId) {
      const method = intent.payment_method_types.includes("us_bank_account") && intent.payment_method_types.length === 1 ? "ACH" : "CARD";
      await recordPayment({
        invoiceId,
        amountCents: intent.amount_received || intent.amount,
        method,
        stripePaymentIntentId: intent.id,
      });
    }
  }

  if (event.type === "payment_intent.payment_failed") {
    const intent = event.data.object as Stripe.PaymentIntent;
    if (intent.metadata.invoiceId) {
      await prisma.payment.create({
        data: {
          workspaceId: intent.metadata.workspaceId,
          invoiceId: intent.metadata.invoiceId,
          amountCents: intent.amount,
          method: "CARD",
          status: "FAILED",
          stripePaymentIntentId: `${intent.id}_failed_${Date.now()}`,
          note: intent.last_payment_error?.message,
        },
      }).catch(() => undefined);
    }
  }

  if (event.type === "account.updated") {
    const account = event.data.object as Stripe.Account;
    await prisma.workspace.updateMany({
      where: { stripeAccountId: account.id },
      data: { chargesEnabled: Boolean(account.charges_enabled), payoutsEnabled: Boolean(account.payouts_enabled) },
    });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const workspaceId = session.metadata?.workspaceId;
    if (workspaceId && session.mode === "subscription" && session.subscription && session.customer) {
      await prisma.workspaceBilling.update({
        where: { workspaceId },
        data: {
          stripeCustomerId: String(session.customer),
          stripeSubscriptionId: String(session.subscription),
        },
      });
    }
  }

  if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    const subscription = event.data.object as Stripe.Subscription;
    const workspaceId = subscription.metadata.workspaceId;
    if (workspaceId) {
      const statusMap: Record<string, BillingStatus> = {
        trialing: "TRIALING",
        active: "ACTIVE",
        past_due: "PAST_DUE",
        canceled: "CANCELED",
        unpaid: "UNPAID",
        incomplete: "UNPAID",
        incomplete_expired: "CANCELED",
        paused: "CANCELED",
      };
      const addons = addonCatalog();
      const enabled = (subscription.metadata.addons || "").split(",").map((id) => id.trim()).filter(Boolean);
      let seatQty = Number(subscription.metadata.seatQty || 0);
      for (const item of subscription.items.data) {
        const priceId = item.price.id;
        const addon = addons.find((entry) => process.env[entry.priceEnv] === priceId);
        if (addon?.id === "extra_seats") seatQty = item.quantity || seatQty;
        else if (addon && !enabled.includes(addon.id)) enabled.push(addon.id);
      }
      const periodEnd = subscription.items.data[0]?.current_period_end;
      await prisma.workspaceBilling.update({
        where: { workspaceId },
        data: {
          stripeSubscriptionId: subscription.id,
          stripeCustomerId: String(subscription.customer),
          status: statusMap[subscription.status] || "CANCELED",
          interval: subscription.metadata.interval === "year" ? "year" : "month",
          currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : undefined,
          addons: enabled,
          seatQty,
          setupFeeChargedAt: subscription.metadata.setupFeeCharged === "true" ? new Date() : undefined,
        },
      });
      await prisma.workspaceBilling.updateMany({
        where: { workspaceId, launchedAt: null, status: "ACTIVE" },
        data: { launchedAt: new Date() },
      });
    }
  }

  if (event.type === "invoice.created") {
    const invoice = event.data.object as Stripe.Invoice;
    const subscriptionId = invoice.parent?.subscription_details?.subscription;
    const subRef = typeof subscriptionId === "string" ? subscriptionId : subscriptionId?.id;
    if (invoice.status === "draft" && subRef) {
      const subscription = await stripe.subscriptions.retrieve(subRef);
      const workspaceId = subscription.metadata.workspaceId;
      const billing = workspaceId
        ? await prisma.workspaceBilling.findUnique({ where: { workspaceId } })
        : null;
      const decision = setupFeeDecision({
        alreadyCharged: subscription.metadata.setupFeeCharged === "true" || Boolean(billing?.setupFeeChargedAt),
        billingReason: invoice.billing_reason,
        invoiceAmountDue: invoice.amount_due,
        setupFeeCents: Number(subscription.metadata.setupFeeCents || billing?.setupFeeCents || 0),
        interval: subscription.metadata.interval === "year" ? "year" : "month",
        includedOnCheckout: subscription.metadata.includedOnCheckout === "true",
      });
      if (decision.addItem && invoice.id) {
        await stripe.invoiceItems.create({
          customer: String(invoice.customer),
          invoice: invoice.id,
          amount: decision.amountCents,
          currency: "usd",
          description: "Done-for-you launch",
        });
        await stripe.subscriptions.update(subscription.id, {
          metadata: { ...subscription.metadata, setupFeeCharged: "true" },
        });
        if (workspaceId) {
          await prisma.workspaceBilling.update({
            where: { workspaceId },
            data: { setupFeeChargedAt: new Date() },
          });
        }
      }
    }
  }

  if (event.type === "invoice.payment_failed") {
    const invoice = event.data.object as Stripe.Invoice;
    const subscriptionId = invoice.parent?.subscription_details?.subscription;
    const subRef = typeof subscriptionId === "string" ? subscriptionId : subscriptionId?.id;
    if (subRef) {
      const subscription = await stripe.subscriptions.retrieve(subRef);
      if (subscription.metadata.workspaceId) {
        await prisma.workspaceBilling.update({
          where: { workspaceId: subscription.metadata.workspaceId },
          data: { status: "PAST_DUE" },
        });
      }
    }
  }

  return Response.json({ received: true });
}
