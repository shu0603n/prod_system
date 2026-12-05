import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { requireAdmin } from "../../../lib/adminRole";
import { FEATURES, FEATURE_DEFAULTS, type FeatureMap, type FeatureMode } from "../../../lib/features";

const cat = (k: string) => `feature_${k}`;

/** 機能の表示設定（ParameterList に "feature_◯◯" として保存）。DBに繋がらないときは初期値 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const rows = await prisma.parameterList.findMany({ where: { category: { in: FEATURES.map((f) => cat(f.key)) } } });
      const out: FeatureMap = { ...FEATURE_DEFAULTS };
      for (const f of FEATURES) {
        const v = rows.find((r) => r.category === cat(f.key))?.values;
        const m = Array.isArray(v) ? String(v[0]) : "";
        if ((f.modes as readonly string[]).includes(m)) out[f.key] = m as FeatureMode;
      }
      return res.status(200).json({ features: out });
    }
    if (req.method === "PUT") {
      if (!(await requireAdmin(req, res))) return;
      const b = (req.body ?? {}) as { key?: string; mode?: string };
      const f = FEATURES.find((x) => x.key === b.key);
      if (!f || !(f.modes as readonly string[]).includes(String(b.mode))) return res.status(400).json({ error: "不正な設定です" });
      await prisma.parameterList.upsert({ where: { category: cat(f.key) }, update: { values: [String(b.mode)], updatedAt: new Date() }, create: { category: cat(f.key), values: [String(b.mode)] } });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch {
    if (req.method === "GET") return res.status(200).json({ features: FEATURE_DEFAULTS });
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
