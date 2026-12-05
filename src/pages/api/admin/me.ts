import type { NextApiRequest, NextApiResponse } from "next";
import { sessionUser } from "../../../lib/adminAuth";
import { roleOf } from "../../../lib/adminRole";

/** ログイン中のアカウントと権限（画面の表示切り替え用） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  return res.status(200).json(await roleOf(sessionUser(req.headers.cookie)));
}
