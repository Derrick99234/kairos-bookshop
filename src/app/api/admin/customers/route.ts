import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { SALE_WHERE } from "@/lib/admin-orders";
import { signupSchema } from "@/lib/validations";
import { ok, err } from "@/lib/utils";
import type { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * Customers with their paid orders and spend.
 * ?show=all|repeat|new|none &q= &page= &export=csv
 */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return err("Forbidden", 403);

  const sp = new URL(req.url).searchParams;
  const show = sp.get("show") || "all";
  const q = (sp.get("q") || "").trim();
  const page = Math.max(1, parseInt(sp.get("page") || "1"));
  const limit = Math.min(100, parseInt(sp.get("limit") || "20"));
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const buyers = await prisma.order.groupBy({ by: ["userId"], where: SALE_WHERE, _count: { _all: true }, _sum: { total: true }, _max: { createdAt: true } });
  const byUser = new Map(buyers.map((b) => [b.userId, b]));
  const repeatIds = buyers.filter((b) => b._count._all >= 2).map((b) => b.userId);

  const and: Prisma.UserWhereInput[] = [{ role: "CUSTOMER" }];
  if (q) and.push({ OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] });
  if (show === "repeat") and.push({ id: { in: repeatIds } });
  if (show === "new") and.push({ createdAt: { gte: monthStart } });
  if (show === "none") and.push({ orders: { none: {} } });
  const where: Prisma.UserWhereInput = { AND: and };

  const row = (u: { id: string; name: string; email: string; phone: string; createdAt: Date }) => {
    const b = byUser.get(u.id);
    return { ...u, orders: b?._count._all ?? 0, spent: b?._sum.total ?? 0, lastOrderAt: b?._max.createdAt ?? null };
  };
  const select = { id: true, name: true, email: true, phone: true, createdAt: true } as const;

  if (sp.get("export") === "csv") {
    const users = (await prisma.user.findMany({ where, select, orderBy: { createdAt: "desc" }, take: 10000 })).map(row);
    const lines = users.map((u) => [u.name, u.email, u.phone, u.createdAt.toISOString().slice(0, 10), u.orders, u.spent, u.lastOrderAt?.toISOString().slice(0, 10) ?? ""].map(csvCell).join(","));
    return new NextResponse(["Name,Email,Phone,Joined,Paid orders,Spent (NGN),Last order", ...lines].join("\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="customers-${now.toISOString().slice(0, 10)}.csv"` },
    });
  }

  const [users, total, totalCustomers, newThisMonth] = await Promise.all([
    prisma.user.findMany({ where, select, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }),
    prisma.user.count({ where }),
    prisma.user.count({ where: { role: "CUSTOMER" } }),
    prisma.user.count({ where: { role: "CUSTOMER", createdAt: { gte: monthStart } } }),
  ]);
  const totalSpent = buyers.reduce((s, b) => s + (b._sum.total ?? 0), 0);

  return ok({
    customers: users.map(row),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    stats: { totalCustomers, newThisMonth, repeat: repeatIds.length, avgSpend: buyers.length ? Math.round(totalSpent / buyers.length) : 0 },
  });
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return err("Forbidden", 403);

  try {
    const body = await req.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) return err(parsed.error.issues[0].message);

    const { name, email, password, phone } = parsed.data;

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) return err("Email already registered", 409);

    const hashed = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { name, email, password: hashed, phone: phone || "", role: "CUSTOMER" },
    });

    await prisma.cart.create({ data: { userId: user.id } });

    return ok({ id: user.id, name: user.name, email: user.email }, 201);
  } catch {
    return err("Something went wrong", 500);
  }
}
