import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/utils";

// Public, read-only. Posts are created and edited through the admin-only /api/admin/blog routes.
export async function GET() {
  const posts = await prisma.blogPost.findMany({
    where: { published: true },
    orderBy: { createdAt: "desc" },
  });
  return ok(posts);
}
