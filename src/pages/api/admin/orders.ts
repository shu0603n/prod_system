import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { deleteObject, viewUrl } from "../../../lib/storage";
import { parseItems, summarize, toRows } from "../../../lib/orderItems";

const STATUSES = ["CONSULT", "NEW", "INVOICE_SENT", "PAID", "IN_PRODUCTION", "PRODUCED", "SHIPPED", "DELIVERED", "CANCELED"] as const;

const TEXT_FIELDS = ["designNumber", "media", "printer", "printMethod", "paymentMethod", "shippingMethod", "postalCode", "address", "storeName", "tel", "personalName", "receiptName", "note", "trackingNo", "cancelReason"] as const;
const DATE_FIELDS = ["productionStartedAt", "producedAt", "shippedAt", "deliveredAt"] as const;
const dayOf = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
const BOOL_FIELDS = ["paidConfirmed"] as const;

type Body = Record<string, unknown> & { id?: number };

/** 画面入力 → DB の値（指定された項目だけ）。不正な値は Error を投げる */
function toData(b: Body) {
  const data: Record<string, unknown> = {};
  if (b.status !== undefined) {
    if (!(STATUSES as readonly string[]).includes(String(b.status))) throw new Error("ステータスが不正です");
    data.status = b.status;
  }
  if (b.customer !== undefined) data.customerName = String(b.customer).slice(0, 160);
  for (const k of TEXT_FIELDS) if (b[k] !== undefined) data[k] = String(b[k]).slice(0, k === "address" || k === "note" ? 2000 : 200);
  for (const k of BOOL_FIELDS) if (b[k] !== undefined) data[k] = Boolean(b[k]);
  if (b.customerId !== undefined) data.customerId = b.customerId === null || b.customerId === "" ? null : Number(b.customerId) || null;
  if (b.otherFiles !== undefined) {
    if (!Array.isArray(b.otherFiles)) throw new Error("ファイルの指定が不正です");
    const list = b.otherFiles.map(String).filter((e) => /^order-files\/[\w\-.]+\|/.test(e));
    data.otherFiles = list.slice(0, 50);
  }
  if (b.amount !== undefined) data.amount = b.amount === null || b.amount === "" ? null : Math.max(0, Math.min(1_000_000_000, Number(b.amount) || 0));
  if (b.paidAmount !== undefined) data.paidAmount = b.paidAmount === null || b.paidAmount === "" ? null : Math.max(0, Math.min(1_000_000_000, Number(b.paidAmount) || 0));
  if (b.confirmPayment) { // 「入金確認」ボタン: フラグを自動でONにして「入金確認済」へ
    data.paidConfirmed = true;
    data.paidAt = new Date();
    data.status = "PAID";
  }
  for (const k of DATE_FIELDS) {
    if (b[k] === undefined) continue;
    if (!b[k]) data[k] = null;
    else {
      const d = new Date(String(b[k]));
      if (Number.isNaN(d.getTime())) throw new Error("日付が正しくありません");
      data[k] = d;
    }
  }
  if (b.status === "CANCELED") data.canceledAt = new Date();
  if (b.orderDate !== undefined) {
    if (!b.orderDate) data.orderDate = null;
    else {
      const d = new Date(String(b.orderDate));
      if (Number.isNaN(d.getTime())) throw new Error("注文日の日付が正しくありません");
      data.orderDate = d;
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
        include: { items: { orderBy: { sort: "asc" } }, statusLogs: { orderBy: { createdAt: "asc" } }, designs: { orderBy: { createdAt: "desc" }, take: 1 }, customerRef: { select: { name: true, storeName: true, tel: true, postalCode: true, address: true } }, invoices: { orderBy: { createdAt: "desc" }, take: 1 } },
      });
      // 発注回数 = 同じアカウント名の注文数
      const all = await prisma.order.groupBy({ by: ["customerName"], _count: { _all: true } });
      const counts = new Map(all.map((g) => [g.customerName ?? "", g._count._all]));
      const orders = await Promise.all(
        rows.map(async (o) => {
          const d = o.designs[0];
          return {
            id: o.id,
            no: `A-${String(o.id).padStart(4, "0")}`,
            createdAt: o.createdAt.toISOString(),
            status: o.status,
            designNumber: o.designNumber ?? "",
            media: o.media ?? "",
            customer: o.customerName ?? "",
            orderDate: o.orderDate ? o.orderDate.toISOString().slice(0, 10) : "",
            orderCount: o.customerName ? counts.get(o.customerName) ?? 1 : 1,
            printer: o.printer ?? "",
            printMethod: o.printMethod ?? "",
            bottleType: o.bottleType ?? "",
            qty: o.quantity ?? 0,
            led: o.led,
            swarovski: o.swarovski,
            neckLabel: o.neckLabel ?? "",
            capLabel: o.capLabel ?? "",
            acrylicKeychain: o.acrylicKeychain,
            tablePop: o.tablePop,
            paymentMethod: o.paymentMethod ?? "",
            shippingMethod: o.shippingMethod ?? "",
            amount: o.amount,
            postalCode: o.postalCode ?? "",
            address: o.address ?? "",
            storeName: o.storeName ?? "",
            tel: o.tel ?? "",
            personalName: o.personalName ?? "",
            receiptName: o.receiptName ?? "",
            note: o.note ?? "",
            customerId: o.customerId,
            items: o.items.map((i) => ({ bottleType: i.bottleType ?? "", quantity: i.quantity, led: i.led, swarovski: i.swarovski, neckLabel: i.neckLabel ?? "", capLabel: i.capLabel ?? "", acrylicKeychain: i.acrylicKeychain, tablePop: i.tablePop })),
            customerAccount: o.customerRef?.name ?? "",
            customerInfo: o.customerRef ? { name: o.customerRef.name, storeName: o.customerRef.storeName ?? "", tel: o.customerRef.tel ?? "", postalCode: o.customerRef.postalCode ?? "", address: o.customerRef.address ?? "" } : null,
            productionStartedAt: dayOf(o.productionStartedAt),
            producedAt: dayOf(o.producedAt),
            shippedAt: dayOf(o.shippedAt),
            trackingNo: o.trackingNo ?? "",
            deliveredAt: dayOf(o.deliveredAt),
            cancelReason: o.cancelReason ?? "",
            history: id !== undefined ? o.statusLogs.map((l) => ({ from: l.fromState ?? "", to: l.toState, note: l.note ?? "", at: l.createdAt.toISOString().slice(0, 16).replace("T", " ") })) : [],
            paidConfirmed: o.paidConfirmed,
            paidAmount: o.paidAmount,
            invoiceDueAt: dayOf(o.invoices[0]?.dueAt ?? null),
            invoiceTotal: o.invoices[0]?.total ?? null,
            invoiceNo: o.invoices[0]?.no ?? "",
            invoiceUrl: o.invoices[0] ? await viewUrl(o.invoices[0].pdfKey) : "",
            files: await Promise.all(o.otherFiles.map(async (e) => ({ entry: e, name: e.slice(e.indexOf("|") + 1), url: await viewUrl(e.slice(0, e.indexOf("|"))) }))),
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
      const body = (req.body ?? {}) as Body;
      const items = body.items !== undefined ? parseItems(body.items) : [];
      const o = await prisma.order.create({ data: { ...toData(body), ...summarize(items), items: { create: toRows(items) } } });
      return res.status(201).json({ id: o.id });
    }
    if (req.method === "PATCH") {
      const b = (req.body ?? {}) as Body;
      const data = toData(b);
      // 次のステップへ進める操作（制作開始 → 制作完了 → 発送 → 納品完了）。決まった順番だけ許可する
      const STEPS: Record<string, { from: string; to: string }> = {
        start: { from: "PAID", to: "IN_PRODUCTION" },
        produced: { from: "IN_PRODUCTION", to: "PRODUCED" },
        ship: { from: "PRODUCED", to: "SHIPPED" },
        deliver: { from: "SHIPPED", to: "DELIVERED" },
      };
      const step = typeof b.step === "string" ? STEPS[b.step] : undefined;
      const cur = await prisma.order.findUnique({ where: { id: Number(b.id) }, select: { status: true } });
      if (b.step !== undefined && (!step || cur?.status !== step.from)) return res.status(400).json({ error: "この注文は、その操作を行える状態ではありません" });
      if (step) {
        data.status = step.to;
        const stamp = { start: "productionStartedAt", produced: "producedAt", ship: "shippedAt", deliver: "deliveredAt" }[String(b.step)] as string;
        if (data[stamp] === undefined) data[stamp] = new Date();
      }
      if (typeof data.status === "string" && cur && data.status !== cur.status) {
        await prisma.orderStatusLog.create({ data: { orderId: Number(b.id), fromState: cur.status, toState: data.status, note: String(b.logNote ?? "").slice(0, 200) || null } });
      }
      if (Array.isArray(data.otherFiles)) {
        const prev = await prisma.order.findUnique({ where: { id: Number(b.id) }, select: { otherFiles: true } });
        const keep = new Set(data.otherFiles as string[]);
        await Promise.all((prev?.otherFiles ?? []).filter((e) => !keep.has(e)).map((e) => deleteObject(e.slice(0, e.indexOf("|"))).catch(() => undefined)));
      }
      if (b.items !== undefined) { // 明細を丸ごと入れ替え、注文の集計値（ボトル種類・本数・仕様）を作り直す
        const items = parseItems(b.items);
        await prisma.$transaction([
          prisma.orderItem.deleteMany({ where: { orderId: Number(b.id) } }),
          prisma.orderItem.createMany({ data: toRows(items).map((r) => ({ ...r, orderId: Number(b.id) })) }),
          prisma.order.update({ where: { id: Number(b.id) }, data: { ...data, ...summarize(items) } }),
        ]);
      } else {
        await prisma.order.update({ where: { id: Number(b.id) }, data });
      }
      return res.status(200).json({ ok: true });
    }
    if (req.method === "DELETE") {
      const id = Number(req.query.id);
      const ds = await prisma.design.findMany({ where: { orderId: id } });
      await Promise.all(ds.flatMap((d) => [d.withTextKey, d.noTextKey, d.bgOnlyKey, d.photoOnlyKey]).map((k) => deleteObject(k).catch(() => undefined)));
      await prisma.design.deleteMany({ where: { orderId: id } });
      const of = await prisma.order.findUnique({ where: { id }, select: { otherFiles: true } });
      await Promise.all((of?.otherFiles ?? []).map((e) => deleteObject(e.slice(0, e.indexOf("|"))).catch(() => undefined)));
      await prisma.order.delete({ where: { id } });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch (e) {
    if (e instanceof Error && (e.message.includes("不正") || e.message.includes("正しく"))) return res.status(400).json({ error: e.message });
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
