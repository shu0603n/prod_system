import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { requireAdmin } from "../../../lib/adminRole";

type Body = {
  id?: number; name?: string; image?: string; led?: string; alcohol?: string; volume?: string; origin?: string; taste?: string; description?: string; sortId?: number;
  varieties?: { name: string; description: string }[];
  priceRanges?: { minQuantity: number; maxQuantity: number | null; price: number }[];
};
const str = (v: unknown, n = 400) => String(v ?? "").slice(0, n);

function clean(b: Body) {
  const name = str(b.name, 120).trim();
  if (!name) throw new Error("商品名を入力してください");
  return {
    data: { name, image: str(b.image, 300), led: str(b.led, 120), alcohol: str(b.alcohol, 120), volume: str(b.volume, 120), origin: str(b.origin, 120), taste: str(b.taste, 40) || null, description: str(b.description, 2000) || null, sortId: Number.isFinite(Number(b.sortId)) ? Number(b.sortId) : 0 },
    varieties: (b.varieties ?? []).filter((v) => String(v.name ?? "").trim()).map((v) => ({ name: str(v.name, 120), description: str(v.description, 400) })),
    priceRanges: (b.priceRanges ?? []).map((r) => ({ minQuantity: Number(r.minQuantity) || 0, maxQuantity: r.maxQuantity === null || r.maxQuantity === undefined || (r.maxQuantity as unknown) === "" ? null : Number(r.maxQuantity), price: Number(r.price) || 0 })),
  };
}

/** パラメータ管理 > ボトル種類（商品・種類・価格帯）。ログイン必須は middleware で保証 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const rows = await prisma.product.findMany({ orderBy: [{ sortId: "asc" }, { id: "asc" }], include: { varieties: { orderBy: { id: "asc" } }, priceRanges: { orderBy: { minQuantity: "asc" } } } });
      return res.status(200).json({
        products: rows.map((p) => ({ id: p.id, name: p.name, image: p.image, led: p.led, alcohol: p.alcohol, volume: p.volume, origin: p.origin, taste: p.taste ?? "", description: p.description ?? "", sortId: p.sortId ?? 0, varieties: p.varieties.map((v) => ({ name: v.name, description: v.description ?? "" })), priceRanges: p.priceRanges.map((r) => ({ minQuantity: r.minQuantity, maxQuantity: r.maxQuantity, price: r.price })) })),
      });
    }
    const b = (req.body ?? {}) as Body;
    if (req.method !== "GET" && !(await requireAdmin(req, res))) return;
    if (req.method === "POST") {
      const c = clean(b);
      const p = await prisma.product.create({ data: { ...c.data, varieties: { create: c.varieties }, priceRanges: { create: c.priceRanges } } });
      return res.status(201).json({ id: p.id });
    }
    if (req.method === "PUT") {
      const c = clean(b);
      await prisma.product.update({ where: { id: Number(b.id) }, data: { ...c.data, varieties: { deleteMany: {}, create: c.varieties }, priceRanges: { deleteMany: {}, create: c.priceRanges } } });
      return res.status(200).json({ ok: true });
    }
    if (req.method === "DELETE") {
      const id = Number(req.query.id);
      if ((await prisma.order.count({ where: { productId: id } })) > 0) return res.status(409).json({ error: "この商品は注文で使われているため削除できません" });
      await prisma.product.delete({ where: { id } });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch (e) {
    if (e instanceof Error && e.message === "商品名を入力してください") return res.status(400).json({ error: e.message });
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
