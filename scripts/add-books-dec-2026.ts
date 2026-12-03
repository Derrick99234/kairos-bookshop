/**
 * Adds the 4 books that were new in the WooCommerce export of 3 Dec 2026, and applies 2 title renames.
 *
 *   npx tsx scripts/add-books-dec-2026.ts <path-to-new-books.json> [--dry]
 *
 * The JSON comes from the WooCommerce export: { books: [{ title, slug, category, cover, description }], renames: [{ slug, title }] }.
 * New books are created HIDDEN (published=false) with a ₦3,500 SOFTCOPY variant and no PDF, because the
 * PDFs are protected on the old WordPress site (HTTP 403). Upload each PDF in Admin → Books, then tick
 * "Published". Safe to re-run: books whose slug already exists are skipped. If Drive rejects the upload,
 * the WordPress cover URL is kept; run scripts/import-covers.ts once Drive access works to move it.
 */
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(__dirname, "../.env") });

import { readFileSync } from "fs";
import { Readable } from "stream";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { google } from "googleapis";

type NewBook = { title: string; slug: string; category: string; cover: string; description: string };
type Rename = { slug: string; title: string };

const SOFTCOPY_PRICE_NGN = 3500; // what 61 of the 77 existing softcopies cost
const AUTHOR = "Dr. Isaiah Macwealth";

const dataPath = process.argv[2];
const dryRun = process.argv.includes("--dry");
if (!dataPath || dataPath.startsWith("--")) {
  console.error("Usage: npx tsx scripts/add-books-dec-2026.ts <new-books.json> [--dry]");
  process.exit(1);
}
const { books, renames } = JSON.parse(readFileSync(dataPath, "utf-8")) as { books: NewBook[]; renames: Rename[] };

const prisma = new PrismaClient({ adapter: new PrismaPg(new pg.Pool({ connectionString: process.env.DATABASE_URL })) });

const auth = new google.auth.OAuth2(process.env.GOOGLE_DRIVE_CLIENT_ID, process.env.GOOGLE_DRIVE_CLIENT_SECRET);
auth.setCredentials({ refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN });
const drive = google.drive({ version: "v3", auth });

/** Copies a WordPress cover into the Drive cover folder and returns the thumbnail URL the site uses. */
async function copyCoverToDrive(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`cover download failed: HTTP ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  const mimeType = res.headers.get("content-type") || "image/jpeg";
  const name = decodeURIComponent(url.split("/").pop() || "cover.jpg");

  const file = await drive.files.create({
    requestBody: { name, parents: process.env.GOOGLE_DRIVE_COVER_FOLDER_ID ? [process.env.GOOGLE_DRIVE_COVER_FOLDER_ID] : undefined },
    media: { mimeType, body: Readable.from(buffer) },
    fields: "id",
  });
  const fileId = file.data.id;
  if (!fileId) throw new Error("Drive upload returned no file id");
  await drive.permissions.create({ fileId, requestBody: { type: "anyone", role: "reader" } });
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
}

async function main() {
  console.log(dryRun ? "DRY RUN: nothing will be written.\n" : "Writing changes.\n");

  // Check everything up front so a bad input stops the run before anything is written.
  const categories = await prisma.category.findMany();
  const plan: { book: NewBook; categoryId: string }[] = [];
  let problems = 0;

  for (const book of books) {
    const category = categories.find((c) => c.name.toLowerCase() === book.category.toLowerCase());
    const existing = await prisma.book.findUnique({ where: { slug: book.slug }, select: { id: true } });
    if (!category) { console.log(`✗ ${book.title}: category "${book.category}" not found`); problems++; continue; }
    if (existing) { console.log(`- ${book.title}: already exists (slug ${book.slug}), skipping`); continue; }
    console.log(`+ ${book.title}  → ${category.name}, softcopy ₦${SOFTCOPY_PRICE_NGN}, hidden until PDF is added`);
    plan.push({ book, categoryId: category.id });
  }

  const renamePlan: { id: string; from: string; to: string }[] = [];
  for (const r of renames) {
    const book = await prisma.book.findUnique({ where: { slug: r.slug }, select: { id: true, title: true } });
    if (!book) { console.log(`✗ rename: no book with slug ${r.slug}`); problems++; continue; }
    if (book.title === r.title) { console.log(`- rename: "${r.title}" already has that title`); continue; }
    console.log(`~ "${book.title}"  →  "${r.title}"`);
    renamePlan.push({ id: book.id, from: book.title, to: r.title });
  }

  if (problems) { console.log(`\n${problems} problem(s) found. Nothing written.`); process.exitCode = 1; return; }
  if (dryRun) { console.log(`\nWould add ${plan.length} book(s) and rename ${renamePlan.length}.`); return; }

  for (const { book, categoryId } of plan) {
    // If Drive is unavailable (e.g. expired token), keep the WordPress cover for now.
    // scripts/import-covers.ts later moves any kairosbookshop.org cover onto Drive.
    let imageUrl = book.cover;
    try {
      imageUrl = await copyCoverToDrive(book.cover);
    } catch (e) {
      console.log(`  ! Drive upload failed (${e instanceof Error ? e.message : e}); using the WordPress cover for now`);
    }
    const created = await prisma.book.create({
      data: {
        title: book.title,
        slug: book.slug,
        author: AUTHOR,
        description: book.description,
        categoryId,
        imageUrl,
        published: false,
        variants: { create: { format: "SOFTCOPY", price: SOFTCOPY_PRICE_NGN, stock: 50 } },
      },
    });
    console.log(`✓ added ${created.title} (id ${created.id})`);
  }

  for (const r of renamePlan) {
    await prisma.book.update({ where: { id: r.id }, data: { title: r.to } });
    console.log(`✓ renamed "${r.from}" → "${r.to}"`);
  }

  console.log(`\nDone: added ${plan.length}, renamed ${renamePlan.length}.`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
