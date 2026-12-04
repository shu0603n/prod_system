import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method Not Allowed" });
  try {
    const rows = await prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { product: true, designs: { select: { id: true } } } });
    return res.status(200).json({
      orders: rows.map((o) => ({
        id: `A-${String(o.id).padStart(4, "0")}`,
        date: o.createdAt.toISOString().slice(0, 10),
        customer: o.customerName ?? "（未設定）",
        product: o.product?.name ?? "（未設定）",
        qty: o.quantity ?? 0,
        status: o.status,
        designs: o.designs.length,
      })),
    });
  } catch {
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
