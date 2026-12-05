import type { NextApiRequest, NextApiResponse } from "next";
import { ADMIN_COOKIE, REMEMBER_TTL_SEC, SESSION_TTL_SEC, checkCredentials, createSessionToken } from "../../../lib/adminAuth";
import { prisma } from "../../../lib/prisma";
import { verifyPassword } from "../../../lib/password";

// 簡易レート制限（同一IPで15分に10回まで。サーバーレスでは各インスタンス単位。本番は WAF も併用）
const attempts = new Map<string, { n: number; reset: number }>();
const LIMIT = 10;
const WINDOW_MS = 15 * 60 * 1000;

function limited(ip: string): boolean {
  const now = Date.now();
  const a = attempts.get(ip);
  if (!a || a.reset < now) {
    attempts.set(ip, { n: 1, reset: now + WINDOW_MS });
    return false;
  }
  a.n += 1;
  return a.n > LIMIT;
}

/** DBの管理者アカウントで照合。DB未接続 / アカウント未登録のときは環境変数の1組にフォールバック */
async function authenticate(user: string, password: string): Promise<boolean> {
  try {
    const count = await prisma.adminUser.count();
    if (count > 0) {
      const u = await prisma.adminUser.findUnique({ where: { username: user } });
      if (!u || !(await verifyPassword(password, u.passwordHash))) return false;
      await prisma.adminUser.update({ where: { id: u.id }, data: { lastLoginAt: new Date() } }).catch(() => undefined);
      return true;
    }
  } catch {
    /* DB未接続 → 環境変数アカウント */
  }
  return checkCredentials(user, password);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim();
  if (limited(ip)) return res.status(429).json({ error: "試行回数が多すぎます。しばらくしてからお試しください" });

  const { user, password, remember } = (req.body ?? {}) as { user?: string; password?: string; remember?: boolean };
  const ok = await authenticate(String(user ?? ""), String(password ?? ""));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 600));
    return res.status(401).json({ error: "IDまたはパスワードが違います" });
  }
  attempts.delete(ip);
  const token = await createSessionToken(String(user), remember ? REMEMBER_TTL_SEC : SESSION_TTL_SEC);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${remember ? REMEMBER_TTL_SEC : SESSION_TTL_SEC}${secure}`);
  return res.status(200).json({ ok: true, user });
}
