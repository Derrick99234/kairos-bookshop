/**
 * Finds paid softcopy order items that lost their link to a book format (variantId is null),
 * which breaks the buyer's download. With --fix, relinks each to the book's current variant
 * of the same format.
 *   npx tsx scripts/check-orphaned-downloads.ts [--fix]
 */
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(__dirname, "../.env") });
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  const items = await prisma.orderItem.findMany({
    where: { format: { not: "HARDCOPY" }, variantId: null, order: { paymentStatus: "PAID" } },
    select: { id: true, title: true, bookId: true, format: true, order: { select: { orderNumber: true, createdAt: true } } },
  });
  console.log(`Paid softcopy items with a broken download link: ${items.length}`);
  for (const i of items.slice(0, 30)) console.log(`  #${i.order.orderNumber}  ${i.order.createdAt.toISOString().slice(0, 10)}  ${i.title}`);
  if (!process.argv.includes("--fix")) return;

  let fixed = 0;
  for (const i of items) {
    const variant = await prisma.bookVariant.findFirst({ where: { bookId: i.bookId, format: i.format }, select: { id: true, downloadUrl: true } });
    if (!variant?.downloadUrl) { console.log(`  ✗ #${i.order.orderNumber}: the book has no ${i.format} file to link to`); continue; }
    await prisma.orderItem.update({ where: { id: i.id }, data: { variantId: variant.id } });
    fixed++;
  }
  console.log(`Relinked ${fixed} of ${items.length}.`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); await pool.end(); });
