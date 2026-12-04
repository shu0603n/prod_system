import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { deleteObject, viewUrl } from "../../../lib/storage";

const STATUSES = ["NEW", "DESIGN_CHECK", "IN_PRODUCTION", "SHIPPED", "CANCELED"] as const;

type Body = {
  id?: number;
  status?: string;
  customer?: string;
  contact?: string;
  product?: string;
  qty?: number | string;
  amount?: number | string | null;
  deliveryDate?: string | null;
  note?: string;
};

/** 画面入力 → DB の値（指定された項目だけ）。不正な値は Error を投げる */
function toData(b: Body) {
  const data: {
    status?: string;
    customerName?: string;
    contact?: string;
    productName?: string;
    quantity?: number;
    amount?: number | null;
    deliveryDate?: Date | null;
    note?: string;
  } = {};
  if (b.status !== undefined) {
    if (!(STATUSES as readonly string[]).includes(b.status)) throw new Error("ステータスが不正です");
    data.status = b.status;
  }
  if (b.customer !== undefined) data.customerName = String(b.customer).slice(0, 120);
  if (b.contact !== undefined) data.contact = String(b.contact).slice(0, 200);
  if (b.product !== undefined) data.productName = String(b.product).slice(0, 200);
  if (b.note !== undefined) data.note = String(b.note).slice(0, 2000);
  if (b.qty !== undefined) data.quantity = Math.max(0, Math.min(100000, Number(b.qty) || 0));
  if (b.amount !== undefined) data.amount = b.amount === null || b.amount === "" ? null : Math.max(0, Math.min(1_000_000_000, Number(b.amount) || 0));
  if (b.deliveryDate !== undefined) {
    if (!b.deliveryDate) data.deliveryDate = null;
    else {
      const d = new Date(b.deliveryDate);
      if (Number.isNaN(d.getTime())) throw new Error("納期の日付が正しくありません");
      data.deliveryDate = d;
    }
  }
  return data;
}

/** 注文管理表: 一覧・詳細（画像4種つき）/ 手動追加 / 編集 / ステータス変更 / 削除（ログイン必須は middleware で保証） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const id = req.query.id !== undefined ? Number(req.query.id) : undefined;
      const rows = await prisma.order.findMany({
        where: id !== undefined ? { id } : undefined,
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
            contact: o.contact ?? "",
            product: o.productName || o.product?.name || "",
            qty: o.quantity ?? 0,
            amount: o.amount,
            deliveryDate: o.deliveryDate ? o.deliveryDate.toISOString().slice(0, 10) : "",
            note: o.note ?? "",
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
    if (req.method === "POST") {
      const o = await prisma.order.create({ data: toData((req.body ?? {}) as Body) });
      return res.status(201).json({ id: o.id });
    }
    if (req.method === "PATCH") {
      const b = (req.body ?? {}) as Body;
      await prisma.order.update({ where: { id: Number(b.id) }, data: toData(b) });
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
  } catch (e) {
    if (e instanceof Error && (e.message.includes("不正") || e.message.includes("正しく"))) return res.status(400).json({ error: e.message });
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
