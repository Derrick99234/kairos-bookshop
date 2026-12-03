import { prisma } from "./prisma";

export const MAX_FEATURED = 4;

export interface VariantInput {
  format: string;
  price: number;
  comparePrice?: number;
  priceUsd?: number;
  comparePriceUsd?: number;
  stock?: number;
  sku?: string;
  downloadUrl?: string;
}

const FORMATS = ["SOFTCOPY", "HARDCOPY"];

/** Validates the formats sent by the editor. Returns an error message or the cleaned list. */
export function parseVariants(input: unknown): { error: string } | { variants: VariantInput[] } {
  if (!Array.isArray(input) || input.length === 0) return { error: "Turn on at least one format: softcopy or printed copy." };
  const seen = new Set<string>();
  const variants: VariantInput[] = [];
  for (const raw of input as VariantInput[]) {
    const format = String(raw?.format ?? "");
    if (!FORMATS.includes(format)) return { error: `Unknown format "${format}"` };
    if (seen.has(format)) return { error: "Each format can only be added once." };
    seen.add(format);
    const price = Number(raw.price);
    if (!Number.isFinite(price) || price < 0) return { error: `Enter a price for the ${format === "SOFTCOPY" ? "softcopy" : "printed copy"}.` };
    variants.push({
      format,
      price,
      comparePrice: Math.max(0, Number(raw.comparePrice) || 0),
      priceUsd: Math.max(0, Number(raw.priceUsd) || 0),
      comparePriceUsd: Math.max(0, Number(raw.comparePriceUsd) || 0),
      stock: format === "HARDCOPY" ? Math.max(0, Math.floor(Number(raw.stock) || 0)) : 0,
      sku: String(raw.sku ?? "").slice(0, 60),
      downloadUrl: String(raw.downloadUrl ?? ""),
    });
  }
  return { variants };
}

/** A book can only be on the store when its softcopy (if it has one) has a PDF. */
export function publishProblem(variants: { format: string; downloadUrl?: string | null }[]): string | null {
  const soft = variants.find((v) => v.format === "SOFTCOPY");
  if (soft && !soft.downloadUrl) return "Upload the PDF for the softcopy before putting this book on the store.";
  return null;
}

/**
 * Saves formats without breaking past orders: existing formats are updated in place (orders and
 * downloads keep pointing at them); a removed format is deleted only if nobody has ordered it.
 * Returns an error message if a removed format can't be deleted.
 */
export async function saveVariants(bookId: string, variants: VariantInput[]): Promise<string | null> {
  const existing = await prisma.bookVariant.findMany({
    where: { bookId },
    select: { id: true, format: true, _count: { select: { orderItems: true } } },
  });
  const keep = new Set(variants.map((v) => v.format));
  for (const old of existing.filter((e) => !keep.has(e.format))) {
    if (old._count.orderItems > 0) {
      return old.format === "SOFTCOPY"
        ? "The softcopy has past orders, so it can't be removed. Hide the book instead to stop selling it."
        : "The printed copy has past orders, so it can't be removed. Set its stock to 0 to stop selling it.";
    }
  }
  for (const old of existing.filter((e) => !keep.has(e.format))) {
    await prisma.cartItem.deleteMany({ where: { variantId: old.id } });
    await prisma.bookVariant.delete({ where: { id: old.id } });
  }
  for (const v of variants) {
    await prisma.bookVariant.upsert({
      where: { bookId_format: { bookId, format: v.format } },
      update: { price: v.price, comparePrice: v.comparePrice, priceUsd: v.priceUsd, comparePriceUsd: v.comparePriceUsd, stock: v.stock, sku: v.sku, downloadUrl: v.downloadUrl },
      create: { bookId, format: v.format, price: v.price, comparePrice: v.comparePrice ?? 0, priceUsd: v.priceUsd ?? 0, comparePriceUsd: v.comparePriceUsd ?? 0, stock: v.stock ?? 0, sku: v.sku ?? "", downloadUrl: v.downloadUrl ?? "" },
    });
  }
  return null;
}

/** Keeps at most MAX_FEATURED books featured, dropping the oldest picks. */
export async function enforceMaxFeatured() {
  const featured = await prisma.book.findMany({ where: { featured: true }, orderBy: { featuredAt: "desc" }, select: { id: true } });
  if (featured.length > MAX_FEATURED) {
    await prisma.book.updateMany({ where: { id: { in: featured.slice(MAX_FEATURED).map((b) => b.id) } }, data: { featured: false, featuredAt: null } });
  }
}

export async function uniqueBookSlug(title: string, ignoreId?: string) {
  const base = title.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "book";
  let slug = base;
  for (let n = 1; ; n++) {
    const hit = await prisma.book.findUnique({ where: { slug }, select: { id: true } });
    if (!hit || hit.id === ignoreId) return slug;
    slug = `${base}-${n}`;
  }
}
