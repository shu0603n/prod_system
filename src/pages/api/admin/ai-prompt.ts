import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "../../../lib/adminRole";
import { DEFAULT_SIMPLE_PROMPT, loadSimplePrompt, saveSimplePrompt } from "../../../lib/aiPrompt";

/** おまかせ（3パターン）のAI指示の取得・保存（管理者のみ） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!(await requireAdmin(req, res))) return;
  if (req.method === "GET") return res.status(200).json({ prompt: await loadSimplePrompt(), default: DEFAULT_SIMPLE_PROMPT });
  if (req.method === "PUT") {
    const v = String((req.body ?? {}).prompt ?? "");
    if (v.length > 6000) return res.status(400).json({ error: "長すぎます（6000文字まで）" });
    await saveSimplePrompt(v);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: "Method Not Allowed" });
}
