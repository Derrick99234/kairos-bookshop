import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { ok, err } from "@/lib/utils";
import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";

/** Contact-form messages. ?replied=true|false &q= &page= */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const sp = new URL(req.url).searchParams;
  const page = Math.max(1, parseInt(sp.get("page") || "1"));
  const limit = Math.min(100, parseInt(sp.get("limit") || "30"));
  const q = (sp.get("q") || "").trim();
  const replied = sp.get("replied");

  const where: Prisma.ContactInquiryWhereInput = {};
  if (q) where.OR = [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { message: { contains: q, mode: "insensitive" } }];
  if (replied === "true") where.replied = true;
  else if (replied === "false") where.replied = false;

  const [inquiries, total, waiting, answered] = await Promise.all([
    prisma.contactInquiry.findMany({ where, orderBy: { createdAt: replied === "false" ? "asc" : "desc" }, skip: (page - 1) * limit, take: limit }),
    prisma.contactInquiry.count({ where }),
    prisma.contactInquiry.count({ where: { replied: false } }),
    prisma.contactInquiry.count({ where: { replied: true } }),
  ]);
  return ok({ inquiries, total, page, pages: Math.max(1, Math.ceil(total / limit)), counts: { waiting, answered } });
}
