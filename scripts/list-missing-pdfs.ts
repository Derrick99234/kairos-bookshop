/**
 * Lists every book whose SOFTCOPY has no PDF attached (read-only).
 *   npx tsx scripts/list-missing-pdfs.ts
 */
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(__dirname, "../.env") });
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const prisma = new PrismaClient({ adapter: new PrismaPg(new pg.Pool({ connectionString: process.env.DATABASE_URL })) });

async function main() {
  const variants = await prisma.bookVariant.findMany({
    where: { format: "SOFTCOPY", downloadUrl: "" },
    select: { price: true, book: { select: { title: true, slug: true, published: true } } },
    orderBy: { book: { title: "asc" } },
  });
  const hidden = variants.filter((v) => !v.book.published);
  const live = variants.filter((v) => v.book.published);
  console.log(`Softcopies with no PDF: ${variants.length}\n`);
  console.log(`HIDDEN (${hidden.length}) — waiting for a PDF before publishing:`);
  hidden.forEach((v) => console.log(`  • ${v.book.title}  [${v.book.slug}]  ₦${v.price}`));
  console.log(`\nLIVE (${live.length}) — on sale now, buyers get nothing to download:`);
  live.forEach((v) => console.log(`  • ${v.book.title}  [${v.book.slug}]  ₦${v.price}`));
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
