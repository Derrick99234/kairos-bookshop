import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { bookWithVariantsSchema, bookSchema } from "@/lib/validations";
import { ok, err } from "@/lib/utils";
import { NextRequest } from "next/server";
import { parseAudioLinks } from "@/lib/audiobook";

async function checkAdmin() {
  const session = await auth();
  if (!session?.user?.id || (session.user as { role: string }).role !== "ADMIN") {
    return false;
  }
  return true;
}

const MAX_FEATURED = 4;

async function enforceMaxFeatured(excludeBookId?: string) {
  const featured = await prisma.book.findMany({
    where: {
      featured: true,
      ...(excludeBookId ? { id: { not: excludeBookId } } : {}),
    },
    orderBy: { featuredAt: "asc" },
    select: { id: true, featuredAt: true },
  });

  if (featured.length > MAX_FEATURED) {
    const toRemove = featured.slice(0, featured.length - MAX_FEATURED);
    await prisma.book.updateMany({
      where: { id: { in: toRemove.map((b) => b.id) } },
      data: { featured: false, featuredAt: null },
    });
  }
}

export async function GET(req: NextRequest) {
  if (!(await checkAdmin())) return err("Forbidden", 403);

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "20");
  const search = searchParams.get("search") || "";
  const category = searchParams.get("category") || "";
  const status = searchParams.get("status") || "";

  const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { author: { contains: search, mode: "insensitive" } },
      ];
    }
  if (category) where.categoryId = category;

  const [books, total, allBooksCount, outOfStock, lowStock, totalValue] = await Promise.all([
    prisma.book.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        category: true,
        variants: true,
        audioLinks: { orderBy: { sortOrder: "asc" } },
        _count: { select: { reviews: true, orderItems: true } },
      },
    }),
    prisma.book.count({ where }),
    prisma.book.count(),
    prisma.book.count({ where: { variants: { none: { stock: { gt: 0 } } } } }),
    prisma.book.count({ where: { variants: { some: { stock: { gt: 0, lte: 5 } } } } }),
    prisma.bookVariant.aggregate({ _sum: { price: true } }),
  ]);

  let filtered = books;
  if (status === "active") {
    filtered = books.filter((b) => b.variants.some((v) => v.stock > 5));
  } else if (status === "low") {
    filtered = books.filter((b) => b.variants.some((v) => v.stock > 0 && v.stock <= 5));
  } else if (status === "out") {
    filtered = books.filter((b) => b.variants.every((v) => v.stock === 0));
  }

  return ok({
    books: filtered,
    total,
    page,
    pages: Math.ceil(total / limit),
    stats: {
      totalSku: allBooksCount,
      outOfStock,
      lowStock,
      totalValue: totalValue._sum.price || 0,
    },
  });
}

export async function POST(req: Request) {
  if (!(await checkAdmin())) return err("Forbidden", 403);

  try {
    const body = await req.json();
    const { variants, audioLinks, ...bookData } = body;
    const audio = parseAudioLinks(audioLinks);
    if ("error" in audio) return err(audio.error);
    const parsedBook = bookSchema.safeParse(bookData);
    if (!parsedBook.success) return err(parsedBook.error.issues[0].message);

    if (!variants || !Array.isArray(variants) || variants.length === 0) {
      return err("At least one variant is required");
    }

    let slug = parsedBook.data.slug;
    if (!slug) {
      slug = parsedBook.data.title
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9-]/g, "")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
      let counter = 0;
      const baseSlug = slug;
      while (await prisma.book.findUnique({ where: { slug } })) {
        counter++;
        slug = `${baseSlug}-${counter}`;
      }
    } else {
      const existing = await prisma.book.findUnique({ where: { slug } });
      if (existing) return err("A book with this slug already exists");
    }

    const isFeatured = parsedBook.data.featured ?? false;
    const book = await prisma.book.create({
      data: {
        title: parsedBook.data.title,
        author: parsedBook.data.author,
        description: parsedBook.data.description ?? "",
        isbn: parsedBook.data.isbn ?? "",
        pages: parsedBook.data.pages ?? 0,
        categoryId: parsedBook.data.categoryId,
        imageUrl: parsedBook.data.imageUrl ?? "",
        images: parsedBook.data.images ?? "[]",
        featured: isFeatured,
        featuredAt: isFeatured ? new Date() : null,
        published: parsedBook.data.published ?? true,
        slug,
        variants: {
          create: variants.map((v: { format: string; price: number; comparePrice?: number; priceUsd?: number; comparePriceUsd?: number; stock?: number; sku?: string; downloadUrl?: string }) => ({
            format: v.format,
            price: v.price,
            comparePrice: v.comparePrice || 0,
            priceUsd: v.priceUsd || 0,
            comparePriceUsd: v.comparePriceUsd || 0,
            stock: v.stock || 0,
            sku: v.sku || "",
            downloadUrl: v.downloadUrl || "",
          })),
        },
        audioLinks: { create: audio.links },
      },
      include: { variants: true, audioLinks: { orderBy: { sortOrder: "asc" } } },
    });

    if (isFeatured) await enforceMaxFeatured();

    return ok(book, 201);
  } catch (e) {
    console.error(e);
    return err("Something went wrong", 500);
  }
}
