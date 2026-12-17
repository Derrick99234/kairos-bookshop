/**
 * Lists admin accounts and how each one signs in (read-only). Never prints password hashes.
 *   npx tsx scripts/list-admins.ts
 */
import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(__dirname, "../.env") });
import { createPrismaClient } from "../src/lib/db";
import bcrypt from "bcryptjs";

const prisma = createPrismaClient();

async function main() {
  const admins = await prisma.user.findMany({ where: { role: "ADMIN" } });
  console.log(`Admin accounts: ${admins.length}`);
  for (const u of admins as Array<Record<string, unknown>>) {
    const hasPassword = typeof u.password === "string" && u.password.length > 0;
    console.log(`- ${u.email}  name="${u.name ?? ""}"  password login: ${hasPassword ? "yes" : "no (Google only)"}`);
    // Warn if the account still uses the old seed script's default password.
    if (hasPassword && (await bcrypt.compare("admin123", u.password as string))) {
      console.log(`  ⚠ still uses the old seed default password — change it`);
    }
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(async () => { await prisma.$disconnect(); });
