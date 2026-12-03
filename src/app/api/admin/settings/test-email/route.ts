import { requireAdmin } from "@/lib/admin-auth";
import { sendTestEmail } from "@/lib/email";
import { ok, err } from "@/lib/utils";

/** Sends a test email to the signed-in admin so they can check the mail settings. */
export async function POST() {
  const session = await requireAdmin();
  if (!session?.user?.email) return err("Forbidden", 403);
  try {
    await sendTestEmail(session.user.email);
    return ok({ sentTo: session.user.email });
  } catch (e) {
    return err(e instanceof Error ? `The email didn't send: ${e.message}` : "The email didn't send.", 502);
  }
}
