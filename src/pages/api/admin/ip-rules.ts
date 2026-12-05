import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { requireAdmin } from "../../../lib/adminRole";
import { clearGuardCache, DEFAULT_GUARD, loadGuardSettings, validIpRule, type GuardSettings } from "../../../lib/ipGuard";

const NAMES_KEY = "ipnames";
async function loadNames(): Promise<Record<string, string>> {
  const row = await prisma.appSetting.findUnique({ where: { key: NAMES_KEY } });
  try { return row ? (JSON.parse(row.value) as Record<string, string>) : {}; } catch { return {}; }
}

/** IPの許可/ブロックリストと、大量アクセスの自動ブロック設定（管理者のみ） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await requireAdmin(req, res))) return;
  try {
    if (req.method === "GET") {
      const since = new Date(Date.now() - 24 * 3600000);
      const [rules, top, settings, names] = await Promise.all([
        prisma.ipRule.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
        prisma.aiUsage.groupBy({ by: ["ip"], where: { createdAt: { gte: since }, ip: { not: null } }, _count: { _all: true }, _max: { createdAt: true }, orderBy: { _count: { ip: "desc" } }, take: 20 }),
        loadGuardSettings(),
        loadNames(),
      ]);
      return res.status(200).json({
        settings,
        names,
        rules: rules.map((r) => ({ id: r.id, ip: r.ip, kind: r.kind, note: r.note, auto: r.auto, expiresAt: r.expiresAt, createdAt: r.createdAt })),
        top: top.map((t) => ({ ip: t.ip, calls: t._count._all, last: t._max.createdAt })),
      });
    }
    if (req.method === "POST") {
      const b = (req.body ?? {}) as { ip?: string; kind?: string; note?: string; minutes?: number };
      const ip = String(b.ip ?? "").trim();
      const kind = b.kind === "ALLOW" ? "ALLOW" : b.kind === "BLOCK" ? "BLOCK" : "";
      if (!kind) return res.status(400).json({ error: "種類（許可/ブロック）が不正です" });
      if (!validIpRule(ip)) return res.status(400).json({ error: "IPアドレスの形式が正しくありません（例: 203.0.113.5 または 203.0.113.0/24）" });
      const minutes = Number(b.minutes) > 0 ? Math.min(Math.floor(Number(b.minutes)), 525600) : 0;
      const data = { kind, auto: false, note: String(b.note ?? "").trim().slice(0, 200) || null, expiresAt: minutes ? new Date(Date.now() + minutes * 60000) : null };
      await prisma.ipRule.upsert({ where: { ip }, create: { ip, ...data }, update: data });
      clearGuardCache();
      return res.status(200).json({ ok: true });
    }
    if (req.method === "PUT") {
      const b = (req.body ?? {}) as Partial<GuardSettings>;
      const clamp = (v: unknown, min: number, max: number, d: number) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.floor(Number(v)))) : d);
      const s: GuardSettings = {
        enabled: b.enabled !== false,
        max: clamp(b.max, 1, 100000, DEFAULT_GUARD.max),
        windowMin: clamp(b.windowMin, 1, 1440, DEFAULT_GUARD.windowMin),
        blockMin: clamp(b.blockMin, 0, 525600, DEFAULT_GUARD.blockMin),
      };
      await prisma.appSetting.upsert({ where: { key: "ipguard" }, create: { key: "ipguard", value: JSON.stringify(s) }, update: { value: JSON.stringify(s) } });
      clearGuardCache();
      return res.status(200).json({ ok: true, settings: s });
    }
    if (req.method === "PATCH") {
      // IPアドレスに名前（わかりやすい呼び名）を付ける。空にすると名前を消す
      const b = (req.body ?? {}) as { ip?: string; name?: string };
      const ip = String(b.ip ?? "").trim();
      if (!ip || ip.length > 64) return res.status(400).json({ error: "IPアドレスが不正です" });
      const names = await loadNames();
      const name = String(b.name ?? "").trim().slice(0, 60);
      if (name) names[ip] = name; else delete names[ip];
      await prisma.appSetting.upsert({ where: { key: NAMES_KEY }, create: { key: NAMES_KEY, value: JSON.stringify(names) }, update: { value: JSON.stringify(names) } });
      return res.status(200).json({ ok: true });
    }
    if (req.method === "DELETE") {
      const id = Number(req.query.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: "id が不正です" });
      await prisma.ipRule.delete({ where: { id } }).catch(() => undefined);
      clearGuardCache();
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch {
    return res.status(503).json({ error: "IP設定を読み込めません（データベース未接続、またはマイグレーション前）" });
  }
}
