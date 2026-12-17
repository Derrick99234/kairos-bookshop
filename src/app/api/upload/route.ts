import { requireAdmin } from "@/lib/admin-auth";
import { extensionFor, isUploadKind, newFileName, saveUpload } from "@/lib/storage";
import { ok, err } from "@/lib/utils";
import { NextRequest } from "next/server";

const ALLOWED: Record<string, string> = {
  cover: "an image (JPG, PNG, WebP, GIF or AVIF)",
  blog: "an image (JPG, PNG, WebP, GIF or AVIF)",
  audio: "an audio file (MP3, M4A, AAC, WAV or OGG)",
  pdf: "a PDF",
};

export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return err("Forbidden", 403);

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) return err("No file provided");

    const type = (formData.get("type") as string) || "cover";
    if (!isUploadKind(type)) return err("Unknown upload type");

    const ext = extensionFor(type, file.name, file.type);
    if (!ext) return err(`This file must be ${ALLOWED[type]}.`);

    const url = await saveUpload(Buffer.from(await file.arrayBuffer()), type, newFileName(ext));

    return ok({ url, thumbnailUrl: url });
  } catch (e) {
    console.error("Upload error:", e);
    return err("Upload failed", 500);
  }
}
