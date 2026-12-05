import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "./prisma";

/** IP制限の設定（管理画面で変更。AppSetting の "ipguard"） */
export type GuardSettings = { enabled: boolean; max: number; windowMin: number; blockMin: number };
export const DEFAULT_GUARD: GuardSettings = { enabled: true, max: 30, windowMin: 10, blockMin: 60 };

export function clientIp(req: NextApiRequest): string {
  const xf = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
  return (xf || req.socket.remoteAddress || "").replace(/^::ffff:/, "");
}

const toNum = (ip: string) => {
  const p = ip.split(".").map(Number);
  return p.length === 4 && p.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) ? ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3] : null;
};
/** 単一IP、またはIPv4のCIDRに一致するか */
export function ipMatches(rule: string, ip: string): boolean {
  if (rule === ip) return true;
  const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/.exec(rule);
  if (!m) return false;
  const a = toNum(m[1]), b = toNum(ip), bits = Number(m[2]);
  if (a === null || b === null || bits > 32) return false;
  if (bits === 0) return true;
  const mask = (0xffffffff << (32 - bits)) >>> 0;
  return ((a & mask) >>> 0) === ((b & mask) >>> 0);
}
/** 管理画面で入力されたIP（単一 or CIDR）として正しいか */
export function validIpRule(v: string): boolean {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v)) return toNum(v) !== null;
  if (/^\d+\.\d+\.\d+\.\d+\/\d{1,2}$/.test(v)) return toNum(v.split("/")[0]) !== null && Number(v.split("/")[1]) <= 32;
  return /^[0-9a-fA-F:]+$/.test(v) && v.includes(":") && v.length <= 45; // IPv6（単一）
}

type Cache = { at: number; settings: GuardSettings; rules: { ip: string; kind: string; expiresAt: Date | null }[] };
let cache: Cache | null = null;
export const clearGuardCache = () => { cache = null; };

async function load(): Promise<Cache> {
  if (cache && Date.now() - cache.at < 15000) return cache;
  const [row, rules] = await Promise.all([
    prisma.appSetting.findUnique({ where: { key: "ipguard" } }),
    prisma.ipRule.findMany({ select: { ip: true, kind: true, expiresAt: true } }),
  ]);
  let settings = DEFAULT_GUARD;
  try { if (row) settings = { ...DEFAULT_GUARD, ...(JSON.parse(row.value) as Partial<GuardSettings>) }; } catch { /* 既定値 */ }
  cache = { at: Date.now(), settings, rules };
  return cache;
}
export async function loadGuardSettings(): Promise<GuardSettings> { return (await load()).settings; }

const mem = new Map<string, number[]>(); // DBが使えないときの簡易制限（10分で60回）
const deny = (res: NextApiResponse, status: number, msg: string) => { res.status(status).json({ error: msg }); return false; };

/**
 * AI系APIの入口で呼ぶ。許可リスト→通過 / ブロックリスト→403 / 短時間に大量アクセス→自動でブロックして429。
 * DBが使えないときは簡易制限だけで通す（止めない）。通れば true、止めたら（応答済みで）false
 */
export async function guardAi(req: NextApiRequest, res: NextApiResponse): Promise<boolean> {
  const ip = clientIp(req);
  if (!ip) return true;
  try {
    const c = await load();
    const now = Date.now();
    const live = c.rules.filter((r) => !r.expiresAt || r.expiresAt.getTime() > now);
    if (live.some((r) => r.kind === "ALLOW" && ipMatches(r.ip, ip))) return true;
    if (live.some((r) => r.kind === "BLOCK" && ipMatches(r.ip, ip))) return deny(res, 403, "このIPアドレスからのAI利用は制限されています");
    const s = c.settings;
    if (!s.enabled) return true;
    const count = await prisma.aiUsage.count({ where: { ip, createdAt: { gte: new Date(now - s.windowMin * 60000) } } });
    if (count >= s.max) {
      const expiresAt = s.blockMin > 0 ? new Date(now + s.blockMin * 60000) : null;
      await prisma.ipRule.upsert({
        where: { ip },
        create: { ip, kind: "BLOCK", auto: true, expiresAt, note: `${s.windowMin}分間に${count}回のアクセス（自動ブロック）` },
        update: { kind: "BLOCK", auto: true, expiresAt, note: `${s.windowMin}分間に${count}回のアクセス（自動ブロック）` },
      });
      clearGuardCache();
      return deny(res, 429, "短時間にアクセスが集中したため、このIPアドレスを一時的に制限しました");
    }
    return true;
  } catch {
    const now = Date.now();
    const recent = (mem.get(ip) ?? []).filter((t) => now - t < 600000);
    if (recent.length >= 60) return deny(res, 429, "しばらくしてからもう一度お試しください");
    mem.set(ip, [...recent, now]);
    return true;
  }
}
