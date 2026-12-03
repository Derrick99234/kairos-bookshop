import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { bookSchema } from "@/lib/validations";
import { parseAudioLinks } from "@/lib/audiobook";
import { enforceMaxFeatured, parseVariants, publishProblem, saveVariants, uniqueBookSlug } from "@/lib/admin-books";
import { ok, err } from "@/lib/utils";
import type { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";

const MISSING_PDF: Prisma.BookWhereInput = { variants: { some: { format: "SOFTCOPY", downloadUrl: "" } } };

const TAB_WHERE: Record<string, Prisma.BookWhereInput> = {
  all: {},
  attention: { published: true, ...MISSING_PDF },
  live: { published: true },
  hidden: { published: false },
};

/**
 * Books for the admin list.
 * ?tab=all|attention|live|hidden &search= &category= &format=soft|printed|audio &sort=newest|best|title &page=
 */
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return err("Forbidden", 403);

  const sp = new URL(req.url).searchParams;
  const tab = TAB_WHERE[sp.get("tab") || "all"] ? sp.get("tab") || "all" : "all";
  const page = Math.max(1, parseInt(sp.get("page") || "1"));
  const limit = Math.min(100, parseInt(sp.get("limit") || "20"));
  const search = (sp.get("search") || "").trim();
  const category = sp.get("category") || "";
  const format = sp.get("format") || "";
  const sort = sp.get("sort") || "newest";

  const and: Prisma.BookWhereInput[] = [TAB_WHERE[tab]];
  if (search) and.push({ OR: [{ title: { contains: search, mode: "insensitive" } }, { author: { contains: search, mode: "insensitive" } }] });
  if (category) and.push({ categoryId: category });
  if (format === "soft") and.push({ variants: { some: { format: "SOFTCOPY" } } });
  if (format === "printed") and.push({ variants: { some: { format: "HARDCOPY" } } });
  if (format === "audio") and.push({ audioLinks: { some: {} } });
  const where: Prisma.BookWhereInput = { AND: and };

  const orderBy: Prisma.BookOrderByWithRelationInput =
    sort === "best" ? { orderItems: { _count: "desc" } } : sort === "title" ? { title: "asc" } : { createdAt: "desc" };

  const [books, total, all, attention, live, hidden] = await Promise.all([
    prisma.book.findMany({
      where, orderBy, skip: (page - 1) * limit, take: limit,
      select: {
        id: true, title: true, slug: true, imageUrl: true, published: true, featured: true, createdAt: true,
        category: { select: { id: true, name: true } },
        variants: { select: { format: true, price: true, comparePrice: true, stock: true, downloadUrl: true } },
        _count: { select: { audioLinks: true, orderItems: true } },
      },
    }),
    prisma.book.count({ where }),
    prisma.book.count(),
    prisma.book.count({ where: TAB_WHERE.attention }),
    prisma.book.count({ where: TAB_WHERE.live }),
    prisma.book.count({ where: TAB_WHERE.hidden }),
  ]);

  return ok({
    // Never send PDF links to the list; just whether one exists.
    books: books.map((b) => ({ ...b, variants: b.variants.map(({ downloadUrl, ...v }) => ({ ...v, hasFile: !!downloadUrl })) })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    counts: { all, attention, live, hidden },
  });
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return err("Forbidden", 403);

  try {
    const { variants: rawVariants, audioLinks, ...bookData } = await req.json();
    const parsed = bookSchema.safeParse(bookData);
    if (!parsed.success) return err(parsed.error.issues[0].message);
    const v = parseVariants(rawVariants);
    if ("error" in v) return err(v.error);
    const audio = parseAudioLinks(audioLinks);
    if ("error" in audio) return err(audio.error);

    const published = parsed.data.published ?? false;
    const problem = publishProblem(v.variants);
    if (published && problem) return err(problem);

    const featured = parsed.data.featured ?? false;
    const book = await prisma.book.create({
      data: {
        title: parsed.data.title,
        author: parsed.data.author,
        description: parsed.data.description ?? "",
        isbn: parsed.data.isbn ?? "",
        pages: parsed.data.pages ?? 0,
        categoryId: parsed.data.categoryId,
        imageUrl: parsed.data.imageUrl ?? "",
        images: parsed.data.images ?? "[]",
        featured,
        featuredAt: featured ? new Date() : null,
        published,
        slug: parsed.data.slug || (await uniqueBookSlug(parsed.data.title)),
        audioLinks: { create: audio.links },
      },
    });
    await saveVariants(book.id, v.variants);
    if (featured) await enforceMaxFeatured();

    return ok(book, 201);
  } catch (e) {
    console.error(e);
    return err("Something went wrong", 500);
  }
}
