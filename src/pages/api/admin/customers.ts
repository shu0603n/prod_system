import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";

const FIELDS = ["name", "storeName", "tel", "postalCode", "address", "media", "note"] as const;
type Body = Record<string, unknown> & { id?: number };

function toData(b: Body, requireName: boolean) {
  const data: Record<string, string | null> = {};
  for (const k of FIELDS) if (b[k] !== undefined) data[k] = String(b[k]).trim().slice(0, k === "address" || k === "note" ? 2000 : 200) || null;
  if (requireName && !data.name) throw new Error("アカウント名を入力してください");
  if (b.name !== undefined && !data.name) throw new Error("アカウント名を入力してください");
  return data;
}

/** 顧客（アカウント）: 一覧・詳細（注文履歴つき）/ 登録 / 編集 / 削除（ログイン必須は middleware で保証） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const id = req.query.id !== undefined ? Number(req.query.id) : undefined;
      const rows = await prisma.customer.findMany({
        where: id !== undefined ? { id } : undefined,
        orderBy: { createdAt: "desc" },
        include: { orders: { orderBy: { createdAt: "desc" }, select: { id: true, customerName: true, designNumber: true, status: true, quantity: true, amount: true, createdAt: true, orderDate: true, bottleType: true } } },
      });
      return res.status(200).json({
        customers: rows.map((c) => ({
          id: c.id, name: c.name, storeName: c.storeName ?? "", tel: c.tel ?? "", postalCode: c.postalCode ?? "", address: c.address ?? "", media: c.media ?? "", note: c.note ?? "",
          createdAt: c.createdAt.toISOString(),
          orderCount: c.orders.length,
          lastOrderDate: c.orders[0] ? (c.orders[0].orderDate ?? c.orders[0].createdAt).toISOString().slice(0, 10) : "",
          orders: c.orders.map((o) => ({
            id: o.id, no: `A-${String(o.id).padStart(4, "0")}`, orderer: o.customerName ?? "", designNumber: o.designNumber ?? "", status: o.status, qty: o.quantity ?? 0, amount: o.amount, bottleType: o.bottleType ?? "",
            date: (o.orderDate ?? o.createdAt).toISOString().slice(0, 10),
          })),
        })),
      });
    }
    if (req.method === "POST") {
      const c = await prisma.customer.create({ data: toData((req.body ?? {}) as Body, true) as { name: string } });
      return res.status(201).json({ id: c.id });
    }
    if (req.method === "PATCH") {
      const b = (req.body ?? {}) as Body;
      await prisma.customer.update({ where: { id: Number(b.id) }, data: toData(b, false) });
      return res.status(200).json({ ok: true });
    }
    if (req.method === "DELETE") {
      await prisma.customer.delete({ where: { id: Number(req.query.id) } }); // 注文は残り、紐づけだけ外れる
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch (e) {
    if (e instanceof Error && e.message.includes("入力")) return res.status(400).json({ error: e.message });
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
