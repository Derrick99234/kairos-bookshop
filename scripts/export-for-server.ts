/**
 * Makes the files that put the shop's data on the new server without any database connection to it:
 *
 *   deploy/2-data.sql     every row from the old Supabase database, as MySQL INSERTs for phpMyAdmin
 *   deploy/uploads/       every file the data links to on Google Drive, downloaded
 *                         (and the links in 2-data.sql changed to their new /files/... addresses)
 *
 *   npx tsx scripts/export-for-server.ts
 *
 * Needs SOURCE_DATABASE_URL (Supabase, postgresql://...) in .env, and the GOOGLE_DRIVE_* login
 * if the Drive files are not public. Nothing in Supabase or on Drive is changed.
 * Safe to run again: files already downloaded are downloaded again and overwritten.
 */
import { config } from "dotenv";
import { resolve, join } from "path";
config({ path: resolve(__dirname, "../.env") });
const DEPLOY = resolve(__dirname, "../deploy");
process.env.UPLOAD_DIR = join(DEPLOY, "uploads"); // the downloads go here, not into ./uploads

import { mkdirSync, createWriteStream } from "fs";
import pg from "pg";
import { Prisma } from "@prisma/client";
import { createDriveMover, hasDriveLogin } from "./lib/drive-files";
import type { UploadKind } from "../src/lib/storage";

// Prisma stored dates in PostgreSQL as "timestamp without time zone" holding UTC; read them as UTC.
pg.types.setTypeParser(1114, (v: string) => new Date(v.replace(" ", "T") + "Z"));

// Parents before children (foreign keys are also switched off during the import).
const MODELS = [
  "User", "Account", "Session", "VerificationToken", "Address", "Category", "Book", "BookAudioLink",
  "BookVariant", "Review", "Order", "OrderItem", "Cart", "CartItem", "WishlistItem", "BlogPost",
  "ContactInquiry", "NewsletterSubscriber", "StoreSetting",
] as const;

// Columns that may hold Google Drive links, and the upload folder their files belong in.
const DRIVE_COLUMNS: Record<string, Record<string, UploadKind>> = {
  Category: { imageUrl: "cover" },
  Book: { imageUrl: "cover", images: "cover" },
  BookVariant: { downloadUrl: "pdf" },
  BlogPost: { imageUrl: "blog", content: "blog" },
  StoreSetting: { value: "cover" },
};

const BATCH = 50; // rows per INSERT: keeps long blog posts under the server's packet size limit

function sqlValue(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "1" : "0";
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (v instanceof Date) return `'${v.toISOString().replace("T", " ").replace("Z", "")}'`;
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return "'" + s.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\0/g, "\\0").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\x1a/g, "\\Z") + "'";
}

async function main() {
  if (!process.env.SOURCE_DATABASE_URL?.startsWith("postgres")) throw new Error("Set SOURCE_DATABASE_URL to the Supabase postgresql:// address in .env");
  mkdirSync(DEPLOY, { recursive: true });

  console.log(`Google Drive login: ${hasDriveLogin() ? "yes" : "no, using public links"}\n`);
  const source = new pg.Pool({ connectionString: process.env.SOURCE_DATABASE_URL });
  const mover = createDriveMover({ apply: true });

  const out = createWriteStream(join(DEPLOY, "2-data.sql"), "utf8");
  out.write(`-- Kairos Bookshop data, exported ${new Date().toISOString()}.\n-- Import into the empty tables made by 1-tables.sql.\nSET NAMES utf8mb4;\nSET time_zone = '+00:00';\nSET FOREIGN_KEY_CHECKS = 0;\n\n`);

  try {
    for (const model of MODELS) {
      const fields = Prisma.dmmf.datamodel.models.find((m) => m.name === model)!.fields.filter((f) => f.kind === "scalar" || f.kind === "enum").map((f) => f.name);
      const { rows } = await source.query(`SELECT * FROM "${model}"`);
      const cols = rows.length ? fields.filter((f) => f in rows[0]) : [];
      const missing = rows.length ? fields.filter((f) => !(f in rows[0])) : [];
      if (missing.length) console.warn(`  ${model}: Supabase has no column ${missing.join(", ")}; the default value is used`);

      for (const row of rows) {
        for (const [col, kind] of Object.entries(DRIVE_COLUMNS[model] || {})) {
          if (typeof row[col] === "string" && row[col].includes("google")) {
            row[col] = await mover.moveLinksIn(row[col], kind, `${model} ${row.title || row.name || row.key || row.id} ${col}`);
          }
        }
      }

      out.write(`-- ${model}: ${rows.length} rows\n`);
      for (let i = 0; i < rows.length; i += BATCH) {
        const values = rows.slice(i, i + BATCH).map((r) => "(" + cols.map((c) => sqlValue(r[c])).join(",") + ")");
        out.write(`INSERT IGNORE INTO \`${model}\` (${cols.map((c) => `\`${c}\``).join(",")}) VALUES\n${values.join(",\n")};\n`);
      }
      out.write("\n");
      console.log(`${model.padEnd(22)} ${String(rows.length).padStart(6)} rows`);
    }
    out.write("SET FOREIGN_KEY_CHECKS = 1;\n");
  } finally {
    await new Promise((r) => out.end(r));
    await source.end();
  }

  mover.report();
  console.log(`\nWritten: ${join(DEPLOY, "2-data.sql")}\nFiles:   ${join(DEPLOY, "uploads")}`);
  if (mover.failed.length) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
