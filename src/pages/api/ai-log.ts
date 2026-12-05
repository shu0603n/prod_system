import type { NextApiRequest, NextApiResponse } from "next";
import { logAiUsage } from "../../lib/aiUsage";
import { clientIp } from "../../lib/ipGuard";
import { verifyLambdaToken } from "../../lib/lambdaToken";

/** Lambda経由でAI生成したあとの利用記録（署名付きトークンを持つ呼び出しだけ受け付ける） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  const b = (req.body ?? {}) as { token?: string; kind?: string; ok?: boolean; usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number }; ms?: number; error?: string };
  const job = verifyLambdaToken(String(b.token ?? ""));
  if (!job) return res.status(403).json({ error: "invalid token" });
  const kind = b.kind === "text" ? "text" : b.kind === "image" ? "image" : "scene";
  await logAiUsage({ ip: clientIp(req), model: job.model, kind, ok: !!b.ok, usage: b.usage, images: b.ok ? 1 : 0, started: Date.now() - Math.min(Math.max(0, Number(b.ms) || 0), 15 * 60 * 1000), error: b.error });
  return res.status(200).json({ ok: true });
}
