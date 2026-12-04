import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { deleteObject, viewUrl } from "../../../lib/storage";

const STATUSES = ["NEW", "DESIGN_CHECK", "IN_PRODUCTION", "SHIPPED", "CANCELED"] as const;

/** 注文管理表: 一覧（画像4種つき）/ ステータス変更 / 削除（ログイン必須は middleware で保証） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const rows = await prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 500,
        include: { product: { select: { name: true } }, designs: { orderBy: { createdAt: "desc" }, take: 1 } },
      });
      const orders = await Promise.all(
        rows.map(async (o) => {
          const d = o.designs[0];
          return {
            id: o.id,
            no: `A-${String(o.id).padStart(4, "0")}`,
            createdAt: o.createdAt.toISOString(),
            customer: o.customerName ?? "",
            product: o.product?.name ?? "",
            qty: o.quantity ?? 0,
            status: o.status,
            design: d
              ? {
                  id: d.id,
                  summary: d.summary,
                  withText: await viewUrl(d.withTextKey),
                  noText: await viewUrl(d.noTextKey),
                  bgOnly: await viewUrl(d.bgOnlyKey),
                  photoOnly: await viewUrl(d.photoOnlyKey),
                }
              : null,
          };
        }),
      );
      return res.status(200).json({ orders });
    }
    if (req.method === "PATCH") {
      const b = (req.body ?? {}) as { id?: number; status?: string; customer?: string; qty?: number };
      const data: { status?: string; customerName?: string; quantity?: number } = {};
      if (b.status !== undefined) {
        if (!(STATUSES as readonly string[]).includes(b.status)) return res.status(400).json({ error: "ステータスが不正です" });
        data.status = b.status;
      }
      if (b.customer !== undefined) data.customerName = String(b.customer).slice(0, 120);
      if (b.qty !== undefined) data.quantity = Math.max(0, Math.min(100000, Number(b.qty) || 0));
      await prisma.order.update({ where: { id: Number(b.id) }, data });
      return res.status(200).json({ ok: true });
    }
    if (req.method === "DELETE") {
      const id = Number(req.query.id);
      const ds = await prisma.design.findMany({ where: { orderId: id } });
      await Promise.all(ds.flatMap((d) => [d.withTextKey, d.noTextKey, d.bgOnlyKey, d.photoOnlyKey]).map((k) => deleteObject(k).catch(() => undefined)));
      await prisma.design.deleteMany({ where: { orderId: id } });
      await prisma.order.delete({ where: { id } });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch {
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
