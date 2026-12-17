import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(__dirname, "../.env") });
import { createPrismaClient } from "../src/lib/db";

const prisma = createPrismaClient();

async function main() {
  const books = await prisma.book.findMany({ select: { title: true, imageUrl: true } });
  const wp = books.filter((b) => b.imageUrl?.includes("kairosbookshop.org"));
  const drive = books.filter((b) => b.imageUrl?.includes("drive.google.com"));
  const none = books.filter((b) => !b.imageUrl);
  console.log(`WordPress covers remaining: ${wp.length}`);
  console.log(`Drive covers: ${drive.length}`);
  console.log(`No cover: ${none.length}`);
  await prisma.$disconnect();
}
main();
