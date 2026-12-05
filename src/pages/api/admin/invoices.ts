import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { putObject } from "../../../lib/storage";

export const config = { api: { bodyParser: { sizeLimit: "5mb" } } };

/** 請求書の作成: PDF（base64）を S3 に保存し、注文を「入金待ち」にする（ログイン必須は middleware で保証） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  try {
    const b = (req.body ?? {}) as { orderId?: number; total?: number; issuedAt?: string; dueAt?: string; pdf?: string };
    const orderId = Number(b.orderId);
    const total = Math.floor(Number(b.total));
    const issued = new Date(String(b.issuedAt));
    const due = b.dueAt ? new Date(String(b.dueAt)) : null;
    if (!Number.isFinite(orderId) || !Number.isFinite(total) || total < 0 || Number.isNaN(issued.getTime()) || (due && Number.isNaN(due.getTime()))) return res.status(400).json({ error: "入力が正しくありません" });
    const pdf = Buffer.from(String(b.pdf ?? ""), "base64");
    if (pdf.length < 100 || pdf.subarray(0, 5).toString("latin1") !== "%PDF-") return res.status(400).json({ error: "PDFが正しくありません" });
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order) return res.status(404).json({ error: "注文が見つかりません" });

    const inv = await prisma.invoice.create({ data: { no: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, orderId, pdfKey: "", total, issuedAt: issued, dueAt: due } });
    const no = `INV-${String(inv.id).padStart(6, "0")}`;
    const pdfKey = `invoices/${no}.pdf`;
    try {
      await putObject(pdfKey, pdf, "application/pdf");
    } catch {
      await prisma.invoice.delete({ where: { id: inv.id } }).catch(() => undefined);
      return res.status(503).json({ error: "PDFを保存できませんでした" });
    }
    await prisma.invoice.update({ where: { id: inv.id }, data: { no, pdfKey } });
    if (order.status === "NEW" || order.status === "INVOICE_SENT") {
      await prisma.order.update({ where: { id: orderId }, data: { status: "INVOICE_SENT" } }); // 入金待ち
      if (order.status === "NEW") await prisma.orderStatusLog.create({ data: { orderId, fromState: "NEW", toState: "INVOICE_SENT", note: `請求書 ${no}` } });
    }
    return res.status(201).json({ ok: true, no });
  } catch {
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
