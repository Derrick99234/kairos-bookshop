import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { sendContactReply } from "@/lib/email";
import { ok, err } from "@/lib/utils";

type Params = { params: Promise<{ id: string }> };

/** Mark a message answered or waiting. Body: { replied: boolean } */
export async function PATCH(req: Request, { params }: Params) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { id } = await params;
  const { replied } = await req.json().catch(() => ({}));
  if (typeof replied !== "boolean") return err("Send replied: true or false");
  const inquiry = await prisma.contactInquiry.update({ where: { id }, data: { replied } }).catch(() => null);
  if (!inquiry) return err("Message not found", 404);
  return ok(inquiry);
}

/** Emails a reply to the sender and marks the message answered. Body: { message: string } */
export async function POST(req: Request, { params }: Params) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { id } = await params;
  const { message } = await req.json().catch(() => ({}));
  if (typeof message !== "string" || !message.trim()) return err("Write a reply first.");
  const inquiry = await prisma.contactInquiry.findUnique({ where: { id } });
  if (!inquiry) return err("Message not found", 404);

  const sent = await sendContactReply(inquiry.email, inquiry.name, message.trim().slice(0, 10000), inquiry.message).catch(() => false);
  if (!sent) return err("Email isn't set up yet. Add your mail server in Settings → Emails to customers, or reply from your own inbox.", 503);
  const updated = await prisma.contactInquiry.update({ where: { id }, data: { replied: true } });
  return ok(updated);
}
