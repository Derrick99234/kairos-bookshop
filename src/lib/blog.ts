export interface BlogPost {
  id: string; title: string; slug: string; excerpt: string;
  content: string; author: string; category: string; imageUrl: string;
  createdAt: string;
}

/** Strip tags and decode the HTML entities WordPress leaves in imported titles/excerpts. */
export function decodeText(s: string) {
  return (s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function readMins(p: Pick<BlogPost, "content" | "excerpt">) {
  const words = decodeText(p.content || p.excerpt).split(" ").length;
  return Math.max(2, Math.round(words / 220));
}

export function sanitizeHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, "")
    .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, "")
    .replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, "")
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son\w+\s*=\s*'[^']*'/gi, "")
    .replace(/\son\w+\s*=\s*[^\s>]+/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
}

/** Imported posts often open with the same image as the post's cover; drop it so it isn't shown twice. */
export function withoutLeadImage(html: string) {
  return html.replace(/^([\s\S]{0,1500}?)<figure[^>]*>[\s\S]*?<\/figure>/i, "$1");
}

export const postDate = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
