import { PrismaClient } from "@prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

/**
 * Creates a Prisma client for the MySQL/MariaDB database in DATABASE_URL,
 * e.g. mysql://user:password@localhost:3306/dbname
 *
 * The address is split up here rather than handed to the driver, because the driver only accepts
 * mariadb:// addresses and misreads passwords containing characters such as / or #.
 */
export function createPrismaClient(): PrismaClient {
  // A missing address only fails when a query runs, so `next build` still works without it.
  const url = new URL(process.env.DATABASE_URL || "mysql://localhost:3306/DATABASE_URL_is_not_set");
  if (url.protocol !== "mysql:" && url.protocol !== "mariadb:") {
    throw new Error(`DATABASE_URL must start with mysql:// (got ${url.protocol}//)`);
  }

  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    connectionLimit: Number(url.searchParams.get("connection_limit")) || 5,
  });

  return new PrismaClient({ adapter });
}
