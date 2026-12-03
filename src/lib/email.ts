import nodemailer from "nodemailer";
import { prisma } from "./prisma";

async function getTransporter() {
  const settings = await prisma.storeSetting.findMany({
    where: { key: { in: ["smtpHost", "smtpPort", "smtpUser", "smtpPass", "smtpFrom"] } },
  });

  const map: Record<string, string> = {};
  settings.forEach((s) => { map[s.key] = s.value; });

  const host = map.smtpHost || process.env.SMTP_HOST || "";
  const port = parseInt(map.smtpPort || process.env.SMTP_PORT || "587", 10);
  const user = map.smtpUser || process.env.SMTP_USER || "";
  const pass = map.smtpPass || process.env.SMTP_PASS || "";
  const from = map.smtpFrom || process.env.SMTP_FROM || "noreply@kairosbookshop.org";

  if (!host || !user || !pass) return null;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return { transporter, from };
}

export async function sendPasswordResetEmail(to: string, token: string) {
  const t = await getTransporter();
  if (!t) return;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const resetUrl = `${appUrl}/reset-password?token=${token}`;
  await t.transporter.sendMail({
    from: t.from,
    to,
    subject: "Reset your password",
    html: `<p>Click <a href="${resetUrl}">here</a> to reset your password.</p>`,
  });
}

export async function sendOrderConfirmation(to: string, orderNumber: string) {
  const t = await getTransporter();
  if (!t) return;

  const order = await prisma.order.findFirst({
    where: { orderNumber },
    include: { items: true },
  });

  const books = order
    ? await prisma.book.findMany({
        where: { id: { in: order.items.map((i) => i.bookId) } },
        select: { id: true, slug: true },
      })
    : [];
  const bookMap = new Map(books.map((b) => [b.id, b.slug]));

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  if (!order) {
    await t.transporter.sendMail({
      from: t.from,
      to,
      subject: `Order Confirmed — #${orderNumber}`,
      html: `<p>Your order <strong>#${orderNumber}</strong> has been confirmed.</p>`,
    });
    return;
  }

  const softcopyItems = order.items.filter((i) => i.format !== "HARDCOPY");
  const hardcopyItems = order.items.filter((i) => i.format === "HARDCOPY");

  let softcopyHtml = "";
  if (softcopyItems.length > 0) {
    softcopyHtml = `
      <tr>
        <td style="padding: 0 0 20px 0;">
          <h3 style="margin: 0 0 12px 0; font-size: 16px; color: #1e293b;">📥 Your Digital Books Are Ready</h3>
          <table style="width: 100%; border-collapse: collapse;">
              ${softcopyItems.map((item) => `
              <tr>
                <td style="padding: 10px 14px; background: #f8fafc; border-radius: 8px; margin-bottom: 8px; display: block;">
                  <table style="width: 100%;">
                    <tr>
                      <td style="font-size: 14px; color: #1e293b; font-weight: 600;">${item.title}</td>
                      <td style="text-align: right; width: 120px;">
                        <a href="${appUrl}/api/download/${item.id}" style="display: inline-block; background: #E03636; color: #ffffff; padding: 8px 20px; border-radius: 6px; text-decoration: none; font-size: 13px; font-weight: 600;">Download</a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            `).join("")}
          </table>
        </td>
      </tr>`;
  }

  let hardcopyHtml = "";
  if (hardcopyItems.length > 0) {
    hardcopyHtml = `
      <tr>
        <td style="padding: 0 0 20px 0;">
          <h3 style="margin: 0 0 12px 0; font-size: 16px; color: #1e293b;">📦 Physical Books — Shipping Soon</h3>
          <table style="width: 100%; border-collapse: collapse;">
            ${hardcopyItems.map((item) => `
              <tr>
                <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; color: #475569;">
                  ${item.title} × ${item.quantity}
                </td>
                <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; color: #475569; text-align: right;">
                  ₦${(item.price * item.quantity).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </tr>
            `).join("")}
          </table>
        </td>
      </tr>`;
  }

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin: 0; padding: 0; background: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table style="width: 100%; max-width: 600px; margin: 0 auto; padding: 40px 20px;">
    <tr>
      <td style="background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <table style="width: 100%;">
          <tr>
            <td style="background: #E03636; padding: 30px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 24px;">Order Confirmed ✓</h1>
              <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0 0; font-size: 14px;">#${orderNumber}</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 30px;">
              <p style="font-size: 16px; color: #1e293b; margin: 0 0 20px 0;">Thank you for your order! Your payment has been received successfully.</p>

              ${softcopyHtml}
              ${hardcopyHtml}

              <table style="width: 100%; border-top: 2px solid #e2e8f0; padding-top: 16px;">
                <tr>
                  <td style="font-size: 14px; color: #64748b;">Subtotal</td>
                  <td style="text-align: right; font-size: 14px; color: #1e293b;">₦${order.subtotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
                ${order.shipping > 0 ? `
                <tr>
                  <td style="font-size: 14px; color: #64748b;">Shipping</td>
                  <td style="text-align: right; font-size: 14px; color: #1e293b;">₦${order.shipping.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>` : ""}
                <tr>
                  <td style="font-size: 18px; font-weight: 700; color: #1e293b; padding-top: 8px;">Total</td>
                  <td style="text-align: right; font-size: 18px; font-weight: 700; color: #E03636; padding-top: 8px;">₦${order.total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px 30px; background: #f8fafc; text-align: center; border-top: 1px solid #e2e8f0;">
              <p style="font-size: 13px; color: #94a3b8; margin: 0;">
                Kairos Bookshop &mdash; Gospel Pillars Ministry<br>
                <a href="${appUrl}" style="color: #E03636; text-decoration: none;">${appUrl}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  await t.transporter.sendMail({
    from: t.from,
    to,
    subject: `Order Confirmed — #${orderNumber}`,
    html,
  });
}

/* ---------- Admin-triggered emails ---------- */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const appUrl = () => process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

/** Simple branded wrapper shared by the admin-triggered emails. `body` must already be safe HTML. */
function layout(heading: string, body: string) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f8f7fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1a1830">
<table style="width:100%;max-width:600px;margin:0 auto;padding:32px 16px"><tr><td style="background:#ffffff;border:1px solid #e4e1f0;border-radius:16px;padding:32px">
<p style="margin:0 0 20px;font-weight:800;font-size:20px;line-height:0.9"><span style="color:#b7141e;font-style:italic">KAIROS</span><br><span style="color:#311fa4;font-size:10px;letter-spacing:0.21em">BOOKSHOP</span></p>
<h1 style="margin:0 0 16px;font-size:22px;color:#1a1830">${esc(heading)}</h1>
${body}
<p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #e4e1f0;font-size:13px;color:#5f5b78">Kairos Bookshop · <a href="${appUrl()}" style="color:#311fa4">${appUrl().replace(/^https?:\/\//, "")}</a></p>
</td></tr></table></body></html>`;
}

/** True when an SMTP server is configured, so admin screens can say whether emails will go out. */
export async function emailConfigured() {
  return (await getTransporter()) !== null;
}

/** Tells the customer their printed books are on the way. Returns false if email isn't set up. */
export async function sendShippingUpdate(to: string, name: string, orderNumber: string, titles: string[], trackingNumber: string) {
  const t = await getTransporter();
  if (!t) return false;
  const list = titles.map((x) => `<li style="margin:4px 0">${esc(x)}</li>`).join("");
  const tracking = trackingNumber
    ? `<p style="margin:16px 0 0;font-size:15px">Tracking number: <strong>${esc(trackingNumber)}</strong></p>`
    : "";
  await t.transporter.sendMail({
    from: t.from,
    to,
    subject: `Your books are on the way — #${orderNumber}`,
    html: layout("Your books are on the way", `
<p style="margin:0;font-size:15px;line-height:1.6">Hi ${esc(name || "there")}, your printed copy from order <strong>#${esc(orderNumber)}</strong> has been shipped.</p>
<ul style="margin:12px 0 0;padding-left:20px;font-size:15px">${list}</ul>${tracking}
<p style="margin:20px 0 0"><a href="${appUrl()}/account/orders" style="display:inline-block;background:#311fa4;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">View your order</a></p>`),
  });
  return true;
}

/** Emails a fresh download link for every softcopy the customer owns. */
export async function sendDownloadLinks(to: string, name: string, items: { id: string; title: string }[]) {
  const t = await getTransporter();
  if (!t) return false;
  const rows = items.map((i) => `<tr><td style="padding:10px 0;border-bottom:1px solid #efedf6;font-size:15px">${esc(i.title)}</td>
<td style="padding:10px 0;border-bottom:1px solid #efedf6;text-align:right"><a href="${appUrl()}/api/download/${i.id}" style="color:#311fa4;font-weight:600;text-decoration:none">Download</a></td></tr>`).join("");
  await t.transporter.sendMail({
    from: t.from,
    to,
    subject: "Your Kairos Bookshop downloads",
    html: layout("Your books, ready to download", `
<p style="margin:0;font-size:15px;line-height:1.6">Hi ${esc(name || "there")}, here are the softcopies in your library. Sign in with this email address to download them.</p>
<table style="width:100%;border-collapse:collapse;margin-top:16px">${rows}</table>
<p style="margin:20px 0 0;font-size:14px;color:#5f5b78">You can also find them any time under My account → Library.</p>`),
  });
  return true;
}

/** Sends the admin's reply to a contact-form message. */
export async function sendContactReply(to: string, name: string, reply: string, originalMessage: string) {
  const t = await getTransporter();
  if (!t) return false;
  const paragraphs = esc(reply).split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6">${p.replace(/\n/g, "<br>")}</p>`).join("");
  await t.transporter.sendMail({
    from: t.from,
    to,
    replyTo: t.from,
    subject: "Re: your message to Kairos Bookshop",
    html: layout(`Hi ${name || "there"},`, `${paragraphs}
<p style="margin:20px 0 0;padding:12px 14px;background:#f8f7fc;border-radius:10px;font-size:13.5px;color:#5f5b78;line-height:1.5"><strong>Your message:</strong><br>${esc(originalMessage).replace(/\n/g, "<br>")}</p>`),
  });
  return true;
}

/** Sends a short test email so the admin can check the mail settings. Throws the SMTP error if it fails. */
export async function sendTestEmail(to: string) {
  const t = await getTransporter();
  if (!t) throw new Error("Add the mail server, username and password first.");
  await t.transporter.sendMail({
    from: t.from,
    to,
    subject: "Test email from Kairos Bookshop",
    html: layout("Email is working", `<p style="margin:0;font-size:15px;line-height:1.6">This test came from your bookshop's admin settings. Order receipts, download links and shipping updates will be sent the same way.</p>`),
  });
}
