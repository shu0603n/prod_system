import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";

const KINDS: Record<string, string> = { scene: "背景の合成", text: "文字入れ", background: "背景の生成", removebg: "背景の除去" };

/** AI利用状況（回数・使用トークン）の集計。今日／今月／累計、種類別、直近30日の推移 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method Not Allowed" });
  try {
    // 集計は日本時間（JST）の日付・月で区切る
    const j = new Date(Date.now() + 9 * 3600000);
    const dayStart = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()) - 9 * 3600000);
    const monthStart = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), 1) - 9 * 3600000);
    const since = new Date(dayStart.getTime() - 29 * 86400000);
    const [rows, all] = await Promise.all([
      prisma.aiUsage.findMany({ where: { createdAt: { gte: since < monthStart ? since : monthStart } }, orderBy: { createdAt: "asc" }, take: 50000 }),
      prisma.aiUsage.aggregate({ _count: { _all: true }, _sum: { totalTokens: true, inputTokens: true, outputTokens: true } }),
    ]);
    const empty = () => ({ calls: 0, fails: 0, tokens: 0, input: 0, output: 0, images: 0 });
    const add = (a: ReturnType<typeof empty>, r: (typeof rows)[number]) => { a.calls++; if (!r.ok) a.fails++; a.tokens += r.totalTokens; a.input += r.inputTokens; a.output += r.outputTokens; a.images += r.images; };
    const today = empty(), month = empty();
    const byKind: Record<string, ReturnType<typeof empty>> = {};
    const days: Record<string, { calls: number; tokens: number }> = {};
    for (let i = 0; i < 30; i++) days[new Date(since.getTime() + i * 86400000 + 9 * 3600000).toISOString().slice(0, 10)] = { calls: 0, tokens: 0 };
    for (const r of rows) {
      const local = new Date(r.createdAt.getTime() + 9 * 3600000).toISOString().slice(0, 10); // 日本時間の日付
      if (days[local]) { days[local].calls++; days[local].tokens += r.totalTokens; }
      if (r.createdAt >= monthStart) { add(month, r); (byKind[r.kind] ??= empty()); add(byKind[r.kind], r); }
      if (r.createdAt >= dayStart) add(today, r);
    }
    return res.status(200).json({
      today, month,
      total: { calls: all._count._all, tokens: all._sum.totalTokens ?? 0, input: all._sum.inputTokens ?? 0, output: all._sum.outputTokens ?? 0 },
      byKind: Object.entries(byKind).map(([k, v]) => ({ kind: k, label: KINDS[k] ?? k, ...v })).sort((a, b) => b.calls - a.calls),
      days: Object.entries(days).map(([d, v]) => ({ day: d, ...v })),
    });
  } catch {
    return res.status(503).json({ error: "AI利用記録を読み込めません（データベース未接続、またはマイグレーション前）" });
  }
}
