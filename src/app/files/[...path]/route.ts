import { requireAdmin } from "@/lib/admin-auth";
import { fileResponse, resolveStoredFile } from "@/lib/storage";

/** Serves uploaded files. Covers, blog images and audio are public; PDFs are for admins (buyers use /api/download). */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const file = resolveStoredFile(path);
  if (!file) return new Response("Not found", { status: 404 });

  if (file.isPrivate && !(await requireAdmin())) return new Response("Forbidden", { status: 403 });

  return fileResponse(file);
}
