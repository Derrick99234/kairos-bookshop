/**
 * Copies every row from the old PostgreSQL database (Supabase) into the new MySQL database.
 *
 *   1. In .env set SOURCE_DATABASE_URL to the Supabase address (postgresql://...)
 *      and DATABASE_URL to the new MySQL address (mysql://...).
 *   2. Create the empty tables:   npx prisma migrate deploy
 *   3. Copy the data:             npx tsx scripts/copy-supabase-to-mysql.ts
 *
 * Nothing is changed in Supabase. Safe to run again: rows already copied are skipped.
 * At the end it compares the row count of every table and lists any that differ.
 */
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(__dirname, "../.env") });

import pg from "pg";
import { Prisma } from "@prisma/client";
import { createPrismaClient } from "../src/lib/db";

// Prisma stores dates in PostgreSQL as "timestamp without time zone" holding UTC. pg would read them
// as local time and shift every date by this computer's time zone, so read them as UTC instead.
pg.types.setTypeParser(1114, (v: string) => new Date(v.replace(" ", "T") + "Z"));

// Parents before children, so every row's links already exist when it is inserted.
const MODELS = [
  "User", "Account", "Session", "VerificationToken", "Address", "Category", "Book", "BookAudioLink",
  "BookVariant", "Review", "Order", "OrderItem", "Cart", "CartItem", "WishlistItem", "BlogPost",
  "ContactInquiry", "NewsletterSubscriber", "StoreSetting",
] as const;

const BATCH = 50; // small batches keep long blog posts under MySQL's packet size limit

const source = new pg.Pool({ connectionString: process.env.SOURCE_DATABASE_URL });
const target = createPrismaClient();

type Delegate = {
  createMany(args: { data: Record<string, unknown>[]; skipDuplicates?: boolean }): Promise<{ count: number }>;
  count(): Promise<number>;
};

async function main() {
  if (!process.env.SOURCE_DATABASE_URL?.startsWith("postgres")) throw new Error("Set SOURCE_DATABASE_URL to the Supabase postgresql:// address in .env");
  if (!process.env.DATABASE_URL?.startsWith("mysql")) throw new Error("Set DATABASE_URL to the new mysql:// address in .env");

  const mismatches: string[] = [];

  for (const model of MODELS) {
    const fields = Prisma.dmmf.datamodel.models.find((m) => m.name === model)!.fields.filter((f) => f.kind === "scalar" || f.kind === "enum").map((f) => f.name);
    const { rows } = await source.query(`SELECT * FROM "${model}"`);

    const missing = rows.length ? fields.filter((f) => !(f in rows[0])) : [];
    if (missing.length) console.warn(`  ${model}: Supabase has no column ${missing.join(", ")}; the default value is used`);

    const data = rows.map((r) => Object.fromEntries(fields.filter((f) => f in r).map((f) => [f, r[f]])));
    const delegate = (target as unknown as Record<string, Delegate>)[model.charAt(0).toLowerCase() + model.slice(1)];

    let inserted = 0;
    for (let i = 0; i < data.length; i += BATCH) {
      inserted += (await delegate.createMany({ data: data.slice(i, i + BATCH), skipDuplicates: true })).count;
    }

    const now = await delegate.count();
    console.log(`${model.padEnd(22)} Supabase ${String(rows.length).padStart(6)}   copied now ${String(inserted).padStart(6)}   MySQL total ${String(now).padStart(6)}`);
    if (now !== rows.length) mismatches.push(`${model}: Supabase ${rows.length}, MySQL ${now}`);
  }

  if (mismatches.length) {
    console.log("\nThese tables do not match. Rows can be skipped when two differ only in upper/lower case in a unique field (e.g. an email):");
    for (const m of mismatches) console.log(`  ${m}`);
    process.exitCode = 1;
  } else {
    console.log("\nAll tables match. Everything is copied.");
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(async () => { await target.$disconnect(); await source.end(); });
