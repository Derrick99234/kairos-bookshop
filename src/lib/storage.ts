import { createReadStream } from "fs";
import { mkdir, stat, writeFile } from "fs/promises";
import path from "path";
import { Readable } from "stream";

/**
 * Uploaded files live on the server's disk, under UPLOAD_DIR:
 *
 *   public/covers, public/blog, public/audio  -> served to anyone at /files/<folder>/<name>
 *   private/pdf                               -> served only to admins at /files/private/pdf/<name>,
 *                                                and to buyers through /api/download/<orderItemId>
 *
 * The database stores the /files/... address, never the disk path, so UPLOAD_DIR can move.
 */

export type UploadKind = "cover" | "blog" | "audio" | "pdf";

const IMAGE_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
};
const AUDIO_TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
};
const PDF_TYPES: Record<string, string> = { ".pdf": "application/pdf" };

// SVG and HTML are left out on purpose: served from our own domain they could run scripts.
const KINDS: Record<UploadKind, { url: string; disk: string; types: Record<string, string> }> = {
  cover: { url: "covers", disk: "public/covers", types: IMAGE_TYPES },
  blog: { url: "blog", disk: "public/blog", types: IMAGE_TYPES },
  audio: { url: "audio", disk: "public/audio", types: AUDIO_TYPES },
  pdf: { url: "private/pdf", disk: "private/pdf", types: PDF_TYPES },
};

const ALL_TYPES = { ...IMAGE_TYPES, ...AUDIO_TYPES, ...PDF_TYPES };
const MIME_TO_EXT: Record<string, string> = Object.fromEntries(
  Object.entries(ALL_TYPES).reverse().map(([ext, mime]) => [mime, ext]),
);

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export function uploadRoot(): string {
  // turbopackIgnore: uploads are read at run time, so the build must not try to bundle this folder.
  const dir = process.env.UPLOAD_DIR;
  return dir ? path.resolve(/*turbopackIgnore: true*/ dir) : path.join(/*turbopackIgnore: true*/ process.cwd(), "uploads");
}

export function isUploadKind(v: unknown): v is UploadKind {
  return typeof v === "string" && v in KINDS;
}

/** The file extension to save under, from the original name or else the MIME type; null when the kind doesn't allow it. */
export function extensionFor(kind: UploadKind, originalName: string, mimeType: string): string | null {
  const fromName = path.extname(originalName).toLowerCase();
  const ext = fromName in KINDS[kind].types ? fromName : MIME_TO_EXT[mimeType.split(";")[0].trim().toLowerCase()];
  return ext && ext in KINDS[kind].types ? ext : null;
}

export function newFileName(ext: string): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
}

/** Saves a file and returns the address to store in the database. */
export async function saveUpload(buffer: Buffer, kind: UploadKind, fileName: string): Promise<string> {
  if (!SAFE_NAME.test(fileName)) throw new Error(`Unsafe file name: ${fileName}`);
  const dir = path.join(/*turbopackIgnore: true*/ uploadRoot(), KINDS[kind].disk);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, fileName), buffer);
  return `/files/${KINDS[kind].url}/${fileName}`;
}

export interface StoredFile {
  absPath: string;
  isPrivate: boolean;
  contentType: string;
}

/** Maps the parts of a /files/... address to a file on disk, or null when the address isn't a valid upload. */
export function resolveStoredFile(segments: string[]): StoredFile | null {
  const name = segments[segments.length - 1];
  const folder = segments.slice(0, -1).join("/");
  const kind = (Object.keys(KINDS) as UploadKind[]).find((k) => KINDS[k].url === folder);
  if (!kind || !name || !SAFE_NAME.test(name)) return null;

  const contentType = KINDS[kind].types[path.extname(name).toLowerCase()];
  if (!contentType) return null;

  const root = uploadRoot();
  const absPath = path.resolve(/*turbopackIgnore: true*/ root, KINDS[kind].disk, name);
  if (!absPath.startsWith(root + path.sep)) return null;

  return { absPath, isPrivate: kind === "pdf", contentType };
}

/** Same as resolveStoredFile, for a full address such as "/files/private/pdf/123.pdf". */
export function resolveStoredUrl(url: string): StoredFile | null {
  if (!url.startsWith("/files/")) return null;
  return resolveStoredFile(url.slice("/files/".length).split("/"));
}

/** Streams a stored file; with downloadName the browser saves it instead of opening it. */
export async function fileResponse(file: StoredFile, downloadName?: string): Promise<Response> {
  let size: number;
  try {
    const info = await stat(file.absPath);
    if (!info.isFile()) throw new Error("not a file");
    size = info.size;
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const headers = new Headers({
    "Content-Type": file.contentType,
    "Content-Length": String(size),
    "X-Content-Type-Options": "nosniff",
    // Public names never change (each upload gets a new name), so browsers may keep them.
    "Cache-Control": file.isPrivate ? "private, no-store" : "public, max-age=31536000, immutable",
  });
  if (downloadName) {
    const ascii = downloadName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "");
    headers.set("Content-Disposition", `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`);
  }

  const body = Readable.toWeb(createReadStream(file.absPath)) as ReadableStream;
  return new Response(body, { headers });
}
