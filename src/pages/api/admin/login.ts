import type { NextApiRequest, NextApiResponse } from "next";
import { ADMIN_COOKIE, SESSION_TTL_SEC, checkCredentials, createSessionToken } from "../../../lib/adminAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  const { user, password } = (req.body ?? {}) as { user?: string; password?: string };
  const ok = await checkCredentials(String(user ?? ""), String(password ?? ""));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 600)); // 総当たり対策の遅延（本番は WAF/レート制限も併用）
    return res.status(401).json({ error: "IDまたはパスワードが違います" });
  }
  const token = await createSessionToken(String(user));
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SEC}${secure}`);
  return res.status(200).json({ ok: true });
}
