/**
 * Changes the admin account's sign-in email and sets a new random password (printed once, stored hashed).
 *   npx tsx scripts/update-admin.ts --from admin@kairos.com --to info@kairosbookshop.org
 */
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(__dirname, "../.env") });
import { randomInt } from "crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import bcrypt from "bcryptjs";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1]?.trim().toLowerCase() : undefined;
};

/** 4 groups of 5 characters, no look-alike letters (0/O, 1/l/I): about 115 bits of randomness. */
function strongPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const group = () => Array.from({ length: 5 }, () => chars[randomInt(chars.length)]).join("");
  return [group(), group(), group(), group()].join("-");
}

async function main() {
  const from = arg("--from");
  const to = arg("--to");
  if (!from || !to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error("Usage: --from <current admin email> --to <new email>");

  const admin = await prisma.user.findUnique({ where: { email: from }, select: { id: true, role: true } });
  if (!admin || admin.role !== "ADMIN") throw new Error(`No admin account with the email ${from}`);
  const clash = await prisma.user.findUnique({ where: { email: to }, select: { id: true } });
  if (clash && clash.id !== admin.id) throw new Error(`Another account already uses ${to}`);

  const password = strongPassword();
  await prisma.user.update({ where: { id: admin.id }, data: { email: to, password: await bcrypt.hash(password, 12) } });
  console.log(`Admin email: ${to}`);
  console.log(`New password: ${password}`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); await pool.end(); });
