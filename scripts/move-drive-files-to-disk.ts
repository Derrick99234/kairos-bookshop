/**
 * Moves every file the database links to on Google Drive onto the server disk (UPLOAD_DIR),
 * and changes the links to the new /files/... addresses.
 *
 *   npx tsx scripts/move-drive-files-to-disk.ts           # dry run: lists what would move, changes nothing
 *   npx tsx scripts/move-drive-files-to-disk.ts --apply   # downloads the files and updates the database
 *
 * Safe to run again: links already on disk are skipped, and a file that fails keeps its Drive link.
 * Needs DATABASE_URL. Uses the GOOGLE_DRIVE_* login when it is set; otherwise downloads the public link.
 */
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(__dirname, "../.env") });

import { createPrismaClient } from "../src/lib/db";
import { uploadRoot } from "../src/lib/storage";
import { createDriveMover, hasDriveLogin } from "./lib/drive-files";

const APPLY = process.argv.includes("--apply");

const prisma = createPrismaClient();
const { moveLinksIn, report, failed } = createDriveMover({ apply: APPLY });
let rowsChanged = 0;

async function main() {
  console.log(APPLY ? "MOVING files to disk" : "DRY RUN: nothing will change (add --apply to move the files)");
  console.log(`Upload folder: ${uploadRoot()}`);
  console.log(`Google Drive login: ${hasDriveLogin() ? "yes" : "no, using public links"}\n`);

  const hasDrive = { contains: "google" };

  for (const c of await prisma.category.findMany({ where: { imageUrl: hasDrive } })) {
    const imageUrl = await moveLinksIn(c.imageUrl, "cover", `category "${c.name}" image`);
    if (APPLY && imageUrl !== c.imageUrl) { await prisma.category.update({ where: { id: c.id }, data: { imageUrl } }); rowsChanged++; }
  }

  for (const b of await prisma.book.findMany({ where: { OR: [{ imageUrl: hasDrive }, { images: hasDrive }] } })) {
    const imageUrl = await moveLinksIn(b.imageUrl, "cover", `book "${b.title}" cover`);
    const images = await moveLinksIn(b.images, "cover", `book "${b.title}" extra images`);
    if (APPLY && (imageUrl !== b.imageUrl || images !== b.images)) { await prisma.book.update({ where: { id: b.id }, data: { imageUrl, images } }); rowsChanged++; }
  }

  for (const v of await prisma.bookVariant.findMany({ where: { downloadUrl: hasDrive }, include: { book: { select: { title: true } } } })) {
    const downloadUrl = await moveLinksIn(v.downloadUrl, "pdf", `book "${v.book.title}" ${v.format} file`);
    if (APPLY && downloadUrl !== v.downloadUrl) { await prisma.bookVariant.update({ where: { id: v.id }, data: { downloadUrl } }); rowsChanged++; }
  }

  for (const p of await prisma.blogPost.findMany({ where: { OR: [{ imageUrl: hasDrive }, { content: hasDrive }] } })) {
    const imageUrl = await moveLinksIn(p.imageUrl, "blog", `blog "${p.title}" cover`);
    const content = await moveLinksIn(p.content, "blog", `blog "${p.title}" text`);
    if (APPLY && (imageUrl !== p.imageUrl || content !== p.content)) { await prisma.blogPost.update({ where: { id: p.id }, data: { imageUrl, content } }); rowsChanged++; }
  }

  for (const s of await prisma.storeSetting.findMany({ where: { value: hasDrive } })) {
    const value = await moveLinksIn(s.value, "cover", `setting "${s.key}"`);
    if (APPLY && value !== s.value) { await prisma.storeSetting.update({ where: { id: s.id }, data: { value } }); rowsChanged++; }
  }

  report();
  if (APPLY) console.log(`Database rows updated: ${rowsChanged}`);
  if (APPLY && !failed.length) console.log("Nothing in the database points to Google Drive any more.");
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(async () => { await prisma.$disconnect(); });
