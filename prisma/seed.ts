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

  // prod_crm の商品（ボトル種類）を取り込む。1回だけ実行（以降は管理画面での編集を上書きしない）
  const done = await prisma.parameterList.findUnique({ where: { category: "__crm_import_v1" } });
  if (!done) {
    type CrmProduct = { name: string; image?: string; led?: string; alcohol?: string; volume?: string; origin?: string; taste?: string; description?: string; varieties: { name: string; description: string }[]; priceRanges: { minQuantity: number; maxQuantity: number | null; price: number }[]; sortId: number };
    const crm = JSON.parse(fs.readFileSync(path.join(__dirname, "crm-products.json"), "utf8")) as CrmProduct[];
    // 表記ゆれの既存商品名を CRM の名前に合わせる
    await prisma.product.updateMany({ where: { name: "金箔ﾏﾝｽﾞｺﾞｰﾙﾄﾞ" }, data: { name: "金箔マンズゴールド" } });
    for (const c of crm) {
      const data = { name: c.name, image: c.image ?? "", led: c.led ?? "", alcohol: c.alcohol ?? "", volume: c.volume ?? "", origin: c.origin ?? "", taste: c.taste ?? null, description: c.description ?? null, sortId: c.sortId };
      const ex = await prisma.product.findFirst({ where: { name: c.name } });
      const nested = { varieties: { deleteMany: {}, create: c.varieties }, priceRanges: { deleteMany: {}, create: c.priceRanges } };
      if (ex) await prisma.product.update({ where: { id: ex.id }, data: { ...data, ...nested } });
      else await prisma.product.create({ data: { ...data, varieties: { create: c.varieties }, priceRanges: { create: c.priceRanges } } });
    }
    await prisma.parameterList.create({ data: { category: "__crm_import_v1", values: [] } });
    console.log(`imported crm products: ${crm.length}`);
  }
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
