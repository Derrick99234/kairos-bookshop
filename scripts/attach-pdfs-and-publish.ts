/**
 * Attaches softcopy PDFs from a folder to the matching books, moves any WordPress-hosted cover onto
 * Drive, and publishes hidden books once their PDF is attached.
 *
 *   npx tsx scripts/attach-pdfs-and-publish.ts <folder-with-pdfs> [--dry]
 *
 * A PDF matches a book when the book's title (normalised) appears in the file name. Only books whose
 * SOFTCOPY has no PDF yet are considered, so re-running never overwrites an existing file.
 */
import { config } from "dotenv";
import { resolve, join } from "path";
config({ path: resolve(__dirname, "../.env") });

import { readdirSync, readFileSync } from "fs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

// Loaded lazily: static imports run before config() above, and google-drive.ts reads env at load time.
type Upload = typeof import("../src/lib/google-drive").uploadToDrive;
let uploadToDrive: Upload;

const folder = process.argv[2];
const dryRun = process.argv.includes("--dry");
if (!folder || folder.startsWith("--")) {
  console.error("Usage: npx tsx scripts/attach-pdfs-and-publish.ts <folder-with-pdfs> [--dry]");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg(new pg.Pool({ connectionString: process.env.DATABASE_URL })) });

const normalise = (s: string) =>
  s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();

async function copyCover(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`cover download failed: HTTP ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  const name = decodeURIComponent(url.split("/").pop() || "cover.jpg");
  const { url: driveUrl } = await uploadToDrive(buffer, name, res.headers.get("content-type") || "image/jpeg", process.env.GOOGLE_DRIVE_COVER_FOLDER_ID);
  return driveUrl;
}

async function main() {
  console.log(dryRun ? "DRY RUN: nothing will be written.\n" : "Writing changes.\n");
  ({ uploadToDrive } = await import("../src/lib/google-drive"));

  const pdfs = readdirSync(folder).filter((f) => f.toLowerCase().endsWith(".pdf"));
  const candidates = await prisma.bookVariant.findMany({
    where: { format: "SOFTCOPY", downloadUrl: "" },
    include: { book: { select: { id: true, title: true, published: true, imageUrl: true } } },
  });

  // Longest title first, so "THE KEY OF REVIVAL" can't be claimed by a shorter title it contains.
  candidates.sort((a, b) => b.book.title.length - a.book.title.length);

  const plan: { file: string; variant: (typeof candidates)[number] }[] = [];
  const used = new Set<string>();
  for (const file of pdfs) {
    const name = normalise(file.replace(/\.pdf$/i, ""));
    // Prefer a title the file name starts with ("THE KEY OF REVIVAL (Sequel to the Anatomy of Revival)"
    // must not match "THE ANATOMY OF REVIVAL"); fall back to a title found anywhere in the name.
    const free = candidates.filter((v) => !used.has(v.id));
    const variant =
      free.find((v) => name.startsWith(normalise(v.book.title))) ??
      free.find((v) => name.includes(normalise(v.book.title)));
    if (!variant) { console.log(`✗ no book without a PDF matches "${file}"`); continue; }
    used.add(variant.id);
    plan.push({ file, variant });
    const wpCover = variant.book.imageUrl.includes("kairosbookshop.org");
    console.log(`+ "${file}" → ${variant.book.title}${wpCover ? " (+ move cover to Drive)" : ""}${variant.book.published ? "" : " (+ publish)"}`);
  }

  if (dryRun) { console.log(`\nWould attach ${plan.length} PDF(s).`); return; }

  let published = 0;
  for (const { file, variant } of plan) {
    const { book } = variant;
    try {
      const { url } = await uploadToDrive(readFileSync(join(folder, file)), file, "application/pdf", process.env.GOOGLE_DRIVE_PDF_FOLDER_ID);
      await prisma.bookVariant.update({ where: { id: variant.id }, data: { downloadUrl: url } });
      console.log(`✓ PDF attached: ${book.title}`);

      const data: { imageUrl?: string; published?: boolean } = {};
      if (book.imageUrl.includes("kairosbookshop.org")) data.imageUrl = await copyCover(book.imageUrl.split(",")[0].trim());
      if (!book.published) data.published = true;
      if (Object.keys(data).length) {
        await prisma.book.update({ where: { id: book.id }, data });
        if (data.imageUrl) console.log(`  ✓ cover moved to Drive`);
        if (data.published) { console.log(`  ✓ published`); published++; }
      }
    } catch (e) {
      console.log(`✗ ${book.title}: ${e instanceof Error ? e.message : e} (left hidden if it was hidden)`);
    }
  }

  console.log(`\nDone: ${plan.length} PDF(s) processed, ${published} book(s) published.`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
