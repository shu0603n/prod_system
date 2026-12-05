import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { requireAdmin } from "../../../lib/adminRole";
import { PARAM_CATEGORIES, PARAM_DEFAULTS } from "../../../lib/parameterDefaults";

const KEYS = new Set<string>(PARAM_CATEGORIES.map((c) => c.key));

/** パラメータ管理: カテゴリごとの値リスト（未保存のカテゴリは prod_crm と同じ初期値） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const rows = await prisma.parameterList.findMany();
      const params: Record<string, string[]> = {};
      for (const k of KEYS) params[k] = [...(PARAM_DEFAULTS[k] ?? [])];
      for (const r of rows) if (KEYS.has(r.category) && Array.isArray(r.values)) params[r.category] = (r.values as unknown[]).map(String);
      return res.status(200).json({ params });
    }
    if (req.method !== "GET" && !(await requireAdmin(req, res))) return;
    if (req.method === "PUT") {
      const b = (req.body ?? {}) as { category?: string; values?: unknown };
      if (!b.category || !KEYS.has(b.category) || !Array.isArray(b.values)) return res.status(400).json({ error: "不正なリクエストです" });
      const values = b.values.map((v) => String(v).trim().slice(0, 80)).filter(Boolean).slice(0, 200);
      await prisma.parameterList.upsert({ where: { category: b.category }, update: { values, updatedAt: new Date() }, create: { category: b.category, values } });
      return res.status(200).json({ ok: true });
    }
    if (req.method === "DELETE") {
      const c = String(req.query.category ?? "");
      if (!KEYS.has(c)) return res.status(400).json({ error: "不正なカテゴリです" });
      await prisma.parameterList.deleteMany({ where: { category: c } });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch {
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
