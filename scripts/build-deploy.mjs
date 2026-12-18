/**
 * Builds everything to upload to the server (DirectAdmin, no Node.js needed there):
 *
 *   npm run deploy
 *
 *   deploy/kairos-site.zip   unzip into public_html of the shop's domain (the site + the PHP API in api/)
 *   deploy/1-tables.sql      first time only: import in phpMyAdmin to create the empty tables
 *   deploy/uploads.zip       only when deploy/uploads exists (made by export-for-server.ts):
 *                            unzip into the upload folder set as upload_dir in api/lib/config.php
 *
 * The zip never contains api/lib/config.php (it holds the passwords): create it once on the
 * server from api/lib/config.sample.php. Re-uploading the zip later leaves it alone.
 */
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, copyFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "out");
const deploy = join(root, "deploy");
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: "inherit" });

// Windows' own tar.exe writes real .zip files; elsewhere use zip.
function makeZip(zipPath, fromDir) {
  rmSync(zipPath, { force: true });
  if (process.platform === "win32") run(`"${process.env.SystemRoot}\\System32\\tar.exe" -a -c -f "${zipPath}" *`, fromDir);
  else run(`zip -qr "${zipPath}" .`, fromDir);
}

console.log("1/4 Building the site...");
rmSync(join(root, ".next"), { recursive: true, force: true });
rmSync(out, { recursive: true, force: true });
run("npm run build");

console.log("\n2/4 Adding the PHP API...");
cpSync(join(root, "php", "api"), join(out, "api"), {
  recursive: true,
  filter: (src) => !src.endsWith(`${sep}lib${sep}config.php`),
});
if (existsSync(join(out, "api", "lib", "config.php"))) throw new Error("config.php must not be in the zip");

console.log("\n3/4 Zipping...");
mkdirSync(deploy, { recursive: true });
makeZip(join(deploy, "kairos-site.zip"), out);
copyFileSync(join(root, "prisma", "migrations", "20261217000000_init_mysql", "migration.sql"), join(deploy, "1-tables.sql"));

console.log("\n4/4 Uploads...");
if (existsSync(join(deploy, "uploads"))) {
  makeZip(join(deploy, "uploads.zip"), join(deploy, "uploads"));
  console.log("deploy/uploads.zip made from deploy/uploads");
} else {
  console.log("No deploy/uploads folder (run: npx tsx scripts/export-for-server.ts), so no uploads.zip");
}

console.log(`\nDone. Files to upload are in ${deploy}`);
