import type { NextApiRequest, NextApiResponse } from "next";
import { NO_IMAGE_MODEL, pickImageModel } from "../../lib/openaiModel";
import { clientIp, guardAi } from "../../lib/ipGuard";
import { logAiUsage, type OpenAiUsage } from "../../lib/aiUsage";

/**
 * AIで写真の背景を除去するAPI。OPENAI_API_KEY が設定されているときだけ動く。
 * 入力: { image: "data:image/(png|jpeg);base64,..." } / 出力: { image: "data:image/png;base64,..."（背景透過）}
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(501).json({ error: "AI背景除去が未設定です（OPENAI_API_KEY）" });
  if (!(await guardAi(req, res))) return;
  const ip = clientIp(req);

  const src = String((req.body as { image?: string } | undefined)?.image ?? "");
  const m = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(src);
  if (!m) return res.status(400).json({ error: "画像の形式が正しくありません" });
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 4 * 1024 * 1024) return res.status(413).json({ error: "画像が大きすぎます" });

  const model = await pickImageModel(key);
  if (!model) return res.status(503).json({ error: NO_IMAGE_MODEL });
  const started = Date.now();
  try {
    const form = new FormData();
    form.append("model", model);
    form.append("image", new Blob([buf], { type: m[1] }), m[1] === "image/png" ? "photo.png" : "photo.jpg");
    form.append(
      "prompt",
      "Remove the background completely and keep only the main subject (person or object) exactly as it is: same pose, same colors, same details, no changes to the subject. Output with a transparent background.",
    );
    form.append("background", "transparent");
    form.append("output_format", "png");
    form.append("quality", "high");
    let r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
    if (r.status === 400) {
      // モデルによっては一部の指定（透過・入力忠実度）に対応していないので、最小限の指定でもう一度試す
      const f2 = new FormData();
      f2.append("model", model);
      f2.append("image", new Blob([buf], { type: m[1] }), m[1] === "image/png" ? "photo.png" : "photo.jpg");
      f2.append("prompt", String(form.get("prompt")) + " The background must be a plain pure white (#ffffff) fill with no shadows.");
      f2.append("quality", "high");
      f2.append("output_format", "png");
      r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: f2 });
    }
    const data = (await r.json()) as { data?: { b64_json?: string }[]; usage?: OpenAiUsage; error?: { message?: string } };
    const b64 = data.data?.[0]?.b64_json;
    await logAiUsage({ ip, model, kind: "removebg", ok: r.ok && !!b64, usage: data.usage, images: b64 ? 1 : 0, started, error: r.ok ? undefined : data.error?.message });
    if (!r.ok) return res.status(502).json({ error: data.error?.message ?? "背景除去に失敗しました" });
    if (!b64) return res.status(502).json({ error: "結果を受け取れませんでした" });
    return res.status(200).json({ image: `data:image/png;base64,${b64}` });
  } catch (e) {
    await logAiUsage({ ip, model, kind: "removebg", ok: false, started, error: e instanceof Error ? e.message : "error" });
    return res.status(502).json({ error: e instanceof Error ? e.message : "背景除去に失敗しました" });
  }
}

export const config = { api: { bodyParser: { sizeLimit: "6mb" }, responseLimit: false }, maxDuration: 120 };
