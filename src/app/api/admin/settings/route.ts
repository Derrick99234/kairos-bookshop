import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { getPublicStoreSettings } from "@/lib/settings";
import { ok, err } from "@/lib/utils";
import bcrypt from "bcryptjs";

const PLAIN_KEYS = ["paystackPublicKey", "smtpHost", "smtpPort", "smtpUser", "smtpFrom", "gaTrackingId", "fbPixelId"] as const;
/** Never sent back to the browser. An empty value on save means "keep what's stored". */
const SECRET_KEYS = ["paystackSecretKey", "smtpPass"] as const;
const PRICING_KEYS = ["usdRate", "deliveryFee", "freeDeliveryFrom"] as const;

/** The password the old seed script gave the first admin account. */
const STARTER_PASSWORD = "admin123";

export async function GET() {
  const session = await requireAdmin();
  if (!session) return err("Forbidden", 403);

  const [admin, rows, pricing] = await Promise.all([
    prisma.user.findUnique({ where: { id: session.user.id }, select: { name: true, email: true, phone: true, image: true, password: true } }),
    prisma.storeSetting.findMany({ where: { key: { in: [...PLAIN_KEYS, ...SECRET_KEYS] } } }),
    getPublicStoreSettings(),
  ]);
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const secret = map.paystackSecretKey || process.env.PAYSTACK_SECRET_KEY || "";

  return ok({
    profile: { name: admin?.name ?? "", email: admin?.email ?? "", phone: admin?.phone ?? "", image: admin?.image ?? "" },
    usingStarterPassword: admin?.password ? await bcrypt.compare(STARTER_PASSWORD, admin.password) : false,
    integrations: {
      ...Object.fromEntries(PLAIN_KEYS.map((k) => [k, map[k] ?? ""])),
      paystackSecretKeySet: !!secret,
      paystackMode: secret.startsWith("sk_live") ? "live" : secret.startsWith("sk_test") ? "test" : "",
      smtpPassSet: !!(map.smtpPass || process.env.SMTP_PASS),
    },
    pricing,
  });
}

export async function PATCH(req: Request) {
  const session = await requireAdmin();
  if (!session) return err("Forbidden", 403);

  try {
    const body = await req.json();

    if (body.profile) {
      const email = body.profile.email !== undefined ? String(body.profile.email).trim().toLowerCase() : undefined;
      if (email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("Enter a valid email address.");
      if (email) {
        const taken = await prisma.user.findFirst({ where: { email, id: { not: session.user.id } }, select: { id: true } });
        if (taken) return err("Another account already uses that email.");
      }
      await prisma.user.update({
        where: { id: session.user.id },
        data: {
          ...(body.profile.name !== undefined && { name: String(body.profile.name).trim() }),
          ...(email !== undefined && { email }),
          ...(body.profile.phone !== undefined && { phone: String(body.profile.phone) }),
          ...(body.profile.image !== undefined && { image: String(body.profile.image) }),
        },
      });
    }

    const writes: { key: string; value: string }[] = [];
    if (body.integrations) {
      for (const k of PLAIN_KEYS) if (body.integrations[k] !== undefined) writes.push({ key: k, value: String(body.integrations[k]).trim() });
      for (const k of SECRET_KEYS) {
        const v = body.integrations[k];
        if (typeof v === "string" && v.trim()) writes.push({ key: k, value: v.trim() });
      }
    }
    if (body.pricing) {
      for (const k of PRICING_KEYS) {
        if (body.pricing[k] === undefined) continue;
        const n = Number(String(body.pricing[k]).replace(/,/g, ""));
        if (!Number.isFinite(n) || n < 0) return err("Prices must be numbers of 0 or more.");
        if (k === "usdRate" && n <= 0) return err("The exchange rate must be more than 0.");
        writes.push({ key: k, value: String(n) });
      }
    }
    await Promise.all(writes.map((w) => prisma.storeSetting.upsert({ where: { key: w.key }, update: { value: w.value }, create: w })));

    return ok({ message: "Saved" });
  } catch {
    return err("Something went wrong", 500);
  }
}
