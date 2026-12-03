import { prisma } from "./prisma";

const PAYSTACK_API = "https://api.paystack.co";

async function getSecretKey() {
  const setting = await prisma.storeSetting.findUnique({ where: { key: "paystackSecretKey" } });
  return setting?.value || process.env.PAYSTACK_SECRET_KEY || "";
}

interface PaystackInitResponse {
  status: boolean;
  message: string;
  data: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
}

interface PaystackVerifyResponse {
  status: boolean;
  message: string;
  data: {
    status: string;
    reference: string;
    amount: number;
    paid_at: string;
    metadata?: Record<string, unknown>;
  };
}

export async function initializePayment(params: {
  email: string;
  amount: number;
  reference: string;
  metadata?: Record<string, unknown>;
  callbackUrl?: string;
}): Promise<PaystackInitResponse> {
  const secret = await getSecretKey();
  const body: Record<string, unknown> = {
    email: params.email,
    amount: Math.round(params.amount * 100),
    reference: params.reference,
    metadata: params.metadata,
  };
  if (params.callbackUrl) body.callback_url = params.callbackUrl;
  const res = await fetch(`${PAYSTACK_API}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  return res.json();
}

export interface FoundPayment {
  reference: string;
  amount: number; // kobo
  paidAt: string;
  channel: string;
  last4: string;
}

/**
 * Looks for a successful Paystack transaction for an order, matched by the orderId the checkout
 * puts in the transaction metadata. Searches from the order's creation time up to 7 days after.
 * Returns null when there is none (the customer probably didn't finish paying).
 */
export async function findPaymentForOrder(orderId: string, createdAt: Date): Promise<FoundPayment | null> {
  const secret = await getSecretKey();
  if (!secret) throw new Error("Paystack is not connected. Add your keys in Settings → Payments.");
  const from = new Date(createdAt.getTime() - 60 * 60 * 1000).toISOString();
  const to = new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  for (let page = 1; page <= 5; page++) {
    const res = await fetch(
      `${PAYSTACK_API}/transaction?status=success&perPage=100&page=${page}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      { headers: { Authorization: `Bearer ${secret}` } },
    );
    const body = await res.json();
    if (!body?.status) throw new Error(body?.message || "Paystack did not respond");
    const txns: Array<{ reference: string; amount: number; paid_at: string; channel: string; metadata?: { orderId?: string } | string; authorization?: { last4?: string } }> = body.data ?? [];
    const match = txns.find((t) => typeof t.metadata === "object" && t.metadata?.orderId === orderId);
    if (match) {
      return { reference: match.reference, amount: match.amount, paidAt: match.paid_at, channel: match.channel, last4: match.authorization?.last4 ?? "" };
    }
    if (txns.length < 100) break;
  }
  return null;
}

export async function verifyPayment(
  reference: string
): Promise<PaystackVerifyResponse> {
  const secret = await getSecretKey();
  const res = await fetch(
    `${PAYSTACK_API}/transaction/verify/${reference}`,
    {
      headers: { Authorization: `Bearer ${secret}` },
    }
  );
  return res.json();
}
