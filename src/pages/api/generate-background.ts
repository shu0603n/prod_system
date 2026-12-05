import type { NextApiRequest, NextApiResponse } from "next";
import { NO_IMAGE_MODEL, pickImageModel } from "../../lib/openaiModel";
import { clientIp, guardAi } from "../../lib/ipGuard";
import { logAiUsage, type OpenAiUsage } from "../../lib/aiUsage";

/**
 * 背景画像生成API。
 * OPENAI_API_KEY が設定されている場合のみ OpenAI Images API で生成する。
 * 未設定なら 501 を返し、クライアント側の簡易生成にフォールバックする。
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(501).json({ error: "AI画像生成が未設定です（OPENAI_API_KEY）" });
  if (!(await guardAi(req, res))) return;
  const ip = clientIp(req);

  const { prompt, taste, n } = (req.body ?? {}) as { prompt?: string; taste?: string; n?: number };
  const text = String(prompt ?? "").slice(0, 400);
  if (!text) return res.status(400).json({ error: "prompt が空です" });
  const count = Math.min(4, Math.max(1, Number(n) || 3));

  const model = await pickImageModel(key);
  if (!model) return res.status(503).json({ error: NO_IMAGE_MODEL });
  const started = Date.now();
  try {
    const r = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        prompt: `シャンパンボトルのラベル用の横長の背景画像。人物・文字・ロゴは入れない。テイスト: ${taste ?? ""}。内容: ${text}`,
        size: "1536x1024",
        quality: "medium",
        n: count,
      }),
    });
    const data = (await r.json()) as { data?: { b64_json?: string }[]; usage?: OpenAiUsage; error?: { message?: string } };
    await logAiUsage({ ip, model, kind: "background", ok: r.ok, usage: data.usage, images: data.data?.length ?? 0, started, error: r.ok ? undefined : data.error?.message });
    if (!r.ok) return res.status(502).json({ error: data.error?.message ?? "生成に失敗しました" });
    const images = (data.data ?? []).map((d) => `data:image/png;base64,${d.b64_json}`);
    return res.status(200).json({ images });
  } catch (e) {
    await logAiUsage({ ip, model, kind: "background", ok: false, started, error: e instanceof Error ? e.message : "error" });
    return res.status(502).json({ error: e instanceof Error ? e.message : "生成に失敗しました" });
  }
}

export const config = { api: { bodyParser: { sizeLimit: "100kb" } } };
