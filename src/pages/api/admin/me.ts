import type { NextApiRequest, NextApiResponse } from "next";
import { ADMIN_COOKIE, REMEMBER_TTL_SEC, SESSION_TTL_SEC, createSessionToken, sessionRemaining, sessionUser } from "../../../lib/adminAuth";
import { roleOf } from "../../../lib/adminRole";

/** ログイン中のアカウントと権限（画面の表示切り替え用）。「ログイン情報を保存」のセッションは開くたびに30日へ延長 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const user = sessionUser(req.headers.cookie);
  if (user && sessionRemaining(req.headers.cookie) > SESSION_TTL_SEC) {
    const token = await createSessionToken(user, REMEMBER_TTL_SEC);
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    res.setHeader("Set-Cookie", `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${REMEMBER_TTL_SEC}${secure}`);
  }
  return res.status(200).json(await roleOf(user));
}
