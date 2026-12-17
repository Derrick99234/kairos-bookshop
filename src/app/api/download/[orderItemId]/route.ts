import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { fileResponse, resolveStoredUrl } from "@/lib/storage";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ orderItemId: string }> },
) {
  const session = await auth();

  const { orderItemId } = await params;

  const orderItem = await prisma.orderItem.findUnique({
    where: { id: orderItemId },
    include: {
      order: { select: { userId: true, email: true } },
      variant: { select: { downloadUrl: true } },
    },
  });

  if (!orderItem) {
    return NextResponse.json({ error: "Order item not found" }, { status: 404 });
  }

  if (!session?.user?.id) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const loginUrl = new URL("/signin", appUrl);
    loginUrl.searchParams.set("callbackUrl", req.nextUrl.pathname); // relative, so the sign-in page accepts it
    return NextResponse.redirect(loginUrl, 307);
  }

  const isOwner = orderItem.order.userId === session.user.id;
  const isEmailMatch = orderItem.order.email === session.user.email;
  if (!isOwner && !isEmailMatch) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (orderItem.fulfillmentStatus !== "DOWNLOADABLE") {
    return NextResponse.json({ error: "Not available for download" }, { status: 403 });
  }

  // If the item lost its link to a format (e.g. the format was replaced), use the book's current file for the same format.
  let downloadUrl = orderItem.variant?.downloadUrl;
  if (!downloadUrl) {
    const current = await prisma.bookVariant.findFirst({
      where: { bookId: orderItem.bookId, format: orderItem.format },
      select: { downloadUrl: true },
    });
    downloadUrl = current?.downloadUrl;
  }
  if (!downloadUrl) {
    return NextResponse.json({ error: "Download not available" }, { status: 404 });
  }

  // Files on our own disk are sent directly, so the buyer never sees an address they could share.
  if (downloadUrl.startsWith("/files/")) {
    const file = resolveStoredUrl(downloadUrl);
    if (!file) return NextResponse.json({ error: "Download not available" }, { status: 404 });
    const ext = downloadUrl.slice(downloadUrl.lastIndexOf("."));
    const safeTitle = orderItem.title.replace(/[\\/:*?"<>|]+/g, "").trim() || "book";
    return fileResponse(file, `${safeTitle}${ext}`);
  }

  // Older files still stored elsewhere (e.g. Google Drive) until they are moved.
  return NextResponse.redirect(downloadUrl, 307);
}
