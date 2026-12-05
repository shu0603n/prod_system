import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../lib/prisma";
import { PARAM_DEFAULTS } from "../../lib/parameterDefaults";
import { verifyIdToken } from "../../lib/line";
import { parseItems, summarize, toRows } from "../../lib/orderItems";

const LISTS = ["bottle_type", "neck_label", "cap_label", "payment_method", "shipping_method"] as const;
const hits = new Map<string, number[]>(); // 簡易レート制限（1IPあたり10分に10件）

const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

/** 公開の注文フォーム: GET=選択肢 / POST=注文登録（LIFFのIDトークンがあれば顧客に紐づける） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const rows = await prisma.parameterList.findMany({ where: { category: { in: [...LISTS] } } }).catch(() => []);
      const out: Record<string, string[]> = {};
      for (const k of LISTS) out[k] = [...(PARAM_DEFAULTS[k] ?? [])];
      for (const r of rows) if (Array.isArray(r.values)) out[r.category] = (r.values as unknown[]).map(String);
      return res.status(200).json({ options: out, liffId: process.env.NEXT_PUBLIC_LIFF_ID ?? "" });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

    const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim();
    const now = Date.now();
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < 600000);
    if (recent.length >= 10) return res.status(429).json({ error: "しばらくしてからもう一度お試しください" });
    hits.set(ip, [...recent, now]);

    const b = (req.body ?? {}) as Record<string, unknown>;
    if (clip(b.website, 100)) return res.status(200).json({ ok: true }); // ボット対策（人には見えない欄）
    const orderer = clip(b.orderer, 160);
    if (!orderer) return res.status(400).json({ error: "お名前・店名を入力してください" });
    let items;
    try { items = parseItems(b.items); } catch { return res.status(400).json({ error: "ご注文内容を正しく入力してください" }); }
    items = items.filter((i) => i.quantity >= 1);
    if (!items.length) return res.status(400).json({ error: "ボトルの種類と本数を1つ以上入力してください" });
    const tel = clip(b.tel, 40);
    if (!tel) return res.status(400).json({ error: "電話番号を入力してください" });

    // LINE（LIFF）から開かれていれば、IDトークンを検証して顧客に紐づける（なければ顧客を新規登録）
    let customerId: number | null = null;
    let media = "HP";
    const line = typeof b.idToken === "string" ? await verifyIdToken(b.idToken) : null;
    if (line) {
      media = "LINE";
      const c = await prisma.customer.upsert({
        where: { lineUserId: line.userId },
        update: {},
        create: { name: line.name || orderer, storeName: clip(b.storeName, 200) || null, tel, postalCode: clip(b.postalCode, 20) || null, address: clip(b.address, 2000) || null, media: "LINE", lineUserId: line.userId },
      });
      customerId = c.id;
    }

    const o = await prisma.order.create({
      data: {
        status: "NEW", media, customerName: orderer, customerId, ...summarize(items), items: { create: toRows(items) },
        paymentMethod: clip(b.paymentMethod, 200) || null, shippingMethod: clip(b.shippingMethod, 200) || null,
        postalCode: clip(b.postalCode, 20) || null, address: clip(b.address, 2000) || null, storeName: clip(b.storeName, 200) || null,
        note: clip(b.note, 2000) || null,
        amount: Number.isFinite(Number(b.amount)) && Number(b.amount) > 0 ? Math.min(Math.floor(Number(b.amount)), 100000000) : null,
        tel, receiptName: clip(b.receiptName, 200) || null, designNumber: clip(b.designNumber, 200) || null,
      },
    });
    return res.status(201).json({ ok: true, no: `A-${String(o.id).padStart(4, "0")}`, linked: customerId !== null });
  } catch {
    return res.status(503).json({ error: "送信できませんでした。時間をおいてもう一度お試しください" });
  }
}
