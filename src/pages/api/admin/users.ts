import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { MIN_PASSWORD_LENGTH, hashPassword } from "../../../lib/password";
import { sessionUser } from "../../../lib/adminAuth";
import { isRootUser, roleOf } from "../../../lib/adminRole";

/** 管理者アカウントの一覧 / 追加 / パスワード変更 / 削除（ログイン必須は middleware で保証） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const me = sessionUser(req.headers.cookie);
  try {
    if (req.method === "GET") {
      const rows = await prisma.adminUser.findMany({
        orderBy: { id: "asc" },
        select: { id: true, username: true, email: true, isAdmin: true, createdAt: true, lastLoginAt: true },
      });
      return res.status(200).json({ users: rows.map((u) => ({ ...u, isAdmin: u.isAdmin || isRootUser(u.username), root: isRootUser(u.username) })), me, role: await roleOf(me) });
    }
    const b = (req.body ?? {}) as { username?: string; password?: string; id?: number; email?: string; isAdmin?: boolean };
    if (req.method === "POST") {
      const username = String(b.username ?? "").trim();
      const password = String(b.password ?? "");
      if (!/^[\w.@-]{3,64}$/.test(username)) return res.status(400).json({ error: "IDは3〜64文字の英数字・._@- で入力してください" });
      if (password.length < MIN_PASSWORD_LENGTH) return res.status(400).json({ error: `パスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください` });
      if (await prisma.adminUser.findUnique({ where: { username } })) return res.status(409).json({ error: "そのIDは既に使われています" });
      const u = await prisma.adminUser.create({ data: { username, passwordHash: await hashPassword(password) } });
      return res.status(201).json({ id: u.id });
    }
    if (req.method === "PUT" && b.isAdmin !== undefined) {
      // 管理者権限を付与・解除できるのは admin アカウントだけ
      if (!(await roleOf(me)).root) return res.status(403).json({ error: "管理者権限を設定できるのは admin アカウントだけです" });
      const t = await prisma.adminUser.findUnique({ where: { id: Number(b.id) } });
      if (!t) return res.status(404).json({ error: "Not Found" });
      if (isRootUser(t.username)) return res.status(400).json({ error: "admin アカウントは常に管理者です" });
      await prisma.adminUser.update({ where: { id: t.id }, data: { isAdmin: Boolean(b.isAdmin) } });
      return res.status(200).json({ ok: true });
    }
    if (req.method === "PUT" && b.email !== undefined) {
      const email = String(b.email).trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "メールアドレスの形式が正しくありません" });
      await prisma.adminUser.update({ where: { id: Number(b.id) }, data: { email: email || null } });
      return res.status(200).json({ ok: true });
    }
    if (req.method === "PUT") {
      const password = String(b.password ?? "");
      if (password.length < MIN_PASSWORD_LENGTH) return res.status(400).json({ error: `パスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください` });
      await prisma.adminUser.update({ where: { id: Number(b.id) }, data: { passwordHash: await hashPassword(password) } });
      return res.status(200).json({ ok: true });
    }
    if (req.method === "DELETE") {
      const id = Number(req.query.id);
      const target = await prisma.adminUser.findUnique({ where: { id } });
      if (!target) return res.status(404).json({ error: "Not Found" });
      if (target.username === me) return res.status(400).json({ error: "ログイン中のアカウントは削除できません" });
      await prisma.adminUser.delete({ where: { id } });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch {
    return res.status(503).json({ error: "データベースに接続できません（アカウント管理にはDBが必要です）" });
  }
}
