/**
 * Downloads files that the database links to on Google Drive into the upload folder (UPLOAD_DIR,
 * default ./uploads) and gives back their new /files/... addresses. Used by
 * move-drive-files-to-disk.ts and export-for-server.ts.
 */
import { google } from "googleapis";
import { extensionFor, saveUpload, type UploadKind } from "../../src/lib/storage";

// Read when first used, after the calling script has loaded .env.
export function hasDriveLogin(): boolean {
  return !!(process.env.GOOGLE_DRIVE_CLIENT_ID && process.env.GOOGLE_DRIVE_CLIENT_SECRET && process.env.GOOGLE_DRIVE_REFRESH_TOKEN);
}

let driveClient: ReturnType<typeof google.drive> | null | undefined;
function getDrive() {
  if (driveClient !== undefined) return driveClient;
  if (!hasDriveLogin()) return (driveClient = null);
  const auth = new google.auth.OAuth2(process.env.GOOGLE_DRIVE_CLIENT_ID, process.env.GOOGLE_DRIVE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN });
  return (driveClient = google.drive({ version: "v3", auth }));
}

// Drive links as they appear in the database, including inside blog post HTML.
const DRIVE_LINK = /https?:\/\/(?:drive\.google\.com|docs\.google\.com|drive\.usercontent\.google\.com|lh3\.googleusercontent\.com\/d)\/[^\s"'<>)]+/g;

function driveId(link: string): string | null {
  const m = link.match(/(?:[?&;]id=|\/file\/d\/|googleusercontent\.com\/d\/)([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : null;
}

async function download(id: string): Promise<{ data: Buffer; name: string; mimeType: string }> {
  const drive = getDrive();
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

/** With apply false nothing is downloaded: it only lists what would move. */
export function createDriveMover({ apply }: { apply: boolean }) {
  const moved = new Map<string, string>(); // "<kind>:<driveId>" -> new address
  const failed: { where: string; link: string; reason: string }[] = [];
  let linksFound = 0;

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
    if (!apply) {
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
    if (!text) return text;
    const links = [...new Set(text.match(DRIVE_LINK) || [])];
    let out = text;
    for (const link of links) {
      const url = await moveLink(link.replace(/&amp;/g, "&"), kind, where);
      if (url !== link.replace(/&amp;/g, "&")) out = out.split(link).join(url);
    }
    return out;
  }

  function report() {
    console.log(`\nDrive links found: ${linksFound} (${moved.size} different files)`);
    if (failed.length) {
      console.log(`\nNOT moved (${failed.length}), these still point to Google Drive:`);
      for (const f of failed) console.log(`  ${f.where}\n    ${f.link}\n    reason: ${f.reason}`);
    } else if (apply) {
      console.log("Every Drive file was downloaded.");
    }
  }

  return { moveLinksIn, report, failed };
}
