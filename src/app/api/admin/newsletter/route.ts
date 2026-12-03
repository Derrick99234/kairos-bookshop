import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { ok, err } from "@/lib/utils";
import type { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

/**
 * Newsletter subscribers. ?show=subscribed|unsubscribed|all &q= &page=
 * ?emails=all returns every subscribed address (for "Copy all emails"); ?export=csv downloads the list.
 */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const sp = new URL(req.url).searchParams;

  if (sp.get("emails") === "all") {
    const rows = await prisma.newsletterSubscriber.findMany({ where: { subscribed: true }, orderBy: { createdAt: "asc" }, select: { email: true } });
    return ok({ emails: rows.map((r) => r.email) });
  }

  const show = sp.get("show") || "subscribed";
  const q = (sp.get("q") || "").trim();
  const where: Prisma.NewsletterSubscriberWhereInput = {};
  if (show === "subscribed") where.subscribed = true;
  if (show === "unsubscribed") where.subscribed = false;
  if (q) where.email = { contains: q, mode: "insensitive" };

  if (sp.get("export") === "csv") {
    const rows = await prisma.newsletterSubscriber.findMany({ where, orderBy: { createdAt: "desc" } });
    const body = ["Email,Signed up,Status", ...rows.map((r) => `${r.email},${r.createdAt.toISOString().slice(0, 10)},${r.subscribed ? "Subscribed" : "Unsubscribed"}`)].join("\n");
    return new NextResponse(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="newsletter-${new Date().toISOString().slice(0, 10)}.csv"` } });
  }

  const page = Math.max(1, parseInt(sp.get("page") || "1"));
  const limit = Math.min(100, parseInt(sp.get("limit") || "25"));
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [subscribers, total, subscribed, unsubscribed, newThisMonth] = await Promise.all([
    prisma.newsletterSubscriber.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }),
    prisma.newsletterSubscriber.count({ where }),
    prisma.newsletterSubscriber.count({ where: { subscribed: true } }),
    prisma.newsletterSubscriber.count({ where: { subscribed: false } }),
    prisma.newsletterSubscriber.count({ where: { subscribed: true, createdAt: { gte: monthStart } } }),
  ]);
  return ok({ subscribers, total, page, pages: Math.max(1, Math.ceil(total / limit)), stats: { subscribed, unsubscribed, newThisMonth } });
}
