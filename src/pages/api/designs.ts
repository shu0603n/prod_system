import type { NextApiRequest, NextApiResponse } from "next";
import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma";
import { emptyItem, parseItems, summarize, toRows, type ItemInput } from "../../lib/orderItems";
import { deleteObject, putObject } from "../../lib/storage";

const MAX_BYTES = 5 * 1024 * 1024; // 1枚あたり5MBまで
const KINDS = [
  ["withText", "with-text", "withTextKey"],
  ["noText", "no-text", "noTextKey"],
  ["bgOnly", "bg-only", "bgOnlyKey"],
  ["photoOnly", "photo-only", "photoOnlyKey"],
] as const;

function decode(dataUrl: unknown): { buf: Buffer; ext: "png" | "jpg"; type: string } {
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl ?? ""));
  if (!m) throw new Error("画像の形式が不正です");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > MAX_BYTES) throw new Error("画像が大きすぎます");
  return { buf, ext: m[1] === "png" ? "png" : "jpg", type: `image/${m[1]}` };
}

/** 「画像を保存」: 4種類の画像を保存し Design を登録（公開エンドポイント。本番は WAF/レート制限を推奨） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  const id = randomUUID();
  const keys: Record<string, string> = {};
  try {
    const body = req.body as Record<string, unknown>;
    for (const [field, name, col] of KINDS) {
      const { buf, ext, type } = decode(body[field]);
      const key = `designs/${id}/${name}.${ext}`;
      await putObject(key, buf, type);
      keys[col] = key;
    }
  } catch (e) {
    await Promise.all(Object.values(keys).map((k) => deleteObject(k).catch(() => undefined)));
    return res.status(400).json({ error: e instanceof Error ? e.message : "bad request" });
  }
  try {
    const b = req.body as Record<string, unknown>;
    const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
    // 明細（ボトル種類・本数・オプション）。未指定なら本数だけの1行
    let items: ItemInput[] = [];
    try { items = parseItems(b.items).filter((i) => i.quantity >= 1); } catch { /* 明細なし */ }
    if (!items.length) items = [{ ...emptyItem(), quantity: Math.max(1, Math.min(100000, Number(b.quantity) || 1)) }];
    // 「注文する」= 注文を1件作り、4種の画像を紐づける（注文管理表に出る）
    const order = await prisma.order.create({
      data: {
        status: b.consult === true ? "CONSULT" : "NEW", media: "HP", customerName: clip(b.customerName, 120) || null, ...summarize(items), items: { create: toRows(items) },
        tel: clip(b.tel, 40) || null, postalCode: clip(b.postalCode, 20) || null, address: clip(b.address, 2000) || null,
        paymentMethod: clip(b.paymentMethod, 200) || null, shippingMethod: clip(b.shippingMethod, 200) || null, note: clip(b.note, 2000) || null,
        amount: Number.isFinite(Number(b.amount)) && Number(b.amount) > 0 ? Math.floor(Number(b.amount)) : null,
      },
    });
    const d = await prisma.design.create({
      data: { id, summary: clip(b.summary, 300), orderId: order.id, ...(keys as { withTextKey: string; noTextKey: string; bgOnlyKey: string; photoOnlyKey: string }) },
    });
    return res.status(201).json({ id: d.id, orderId: order.id, no: `A-${String(order.id).padStart(4, "0")}` });
  } catch {
    await Promise.all(Object.values(keys).map((k) => deleteObject(k).catch(() => undefined)));
    return res.status(503).json({ error: "データベースに接続できません", fallback: true });
  }
}

export const config = { api: { bodyParser: { sizeLimit: "6mb" } } };
