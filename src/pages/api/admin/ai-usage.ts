import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "../../../lib/adminRole";


type Period = "day" | "week" | "month" | "year";
const SPAN: Record<Period, number> = { day: 30, week: 12, month: 12, year: 5 };
const ymd = (d: Date) => d.toISOString().slice(0, 10);
/** 日本時間で、期間ごとの区切りの先頭日（YYYY-MM-DD）を新しい順の数だけ作る */
function bucketKeys(period: Period): string[] {
  const j = new Date(Date.now() + 9 * 3600000);
  const base = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate()));
  const out: string[] = [];
  for (let i = SPAN[period] - 1; i >= 0; i--) {
    const d = new Date(base);
    if (period === "day") d.setUTCDate(d.getUTCDate() - i);
    else if (period === "week") { d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - i * 7); } // 月曜始まり
    else if (period === "month") { d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i); }
    else { d.setUTCMonth(0, 1); d.setUTCFullYear(d.getUTCFullYear() - i); }
    out.push(ymd(d));
  }
  return out;
}
/** いまの区切り（今日・今週・今月・今年）が、どれだけ進んだか（0〜1）。見込みの計算に使う（日本時間） */
function progressOf(period: Period): number {
  const j = new Date(Date.now() + 9 * 3600000);
  const y = j.getUTCFullYear(), m = j.getUTCMonth(), d = j.getUTCDate();
  const dayFrac = (j.getUTCHours() * 60 + j.getUTCMinutes()) / 1440;
  let p: number;
  if (period === "day") p = dayFrac;
  else if (period === "week") p = (((j.getUTCDay() + 6) % 7) + dayFrac) / 7;
  else if (period === "month") p = (d - 1 + dayFrac) / new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  else p = ((Date.UTC(y, m, d) - Date.UTC(y, 0, 1)) / 86400000 + dayFrac) / ((Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 86400000);
  return Math.min(1, Math.max(0.02, p));
}
async function series(period: Period) {
  const keys = bucketKeys(period);
  const since = new Date(new Date(keys[0] + "T00:00:00Z").getTime() - 9 * 3600000);
  const rows = await prisma.$queryRaw<{ bucket: string; calls: number; tokens: number; fails: number; inp: number; outp: number }[]>(Prisma.sql`
    SELECT to_char(date_trunc(${Prisma.raw(`'${period}'`)}, ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Tokyo')), 'YYYY-MM-DD') AS bucket,
           COUNT(*)::float8 AS calls, COALESCE(SUM("totalTokens"), 0)::float8 AS tokens, COUNT(*) FILTER (WHERE NOT "ok")::float8 AS fails,
           COALESCE(SUM("inputTokens"), 0)::float8 AS inp, COALESCE(SUM("outputTokens"), 0)::float8 AS outp
    FROM "AiUsage" WHERE "createdAt" >= ${since} GROUP BY 1`);
  const m = new Map(rows.map((r) => [r.bucket, r]));
  const pin = Number(process.env.AI_PRICE_INPUT_PER_M) || 10;
  const pout = Number(process.env.AI_PRICE_OUTPUT_PER_M) || 40;
  const rate = Number(process.env.USD_JPY) || 150;
  return keys.map((k) => {
    const r = m.get(k);
    return { key: k, calls: Number(r?.calls ?? 0), tokens: Number(r?.tokens ?? 0), fails: Number(r?.fails ?? 0), yen: Math.round(((Number(r?.inp ?? 0) * pin + Number(r?.outp ?? 0) * pout) / 1e6) * rate) };
  });
}

const KINDS: Record<string, string> = { image: "画像作成", scene: "背景の合成（旧）", text: "文字入れ（旧）", background: "背景の生成（旧）", removebg: "背景の除去（旧）" };

/** AI利用状況（回数・使用トークン）の集計。今日／今月／累計、種類別、直近30日の推移 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "PUT") return res.status(405).json({ error: "Method Not Allowed" });
  if (!(await requireAdmin(req, res))) return;
  if (req.method === "PUT") {
    // OpenAIの管理用キーを保存（空で削除）。環境変数が無い場合の代わりに使う
    const k = String((req.body ?? {}).adminKey ?? "").trim();
    if (k && !/^sk-[A-Za-z0-9_\-]{20,}$/.test(k)) return res.status(400).json({ error: "キーの形式が正しくありません（sk-…で始まる管理用キー）" });
    if (!k) await prisma.appSetting.deleteMany({ where: { key: "openai_admin_key" } });
    else await prisma.appSetting.upsert({ where: { key: "openai_admin_key" }, create: { key: "openai_admin_key", value: k }, update: { value: k } });
    return res.status(200).json({ ok: true });
  }
  try {
    const q = String(req.query.period ?? "");
    if (q) {
      if (!["day", "week", "month", "year"].includes(q)) return res.status(400).json({ error: "period が不正です" });
      return res.status(200).json({ period: q, series: await series(q as Period), progress: progressOf(q as Period) });
    }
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
    // 概算（記録したトークン × 単価）。単価は環境変数で変更できる（USD / 100万トークン）
    const pin = Number(process.env.AI_PRICE_INPUT_PER_M) || 10;
    const pout = Number(process.env.AI_PRICE_OUTPUT_PER_M) || 40;
    const rate = Number(process.env.USD_JPY) || 150;
    const est = (a: { input: number; output: number }) => (a.input * pin + a.output * pout) / 1e6;
    const price = { inputPerM: pin, outputPerM: pout, usdJpy: rate };

    // 実際の利用額（OpenAIのCosts API。管理用キー OPENAI_ADMIN_KEY が必要）
    let actual: { usd: number; days: { day: string; usd: number }[] } | null = null;
    let actualError = "";
    const adminKey = process.env.OPENAI_ADMIN_KEY || (await prisma.appSetting.findUnique({ where: { key: "openai_admin_key" } }))?.value || "";
    if (adminKey) {
      try {
        const r = await fetch("https://api.openai.com/v1/organization/costs?start_time=" + Math.floor(monthStart.getTime() / 1000) + "&bucket_width=1d&limit=31", { headers: { Authorization: "Bearer " + adminKey } });
        const j = (await r.json()) as { data?: { start_time: number; results?: { amount?: { value?: number } }[] }[]; error?: { message?: string } };
        if (!r.ok) actualError = j.error?.message ?? "取得に失敗しました（" + r.status + "）";
        else {
          const dd = (j.data ?? []).map((b) => ({ day: new Date(b.start_time * 1000 + 9 * 3600000).toISOString().slice(0, 10), usd: (b.results ?? []).reduce((t, x) => t + (x.amount?.value ?? 0), 0) }));
          actual = { usd: dd.reduce((t, d) => t + d.usd, 0), days: dd };
        }
      } catch (e) {
        actualError = e instanceof Error ? e.message : "取得に失敗しました";
      }
    }
    return res.status(200).json({
      price,
      forecast: { progress: progressOf("month"), monthUsd: est(month) / progressOf("month") },
      estimate: { todayUsd: est(today), monthUsd: est(month), totalUsd: est({ input: all._sum.inputTokens ?? 0, output: all._sum.outputTokens ?? 0 }) },
      actual, actualError, actualConfigured: !!adminKey,
      today, month,
      total: { calls: all._count._all, tokens: all._sum.totalTokens ?? 0, input: all._sum.inputTokens ?? 0, output: all._sum.outputTokens ?? 0 },
      byKind: Object.entries(byKind).map(([k, v]) => ({ kind: k, label: KINDS[k] ?? k, ...v })).sort((a, b) => b.calls - a.calls),
      days: Object.entries(days).map(([d, v]) => ({ day: d, ...v })),
    });
  } catch {
    return res.status(503).json({ error: "AI利用記録を読み込めません（データベース未接続、またはマイグレーション前）" });
  }
}
