/**
 * Makes deploy/3-admin.sql, which creates the first admin account when imported in phpMyAdmin.
 *
 *   npm run make-admin -- --email info@kairosbookshop.org --name "Kairos Admin"
 *
 * A strong random password is printed once, here in your terminal; the SQL file holds only its
 * bcrypt hash. Note the password, import the file, then delete the file.
 */
import { randomBytes, randomInt } from "crypto";
import { mkdirSync, writeFileSync } from "fs";
import { join, resolve } from "path";
import bcrypt from "bcryptjs";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1]?.trim() : undefined;
};

/** 4 groups of 5 characters, no look-alike letters (0/O, 1/l/I): about 115 bits of randomness. */
function strongPassword() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const group = () => Array.from({ length: 5 }, () => chars[randomInt(chars.length)]).join("");
  return [group(), group(), group(), group()].join("-");
}

const sql = (s: string) => "'" + s.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";

const email = arg("--email")?.toLowerCase();
const name = arg("--name") || "Admin";
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: npm run make-admin -- --email you@example.com --name "Your Name"');
  process.exit(1);
}

const password = strongPassword();
const hash = bcrypt.hashSync(password, 12);
const id = "c" + randomBytes(12).toString("hex"); // same shape as the API's ids

const dir = resolve(__dirname, "../deploy");
mkdirSync(dir, { recursive: true });
const file = join(dir, "3-admin.sql");
writeFileSync(file, `-- First admin account. Import once in phpMyAdmin, then delete this file.
-- If the email already exists, it is made an admin with the new password.
INSERT INTO \`User\` (id, name, email, password, role, createdAt, updatedAt)
VALUES (${sql(id)}, ${sql(name)}, ${sql(email)}, ${sql(hash)}, 'ADMIN', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))
ON DUPLICATE KEY UPDATE password = VALUES(password), role = 'ADMIN', updatedAt = UTC_TIMESTAMP(3);
`);

console.log(`\nWritten: ${file}`);
console.log(`\nAdmin sign-in for ${email}`);
console.log(`Password: ${password}`);
console.log("\nThis password is shown only once. Save it in a password manager; don't send it to anyone.\n");
