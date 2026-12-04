import type { NextApiRequest, NextApiResponse } from "next";
import crypto from "node:crypto";
import { prisma } from "../../../lib/prisma";
import { MIN_PASSWORD_LENGTH, hashPassword } from "../../../lib/password";

/** メールのリンク（トークン）で新しいパスワードを設定 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  const { token, password } = (req.body ?? {}) as { token?: string; password?: string };
  if (!token || typeof password !== "string") return res.status(400).json({ error: "リンクが正しくありません" });
  if (password.length < MIN_PASSWORD_LENGTH) return res.status(400).json({ error: `パスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください` });
  try {
    const row = await prisma.passwordReset.findUnique({ where: { tokenHash: crypto.createHash("sha256").update(token).digest("hex") } });
    if (!row || row.usedAt || row.expiresAt < new Date()) return res.status(400).json({ error: "リンクの有効期限が切れています。もう一度メールを送信してください" });
    await prisma.$transaction([
      prisma.adminUser.update({ where: { id: row.userId }, data: { passwordHash: await hashPassword(password) } }),
      prisma.passwordReset.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    ]);
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
