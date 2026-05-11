import "server-only";
import Stripe from "stripe";
import {
  assertStripeTestSecretKey,
  buildStripePaymentIntentMetadata,
  toStripeCurrencyCode,
} from "@/lib/stripe/shared";
import type { StripePaymentIntentDraft } from "@/types/stripe";

let stripeServer: Stripe | null = null;

function getStripeSecretKey() {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey || secretKey.trim().length === 0) {
    throw new Error("[stripe] Missing STRIPE_SECRET_KEY.");
  }

  return assertStripeTestSecretKey(secretKey);
}

export function getStripeServer() {
  const secretKey = getStripeSecretKey();

  stripeServer ??= new Stripe(secretKey, {
    appInfo: {
      name: "SkySend",
      version: "0.1.0",
    },
  });

  return stripeServer;
}

export function createStripePaymentIntentParams(draft: StripePaymentIntentDraft) {
  return {
    amount: draft.amountMinor,
    currency: toStripeCurrencyCode(draft.currency),
    capture_method: draft.captureMethod ?? "automatic",
    customer: draft.stripeCustomerId ?? undefined,
    metadata: buildStripePaymentIntentMetadata(draft),
    setup_future_usage: draft.saveForFutureUse ? ("off_session" as const) : undefined,
    statement_descriptor_suffix: draft.statementDescriptorSuffix,
    automatic_payment_methods: {
      enabled: true,
    },
  } satisfies Stripe.PaymentIntentCreateParams;
}
