import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "./prisma";
import { sessionUser } from "./adminAuth";

/** 権限を付与できる「親」アカウント。ID が admin、または環境変数 ADMIN_USER のアカウント（常に管理者） */
export const isRootUser = (u: string | null): boolean => !!u && (u === "admin" || u === (process.env.ADMIN_USER ?? "\u0000"));

export type Role = { user: string | null; admin: boolean; root: boolean };

export async function roleOf(user: string | null): Promise<Role> {
  if (!user) return { user, admin: false, root: false };
  if (isRootUser(user)) return { user, admin: true, root: true };
  try {
    const u = await prisma.adminUser.findUnique({ where: { username: user }, select: { isAdmin: true } });
    return { user, admin: !!u?.isAdmin, root: false };
  } catch {
    return { user, admin: false, root: false };
  }
}

/** 管理者権限が必要な API の入口。権限がなければ 403 を返して false */
export async function requireAdmin(req: NextApiRequest, res: NextApiResponse): Promise<boolean> {
  const role = await roleOf(sessionUser(req.headers.cookie));
  if (role.admin) return true;
  res.status(403).json({ error: "この操作は管理者権限が必要です" });
  return false;
}
