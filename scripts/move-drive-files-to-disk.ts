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
import { google } from "googleapis";
import { extensionFor, saveUpload, uploadRoot, type UploadKind } from "../src/lib/storage";

const APPLY = process.argv.includes("--apply");

const prisma = createPrismaClient();

const hasDriveLogin = !!(process.env.GOOGLE_DRIVE_CLIENT_ID && process.env.GOOGLE_DRIVE_CLIENT_SECRET && process.env.GOOGLE_DRIVE_REFRESH_TOKEN);
const drive = (() => {
  if (!hasDriveLogin) return null;
  const auth = new google.auth.OAuth2(process.env.GOOGLE_DRIVE_CLIENT_ID, process.env.GOOGLE_DRIVE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN });
  return google.drive({ version: "v3", auth });
})();

// Drive links as they appear in the database, including inside blog post HTML.
const DRIVE_LINK = /https?:\/\/(?:drive\.google\.com|docs\.google\.com|drive\.usercontent\.google\.com|lh3\.googleusercontent\.com\/d)\/[^\s"'<>)]+/g;

function driveId(link: string): string | null {
  const m = link.match(/(?:[?&;]id=|\/file\/d\/|googleusercontent\.com\/d\/)([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : null;
}

async function download(id: string): Promise<{ data: Buffer; name: string; mimeType: string }> {
  if (drive) {
    try {
      const meta = await drive.files.get({ fileId: id, fields: "name,mimeType", supportsAllDrives: true });
      const res = await drive.files.get({ fileId: id, alt: "media", supportsAllDrives: true }, { responseType: "arraybuffer" });
      return { data: Buffer.from(res.data as ArrayBuffer), name: meta.data.name || "", mimeType: meta.data.mimeType || "" };
    } catch (e) {
      console.warn(`    Drive login could not read ${id} (${(e as Error).message}); trying the public link`);
    }
  }
  // confirm=t skips Google's "can't scan large files for viruses" page.
  const res = await fetch(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`);
  const mimeType = (res.headers.get("content-type") || "").split(";")[0];
  if (!res.ok || mimeType === "text/html") throw new Error(`public link returned ${res.status} ${mimeType || ""}`.trim());
  const disposition = res.headers.get("content-disposition") || "";
  const name = decodeURIComponent(disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1] || disposition.match(/filename="([^"]+)"/i)?.[1] || "");
  return { data: Buffer.from(await res.arrayBuffer()), name, mimeType };
}

const moved = new Map<string, string>(); // "<kind>:<driveId>" -> new address
const failed: { where: string; link: string; reason: string }[] = [];
let linksFound = 0;
let rowsChanged = 0;

/** Returns the new address for one Drive link, or the old link when it can't be moved. */
async function moveLink(link: string, kind: UploadKind, where: string): Promise<string> {
  const id = driveId(link);
  if (!id) {
    failed.push({ where, link, reason: "no Drive file id in link" });
    return link;
  }
  linksFound++;
  const key = `${kind}:${id}`;
  if (moved.has(key)) return moved.get(key)!;
  if (!APPLY) {
    console.log(`  would move  ${where}  (${kind}, ${id})`);
    moved.set(key, link);
    return link;
  }
  try {
    const file = await download(id);
    const ext = extensionFor(kind, file.name, file.mimeType);
    if (!ext) throw new Error(`file type not allowed for ${kind}: "${file.name}" ${file.mimeType}`);
    const url = await saveUpload(file.data, kind, `drive-${id}${ext}`);
    console.log(`  moved  ${where}  ->  ${url}  (${Math.round(file.data.length / 1024)} KB)`);
    moved.set(key, url);
    return url;
  } catch (e) {
    failed.push({ where, link, reason: (e as Error).message });
    return link;
  }
}

/** Replaces every Drive link inside a text (a single URL, a JSON list or HTML). */
async function moveLinksIn(text: string, kind: UploadKind, where: string): Promise<string> {
  const links = [...new Set(text.match(DRIVE_LINK) || [])];
  let out = text;
  for (const link of links) {
    const url = await moveLink(link.replace(/&amp;/g, "&"), kind, where);
    if (url !== link.replace(/&amp;/g, "&")) out = out.split(link).join(url);
  }
  return out;
}

async function main() {
  console.log(APPLY ? "MOVING files to disk" : "DRY RUN: nothing will change (add --apply to move the files)");
  console.log(`Upload folder: ${uploadRoot()}`);
  console.log(`Google Drive login: ${hasDriveLogin ? "yes" : "no, using public links"}\n`);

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

  console.log(`\nDrive links found: ${linksFound} (${moved.size} different files)`);
  if (APPLY) console.log(`Database rows updated: ${rowsChanged}`);
  if (failed.length) {
    console.log(`\nNOT moved (${failed.length}), these still point to Google Drive:`);
    for (const f of failed) console.log(`  ${f.where}\n    ${f.link}\n    reason: ${f.reason}`);
  } else if (APPLY) {
    console.log("\nEverything moved. Nothing in the database points to Google Drive any more.");
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(async () => { await prisma.$disconnect(); });
