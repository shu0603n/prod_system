import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";

type B = Record<string, unknown>;
const int = (v: unknown, min = 0, max = 1_000_000) => Math.max(min, Math.min(max, Math.floor(Number(v) || 0)));
class Bad extends Error {}

/** 在庫管理: 一覧 / 品目・仕入れ・引当・調整の操作（ログイン必須は middleware で保証） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const [items, purchases, orders, allocs, moves] = await Promise.all([
        prisma.stockItem.findMany({ orderBy: { name: "asc" } }),
        prisma.purchase.findMany({ orderBy: { createdAt: "desc" }, take: 500, include: { lines: { include: { item: { select: { name: true } } } } } }),
        prisma.order.findMany({ where: { status: { notIn: ["CANCELED", "DELIVERED"] } }, orderBy: { createdAt: "desc" }, take: 200, select: { id: true, customerName: true, bottleType: true, quantity: true, status: true, items: { orderBy: { sort: "asc" }, select: { bottleType: true, quantity: true } } } }),
        prisma.stockMove.findMany({ where: { reason: "ORDER", orderId: { not: null } }, select: { orderId: true, delta: true } }),
        prisma.stockMove.findMany({ orderBy: { createdAt: "desc" }, take: 300, include: { item: { select: { name: true } } } }),
      ]);
      const allocated = new Map<number, number>();
      for (const m of allocs) allocated.set(m.orderId as number, (allocated.get(m.orderId as number) ?? 0) + m.delta);
      const arrivals = new Map<number, { date: string; qty: number }[]>();
      const incoming = new Map<number, number>();
      for (const p of purchases) if (p.status === "ORDERED") for (const l of p.lines) {
        incoming.set(l.itemId, (incoming.get(l.itemId) ?? 0) + l.qty);
        arrivals.set(l.itemId, [...(arrivals.get(l.itemId) ?? []), { date: p.expectedAt?.toISOString().slice(0, 10) ?? "", qty: l.qty }]);
      }
      return res.status(200).json({
        items: items.map((i) => ({ id: i.id, name: i.name, stock: i.stock, reorderPoint: i.reorderPoint, incoming: incoming.get(i.id) ?? 0, arrivals: (arrivals.get(i.id) ?? []).sort((a, b) => (a.date || "9").localeCompare(b.date || "9")) })),
        purchases: purchases.map((p) => ({
          id: p.id, supplierName: p.supplierName, status: p.status, note: p.note ?? "",
          expectedAt: p.expectedAt?.toISOString().slice(0, 10) ?? "", receivedAt: p.receivedAt?.toISOString().slice(0, 10) ?? "", createdAt: p.createdAt.toISOString().slice(0, 10),
          lines: p.lines.map((l) => ({ itemId: l.itemId, name: l.item.name, qty: l.qty, unitCost: l.unitCost })),
        })),
        moves: moves.map((m) => ({ id: m.id, name: m.item.name, delta: m.delta, reason: m.reason, note: m.note ?? "", orderId: m.orderId, purchaseId: m.purchaseId, at: m.createdAt.toISOString().slice(0, 16).replace("T", " ") })),
        orders: orders.map((o) => ({ id: o.id, no: `A-${String(o.id).padStart(4, "0")}`, orderer: o.customerName ?? "", bottleType: o.bottleType ?? "", qty: o.quantity ?? 0, status: o.status, allocated: -(allocated.get(o.id) ?? 0), items: o.items.map((i) => ({ bottleType: i.bottleType ?? "", qty: i.quantity })) })),
      });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
    const b = (req.body ?? {}) as B;
    const action = String(b.action ?? "");

    if (action === "addItems") {
      const names = (Array.isArray(b.names) ? b.names : [b.name]).map((x) => String(x ?? "").trim().slice(0, 80)).filter(Boolean);
      if (!names.length) throw new Bad("品目名を入力してください");
      await prisma.stockItem.createMany({ data: names.map((name) => ({ name, reorderPoint: int(b.reorderPoint) })), skipDuplicates: true });
    } else if (action === "updateItem") {
      const data: { name?: string; reorderPoint?: number } = {};
      if (b.reorderPoint !== undefined) data.reorderPoint = int(b.reorderPoint);
      if (b.name !== undefined && String(b.name).trim()) data.name = String(b.name).trim().slice(0, 80);
      await prisma.stockItem.update({ where: { id: int(b.id) }, data });
    } else if (action === "deleteItem") {
      const used = await prisma.purchaseLine.count({ where: { itemId: int(b.id) } });
      if (used) throw new Bad("仕入れの履歴がある品目は削除できません");
      await prisma.stockItem.delete({ where: { id: int(b.id) } });
    } else if (action === "adjust") {
      const delta = Math.trunc(Number(b.delta) || 0);
      if (!delta) throw new Bad("増減の数を入力してください");
      await prisma.$transaction(async (tx) => {
        const it = await tx.stockItem.findUniqueOrThrow({ where: { id: int(b.id) } });
        if (it.stock + delta < 0) throw new Bad("在庫がマイナスになります");
        await tx.stockItem.update({ where: { id: it.id }, data: { stock: { increment: delta } } });
        await tx.stockMove.create({ data: { itemId: it.id, delta, reason: "ADJUST", note: String(b.note ?? "").slice(0, 200) || null } });
      });
    } else if (action === "createPurchase") {
      const lines = (Array.isArray(b.lines) ? b.lines : []).map((l) => l as B).filter((l) => int(l.itemId) && int(l.qty) > 0);
      const supplier = String(b.supplierName ?? "").trim().slice(0, 120);
      if (!supplier) throw new Bad("仕入れ先を入力してください");
      if (!lines.length) throw new Bad("品目と数量を1行以上入力してください");
      const exp = b.expectedAt ? new Date(String(b.expectedAt)) : null;
      await prisma.purchase.create({
        data: {
          supplierName: supplier, note: String(b.note ?? "").slice(0, 500) || null, expectedAt: exp && !Number.isNaN(exp.getTime()) ? exp : null,
          lines: { create: lines.map((l) => ({ itemId: int(l.itemId), qty: int(l.qty), unitCost: l.unitCost === "" || l.unitCost == null ? null : int(l.unitCost) })) },
        },
      });
    } else if (action === "receivePurchase") {
      await prisma.$transaction(async (tx) => {
        const p = await tx.purchase.findUniqueOrThrow({ where: { id: int(b.id) }, include: { lines: true } });
        if (p.status !== "ORDERED") throw new Bad("この仕入れは入荷処理できません");
        for (const l of p.lines) {
          await tx.stockItem.update({ where: { id: l.itemId }, data: { stock: { increment: l.qty } } });
          await tx.stockMove.create({ data: { itemId: l.itemId, delta: l.qty, reason: "PURCHASE", purchaseId: p.id } });
        }
        await tx.purchase.update({ where: { id: p.id }, data: { status: "RECEIVED", receivedAt: new Date() } });
      });
    } else if (action === "setExpected") {
      const p = await prisma.purchase.findUniqueOrThrow({ where: { id: int(b.id) } });
      if (p.status !== "ORDERED") throw new Bad("入荷済み・キャンセル済みの仕入れは変更できません");
      const d = b.expectedAt ? new Date(String(b.expectedAt)) : null;
      if (d && Number.isNaN(d.getTime())) throw new Bad("日付が正しくありません");
      await prisma.purchase.update({ where: { id: p.id }, data: { expectedAt: d } });
    } else if (action === "cancelPurchase") {
      const p = await prisma.purchase.findUniqueOrThrow({ where: { id: int(b.id) } });
      if (p.status !== "ORDERED") throw new Bad("入荷済みの仕入れはキャンセルできません");
      await prisma.purchase.update({ where: { id: p.id }, data: { status: "CANCELED" } });
    } else if (action === "allocate" || action === "release") {
      // 注文の明細（ボトルごと）をまとめて引き当て / 解除する
      await prisma.$transaction(async (tx) => {
        const o = await tx.order.findUniqueOrThrow({ where: { id: int(b.orderId) }, include: { items: true } });
        const moves = await tx.stockMove.groupBy({ by: ["itemId"], where: { reason: "ORDER", orderId: o.id }, _sum: { delta: true } });
        const held = moves.reduce((n, m) => n + -(m._sum.delta ?? 0), 0);
        if (action === "allocate") {
          if (held > 0) throw new Bad("すでに引当済みです");
          const need = new Map<string, number>();
          for (const i of o.items) if (i.quantity > 0) need.set(i.bottleType ?? "", (need.get(i.bottleType ?? "") ?? 0) + i.quantity);
          if (!need.size) throw new Bad("注文の本数が0です");
          const plan: { id: number; name: string; qty: number; stock: number }[] = [];
          for (const [name, qty] of need) {
            const it = name ? await tx.stockItem.findUnique({ where: { name } }) : null;
            if (!it) throw new Bad(`「${name || "ボトル種類なし"}」が、在庫の品目にありません`);
            if (it.stock < qty) throw new Bad(`在庫が足りません（${name}: 在庫${it.stock}本 / 必要${qty}本）`);
            plan.push({ id: it.id, name, qty, stock: it.stock });
          }
          for (const p of plan) {
            await tx.stockItem.update({ where: { id: p.id }, data: { stock: { decrement: p.qty } } });
            await tx.stockMove.create({ data: { itemId: p.id, delta: -p.qty, reason: "ORDER", orderId: o.id } });
          }
        } else {
          if (held <= 0) throw new Bad("引当されていません");
          for (const m of moves) {
            const back = -(m._sum.delta ?? 0);
            if (back === 0) continue;
            await tx.stockItem.update({ where: { id: m.itemId }, data: { stock: { increment: back } } });
            await tx.stockMove.create({ data: { itemId: m.itemId, delta: back, reason: "ORDER", orderId: o.id, note: "引当を解除" } });
          }
        }
      });
    } else {
      throw new Bad("不正な操作です");
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    if (e instanceof Bad) return res.status(400).json({ error: e.message });
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
