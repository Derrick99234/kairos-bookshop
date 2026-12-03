/** Decodes the HTML entities WordPress left in imported titles and excerpts (&#8217; → ’). */
export function decodeEntities(s: string) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** Blog categories already used on the site. */
export const BLOG_CATEGORIES = ["Articles", "Book Review", "Prayer", "Faith", "Prophetic", "Spiritual Growth", "General"];
