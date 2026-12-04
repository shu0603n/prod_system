// ✅ src/pages/api/products.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../lib/prisma";
import seed from "../../../prisma/seed-data.json";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    if (req.method === "GET") {
      // 商品とオプションを両方取得
      const [products, options] = await Promise.all([
        prisma.product.findMany({
          include: {
            varieties: true,
            priceRanges: true,
          },
          orderBy: { sortId: "asc" },
        }),
        prisma.option.findMany({
          orderBy: { sortId: "asc" },
        }),
      ]);

      // 両方まとめて返す
      return res.status(200).json({ products, options });
    }

    res.setHeader("Allow", ["GET"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  } catch (error) {
    // DB（RDS）未接続の間は、seed と同じ内容の静的データで動作させる
    console.error("DBに接続できないため seed データを返します:", error instanceof Error ? error.message : error);
    res.setHeader("X-Data-Source", "seed");
    const products = seed.products.map((p, i) => ({
      ...p,
      varieties: p.varieties.map((v, j) => ({ id: i * 100 + j + 1, productId: p.id, ...v })),
      priceRanges: p.priceRanges.map((r, j) => ({ id: i * 100 + j + 1, productId: p.id, ...r })),
    }));
    return res.status(200).json({ products, options: seed.options });
  }
}
