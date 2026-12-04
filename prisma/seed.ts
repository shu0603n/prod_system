import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

type SeedProduct = {
  id: number; name: string; image: string; led: string; alcohol: string; volume: string; origin: string;
  description: string | null; sortId: number | null;
  varieties: { name: string; description: string | null }[];
  priceRanges: { minQuantity: number; maxQuantity: number | null; price: number }[];
};
type SeedOption = { id: number; name: string; price: number; image: string | null; sortId: number | null };

async function main() {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, "seed-data.json"), "utf8")) as {
    products: SeedProduct[];
    options: SeedOption[];
  };

  for (const { varieties, priceRanges, ...p } of data.products) {
    await prisma.product.upsert({
      where: { id: p.id },
      update: {},
      create: { ...p, varieties: { create: varieties }, priceRanges: { create: priceRanges } },
    });
  }
  for (const o of data.options) {
    await prisma.option.upsert({ where: { id: o.id }, update: {}, create: o });
  }
  // 連番（SERIAL）を seed した最大 id に合わせる
  await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"Product"','id'), COALESCE((SELECT MAX(id) FROM "Product"),1))`);
  await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"Option"','id'), COALESCE((SELECT MAX(id) FROM "Option"),1))`);
  // 初期管理者（アカウントが1件も無いときだけ、環境変数 ADMIN_USER / ADMIN_PASSWORD から作成）
  if ((await prisma.adminUser.count()) === 0 && process.env.ADMIN_USER && process.env.ADMIN_PASSWORD) {
    await prisma.adminUser.create({
      data: { username: process.env.ADMIN_USER, passwordHash: await hashPassword(process.env.ADMIN_PASSWORD) },
    });
    console.log(`created admin user: ${process.env.ADMIN_USER}`);
  }
  console.log(`seeded: ${data.products.length} products, ${data.options.length} options`);
}

main().finally(() => prisma.$disconnect());
