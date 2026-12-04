/**
 * Finds blog posts whose title or summary still contain HTML entities from WordPress
 * (e.g. "Don&#8217;t") and, with --fix, saves the decoded text ("Don’t").
 *   npx tsx scripts/fix-blog-text.ts [--fix]
 */
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(__dirname, "../.env") });
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import * as cheerio from "cheerio";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const ENTITY = /&(#\d+|#x[0-9a-f]+|[a-z]+);/i;
const decode = (s: string) => cheerio.load(`<div>${s}</div>`)("div").text().replace(/\s+/g, " ").trim();

async function main() {
  const fix = process.argv.includes("--fix");
  const posts = await prisma.blogPost.findMany({ select: { id: true, slug: true, title: true, excerpt: true } });
  const bad = posts.filter((p) => ENTITY.test(p.title) || ENTITY.test(p.excerpt));
  console.log(`${posts.length} posts, ${bad.length} with encoded characters in the title or summary.`);
  for (const p of bad) {
    const title = decode(p.title);
    const excerpt = decode(p.excerpt);
    console.log(`  ${p.slug}${title !== p.title ? `\n    title: ${title}` : ""}`);
    if (fix) await prisma.blogPost.update({ where: { id: p.id }, data: { title, excerpt } });
  }
  console.log(fix ? `Fixed ${bad.length}.` : "Nothing changed. Run with --fix to save the decoded text.");
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); await pool.end(); });
