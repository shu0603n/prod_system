import type { NextApiRequest, NextApiResponse } from "next";
import { logAiUsage, type OpenAiUsage } from "../../lib/aiUsage";

/**
 * AI合成API（画像→画像）。OpenAI の画像編集API（gpt-image-1）に、写真・背景イメージ・（生成済みの画像）を渡して合成する。
 *  mode "scene": 写真 + 背景イメージ → 人物と背景を合成した画像（文字なし）
 *  mode "text" : ②の合成画像 + 文字情報 → 文字入りの完成画像
 * OPENAI_API_KEY 未設定なら 501（画面側は簡易合成にフォールバック）。公開エンドポイントなので簡易レート制限あり。
 */
const hits = new Map<string, number[]>();
const MAX_IMAGES = 3;
const MAX_BYTES = 4 * 1024 * 1024;

const LAYOUT: Record<string, string> = {
  arch: "文字は人物の頭の上に沿って弧を描くアーチ状に配置する",
  rise: "文字は右上がりに斜めに配置する",
  vertical: "文字は画像の右側に縦書きで配置する",
  auto: "文字の配置は構図に合わせて最も見栄えのする位置にする",
};

function toBlob(dataUrl: string): Blob {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new Error("画像の形式が不正です");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > MAX_BYTES) throw new Error("画像が大きすぎます");
  return new Blob([buf], { type: `image/${m[1]}` });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(501).json({ error: "AI画像生成が未設定です（OPENAI_API_KEY）" });

  const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 600000);
  if (recent.length >= 20) return res.status(429).json({ error: "しばらくしてからもう一度お試しください" });
  hits.set(ip, [...recent, now]);

  const b = (req.body ?? {}) as { mode?: string; images?: string[]; prompt?: string; text?: string; layout?: string; colors?: string[]; moods?: string[]; style?: string };
  const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
  const images = (Array.isArray(b.images) ? b.images : []).slice(0, MAX_IMAGES);
  if (!images.length) return res.status(400).json({ error: "画像がありません" });

  let prompt: string;
  if (b.mode === "text") {
    const text = clip(b.text, 120);
    if (!text) return res.status(400).json({ error: "文字を入力してください" });
    prompt = [
      "この画像（シャンパンボトル用ラベルのデザイン）を、構図・人物・背景はそのまま維持して、文字を追加した完成デザインにしてください。",
      `追加する文字（一字一句この通りに、誤字なく）: 「${text}」`,
      LAYOUT[b.layout ?? "auto"] ?? LAYOUT.auto,
      `文字の雰囲気: ${clip(b.style, 200) || "背景・雰囲気に自動で合わせる（華やかで読みやすく、縁取りや輝きを付ける）"}`,
      "人物の顔を隠さないこと。画像の端ぎりぎりに文字を置かないこと。",
    ].join("\n");
  } else {
    prompt = [
      "1枚目は人物（または被写体・ロゴ）の写真、2枚目以降は背景の雰囲気の参考イメージです。",
      "人物をそのまま（顔・服装を変えずに）使い、参考イメージの世界観・色味・光の表現で背景を作って、自然に合成した横長のシャンパンボトルラベル用の画像にしてください。",
      "画像の中に文字・ロゴ・透かしは入れないでください。人物はやや中央寄りに、上部に文字を入れる余白を残してください。",
      b.colors?.length ? `色味: ${b.colors.map((c) => clip(c, 20)).join("・")}` : "",
      b.moods?.length ? `雰囲気: ${b.moods.map((c) => clip(c, 20)).join("・")}` : "",
      clip(b.prompt, 300) ? `追加の指示: ${clip(b.prompt, 300)}` : "",
    ].filter(Boolean).join("\n");
  }

  const started = Date.now();
  const kind = b.mode === "text" ? "text" : "scene";
  try {
    const form = new FormData();
    form.append("model", "gpt-image-1");
    form.append("prompt", prompt);
    form.append("size", "1536x1024");
    form.append("quality", "medium");
    form.append("n", "1");
    images.forEach((d, i) => form.append("image[]", toBlob(d), `img${i}.${d.startsWith("data:image/png") ? "png" : "jpg"}`));
    const r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
    const data = (await r.json()) as { data?: { b64_json?: string }[]; usage?: OpenAiUsage; error?: { message?: string } };
    if (!r.ok) { await logAiUsage({ kind, ok: false, usage: data.usage, started, error: data.error?.message }); return res.status(502).json({ error: data.error?.message ?? "生成に失敗しました" }); }
    const img = data.data?.[0]?.b64_json;
    await logAiUsage({ kind, ok: !!img, usage: data.usage, images: img ? 1 : 0, started, error: img ? undefined : "画像なし" });
    if (!img) return res.status(502).json({ error: "画像が生成されませんでした" });
    return res.status(200).json({ image: `data:image/png;base64,${img}` });
  } catch (e) {
    await logAiUsage({ kind, ok: false, started, error: e instanceof Error ? e.message : "error" });
    return res.status(502).json({ error: e instanceof Error ? e.message : "生成に失敗しました" });
  }
}

export const config = { api: { bodyParser: { sizeLimit: "12mb" } }, maxDuration: 120 };
