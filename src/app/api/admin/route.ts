import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { orderGroupWhere, SALE_WHERE } from "@/lib/admin-orders";
import { ok, err } from "@/lib/utils";
import { NextRequest } from "next/server";

const DAY = 24 * 60 * 60 * 1000;

/** Admin home: what needs doing, plus sales for the chosen period (7 = last 7 days, 30 = last 30 days, year = this year). */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return err("Forbidden", 403);

  const period = new URL(req.url).searchParams.get("period") || "30";
  const now = new Date();
  let from: Date, prevFrom: Date;
  if (period === "year") {
    from = new Date(now.getFullYear(), 0, 1);
    prevFrom = new Date(now.getFullYear() - 1, 0, 1);
  } else {
    const days = period === "7" ? 7 : 30;
    from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
    prevFrom = new Date(from.getTime() - days * DAY);
  }
  const prevTo = period === "year" ? new Date(now.getFullYear() - 1, now.getMonth(), now.getDate() + 1) : from;

  const saleSelect = { createdAt: true, total: true, items: { select: { bookId: true, title: true, price: true, quantity: true, format: true } } } as const;

  const [toShip, unpaid, missingPdf, unanswered, oldestUnanswered, lowStock, sales, prevSales, latest] = await Promise.all([
    prisma.order.count({ where: orderGroupWhere("ship") }),
    prisma.order.count({ where: { ...orderGroupWhere("payment"), createdAt: { gte: new Date(now.getTime() - 14 * DAY) } } }),
    prisma.book.count({ where: { published: true, variants: { some: { format: "SOFTCOPY", downloadUrl: "" } } } }),
    prisma.contactInquiry.count({ where: { replied: false } }),
    prisma.contactInquiry.findFirst({ where: { replied: false }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    prisma.bookVariant.count({ where: { format: "HARDCOPY", stock: { lte: 5 }, book: { published: true } } }),
    prisma.order.findMany({ where: { ...SALE_WHERE, createdAt: { gte: from } }, select: saleSelect }),
    prisma.order.findMany({ where: { ...SALE_WHERE, createdAt: { gte: prevFrom, lt: prevTo } }, select: saleSelect }),
    prisma.order.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      select: {
        id: true, orderNumber: true, email: true, total: true, status: true, paymentStatus: true, createdAt: true,
        user: { select: { name: true } },
        items: { select: { format: true, quantity: true } },
      },
    }),
  ]);

  const sum = (orders: typeof sales) => {
    let revenue = 0, softcopies = 0, printed = 0;
    for (const o of orders) {
      revenue += o.total;
      for (const i of o.items) {
        if (i.format === "HARDCOPY") printed += i.quantity;
        else softcopies += i.quantity;
      }
    }
    return { revenue, orders: orders.length, softcopies, printed };
  };
  const current = sum(sales);
  const previous = sum(prevSales);

  // Revenue per day (or per month for "This year").
  const buckets: { label: string; value: number }[] = [];
  if (period === "year") {
    for (let m = 0; m <= now.getMonth(); m++) {
      const label = new Date(now.getFullYear(), m, 1).toLocaleDateString("en-GB", { month: "short" });
      buckets.push({ label, value: sales.filter((o) => o.createdAt.getMonth() === m).reduce((s, o) => s + o.total, 0) });
    }
  } else {
    const days = period === "7" ? 7 : 30;
    for (let d = 0; d < days; d++) {
      const start = new Date(from.getTime() + d * DAY);
      const end = new Date(start.getTime() + DAY);
      buckets.push({
        label: start.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
        value: sales.filter((o) => o.createdAt >= start && o.createdAt < end).reduce((s, o) => s + o.total, 0),
      });
    }
  }

  // Best sellers by copies sold in the period.
  const byBook = new Map<string, { bookId: string; title: string; sold: number; revenue: number }>();
  for (const o of sales) for (const i of o.items) {
    const row = byBook.get(i.bookId) ?? { bookId: i.bookId, title: i.title, sold: 0, revenue: 0 };
    row.sold += i.quantity;
    row.revenue += i.price * i.quantity;
    byBook.set(i.bookId, row);
  }
  const top = [...byBook.values()].sort((a, b) => b.sold - a.sold).slice(0, 5);
  const covers = await prisma.book.findMany({ where: { id: { in: top.map((t) => t.bookId) } }, select: { id: true, imageUrl: true, slug: true } });
  const bestSellers = top.map((t) => ({ ...t, imageUrl: covers.find((c) => c.id === t.bookId)?.imageUrl ?? "", slug: covers.find((c) => c.id === t.bookId)?.slug ?? "" }));

  return ok({
    attention: { toShip, unpaid, missingPdf, unanswered, oldestUnansweredAt: oldestUnanswered?.createdAt ?? null, lowStock },
    stats: { current, previous },
    series: buckets,
    latest,
    bestSellers,
  });
}
