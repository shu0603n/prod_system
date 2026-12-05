import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { sessionUser } from "../../../lib/adminAuth";

/** 注文管理表の「表示しない列」をDBへ保存する（AppSetting）。全員共通の設定 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const user = sessionUser(req.headers.cookie);
  if (!user) return res.status(401).json({ error: "ログインが必要です" });
  const key = "ordercols";
  try {
    if (req.method === "GET") {
      const row = await prisma.appSetting.findUnique({ where: { key } });
      let hidden: string[] = [];
      try { if (row) hidden = (JSON.parse(row.value) as { hidden?: string[] }).hidden ?? []; } catch { /* 既定 */ }
      return res.status(200).json({ hidden, saved: !!row });
    }
    if (req.method === "PUT") {
      const hidden = Array.isArray((req.body as { hidden?: unknown })?.hidden) ? ((req.body as { hidden: unknown[] }).hidden.map(String).filter((k) => /^[A-Za-z0-9_]{1,40}$/.test(k)).slice(0, 100)) : [];
      await prisma.appSetting.upsert({ where: { key }, create: { key, value: JSON.stringify({ hidden }) }, update: { value: JSON.stringify({ hidden }) } });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch {
    return res.status(503).json({ error: "保存できませんでした（データベース未接続）" });
  }
}
