import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/utils";
import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search") || "";
  const category = searchParams.get("category") || "";
  const sort = searchParams.get("sort") || "newest";
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "12");
  const featured = searchParams.get("featured");

  const where: Record<string, unknown> = { published: true };

  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { author: { contains: search, mode: "insensitive" } },
    ];
  }

  if (category) where.categoryId = category;

  // format=softcopy | printed — books that offer at least one variant in that format.
  const format = searchParams.get("format");
  if (format === "softcopy") where.variants = { some: { format: "SOFTCOPY" } };
  if (format === "printed") where.variants = { some: { format: "HARDCOPY" } };
  if (featured === "true") where.featured = true;
  if (searchParams.get("audio") === "1") where.audioLinks = { some: {} };

  const orderBy: Prisma.BookOrderByWithRelationInput | Prisma.BookOrderByWithRelationInput[] =
    sort === "oldest" ? { createdAt: "asc" } :
    sort === "featured" ? [{ featuredAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }] :
    { createdAt: "desc" };

  const [books, total] = await Promise.all([
    prisma.book.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        category: true,
        // Never expose softcopy download links publicly; they are served via /api/download after purchase.
        variants: { omit: { downloadUrl: true } },
        _count: { select: { audioLinks: true } },
      },
    }),
    prisma.book.count({ where }),
  ]);

  return ok({ books, total, page, pages: Math.ceil(total / limit) });
}
