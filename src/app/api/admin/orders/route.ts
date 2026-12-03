import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { ORDER_GROUPS, orderGroupWhere, type OrderGroup } from "@/lib/admin-orders";
import { ok, err } from "@/lib/utils";
import type { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

function dateFrom(filter: string): Date | null {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (filter) {
    case "today": return today;
    case "week": return new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000);
    case "30": return new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000);
    case "year": return new Date(now.getFullYear(), 0, 1);
    default: return null;
  }
}

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * Orders for the admin, grouped by what needs doing next.
 * ?group=ship|payment|done|cancelled|all &q= &date=today|week|30|year &format=printed|soft &page= &export=csv
 */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return err("Forbidden", 403);

  const sp = new URL(req.url).searchParams;
  const group = (ORDER_GROUPS.includes(sp.get("group") as OrderGroup) ? sp.get("group") : "ship") as OrderGroup;
  const page = Math.max(1, parseInt(sp.get("page") || "1"));
  const limit = Math.min(100, parseInt(sp.get("limit") || "20"));
  const q = (sp.get("q") || "").trim();
  const since = dateFrom(sp.get("date") || "");
  const format = sp.get("format") || "";

  const filters: Prisma.OrderWhereInput[] = [];
  if (q) {
    filters.push({ OR: [
      { orderNumber: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { user: { name: { contains: q, mode: "insensitive" } } },
    ] });
  }
  if (since) filters.push({ createdAt: { gte: since } });
  if (format === "printed") filters.push({ items: { some: { format: "HARDCOPY" } } });
  if (format === "soft") filters.push({ items: { none: { format: "HARDCOPY" } } });

  const where: Prisma.OrderWhereInput = { AND: [orderGroupWhere(group), ...filters] };
  const include = {
    user: { select: { name: true, email: true } },
    items: { select: { id: true, title: true, quantity: true, price: true, format: true, book: { select: { imageUrl: true, slug: true } } } },
  } as const;

  if (sp.get("export") === "csv") {
    const rows = await prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, take: 5000, include: { ...include, shippingAddress: true } });
    const header = ["Order", "Date", "Customer", "Email", "Phone", "Books", "Subtotal", "Delivery", "Total", "Payment", "Status", "Tracking", "Address"];
    const lines = rows.map((o) => [
      o.orderNumber, o.createdAt.toISOString().slice(0, 16).replace("T", " "), o.user?.name ?? "", o.email, o.phone,
      o.items.map((i) => `${i.title} (${i.format === "HARDCOPY" ? "printed" : "softcopy"}) x${i.quantity}`).join("; "),
      o.subtotal, o.shipping, o.total, o.paymentStatus, o.status, o.trackingNumber,
      o.shippingAddress ? [o.shippingAddress.street, o.shippingAddress.city, o.shippingAddress.state, o.shippingAddress.country].filter(Boolean).join(", ") : "",
    ].map(csvCell).join(","));
    return new NextResponse([header.join(","), ...lines].join("\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="orders-${group}-${new Date().toISOString().slice(0, 10)}.csv"` },
    });
  }

  const [orders, total, ...counts] = await Promise.all([
    prisma.order.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit, include }),
    prisma.order.count({ where }),
    ...ORDER_GROUPS.map((g) => prisma.order.count({ where: orderGroupWhere(g) })),
  ]);

  return ok({
    orders,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    counts: Object.fromEntries(ORDER_GROUPS.map((g, i) => [g, counts[i]])),
  });
}
