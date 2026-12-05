// AWS Lambda: oricham_product
// 画像生成（OpenAI）を30秒の制限なしで実行する。Lambda関数URL（認証なし＋署名トークンで保護）から呼ぶ。
// モデル名が gemini で始まるときは Gemini、それ以外は OpenAI を呼ぶ。
// 環境変数: OPENAI_API_KEY（OpenAIのキー） / GEMINI_API_KEY（Geminiのキー） / LAMBDA_SECRET（Amplifyと同じ値） / ALLOWED_ORIGIN（例: https://main.d11nyfjjwn7ds6.amplifyapp.com）
import crypto from "node:crypto";

const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 32);
const sign = (secret, base) => crypto.createHmac("sha256", secret).update(base).digest("hex");

function verify(token, prompt) {
  const secret = process.env.LAMBDA_SECRET;
  const p = String(token ?? "").split(".");
  if (!secret || p.length !== 6) return null;
  const base = p.slice(0, 5).join(".");
  const a = Buffer.from(sign(secret, base));
  const b = Buffer.from(p[5]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const [exp, model, quality, size, ph] = p;
  if (Number(exp) < Date.now() || ph !== hash(prompt)) return null; // 期限切れ・指示の改ざんは拒否
  return { model: Buffer.from(model, "base64url").toString(), quality, size };
}

function toBlob(dataUrl) {
  const m = /^data:(image\/[a-z+.-]+);base64,(.*)$/i.exec(dataUrl);
  if (!m) throw new Error("画像の形式が正しくありません");
  return new Blob([Buffer.from(m[2], "base64")], { type: m[1] });
}

export const handler = async (event) => {
  const origin = process.env.ALLOWED_ORIGIN || "*";
  const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST,OPTIONS", "Content-Type": "application/json" };
  const out = (code, obj) => ({ statusCode: code, headers, body: JSON.stringify(obj) });
  const method = event.requestContext?.http?.method;
  if (method === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (method !== "POST") return out(405, { error: "Method Not Allowed" });

  let b;
  try { b = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString() : event.body); } catch { return out(400, { error: "bad request" }); }
  const job = verify(b.token, String(b.prompt ?? ""));
  if (!job) return out(403, { error: "認証に失敗しました。ページを開き直してもう一度お試しください" });
  const images = (Array.isArray(b.images) ? b.images : []).slice(0, 3);
  if (!images.length) return out(400, { error: "画像がありません" });
  if (/^gemini-/.test(job.model)) return gemini(out, job, String(b.prompt), images);
  const key = process.env.OPENAI_API_KEY;
  if (!key) return out(501, { error: "AIの接続設定に問題があります。管理者にお知らせください" });

  try {
    const form = new FormData();
    form.append("model", job.model);
    form.append("prompt", String(b.prompt));
    form.append("size", job.size);
    form.append("quality", job.quality);
    form.append("n", "1");
    images.forEach((d, i) => form.append("image[]", toBlob(d), `img${i}.${d.startsWith("data:image/png") ? "png" : "jpg"}`));
    if (typeof b.mask === "string" && b.mask.startsWith("data:image/png")) form.append("mask", toBlob(b.mask), "mask.png"); // 足りない背景の描き足し（透明な部分だけを描く）
    const r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
    const data = await r.json();
    if (!r.ok) return out(502, { error: jaError(data?.error?.message), usage: data?.usage });
    const img = data?.data?.[0]?.b64_json;
    if (!img) return out(502, { error: "画像が生成されませんでした" });
    return out(200, { image: `data:image/png;base64,${img}`, usage: data.usage });
  } catch (e) {
    return out(502, { error: jaError(e instanceof Error ? e.message : "") });
  }
};

/** Gemini（Nano Banana）で画像→画像。Gemini 3 Pro は2K（既定の約2倍の解像度）で出す */
async function gemini(out, job, prompt, images) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return out(501, { error: "AIの接続設定に問題があります。管理者にお知らせください" });
  try {
    const parts = [{ text: prompt }];
    for (const d of images) {
      const m = /^data:(image\/(?:png|jpeg|webp));base64,(.*)$/i.exec(d);
      if (!m) throw new Error("画像の形式が正しくありません");
      parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
    }
    // 応答の上限（約6MB）に収まらない大きさになったら、1Kで作り直す
    const call = async (size) => {
      const imageConfig = { aspectRatio: "3:2" };
      if (size) imageConfig.imageSize = size;
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${job.model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseModalities: ["IMAGE"], imageConfig } }),
      });
      return { r, j: await r.json() };
    };
    let size = job.model === "gemini-3-pro-image" ? "2K" : "";
    let { r, j } = await call(size);
    let p = j?.candidates?.[0]?.content?.parts?.find((x) => x.inlineData?.data);
    if (r.ok && p && size && p.inlineData.data.length > 5_600_000) {
      ({ r, j } = await call("1K"));
      p = j?.candidates?.[0]?.content?.parts?.find((x) => x.inlineData?.data);
    }
    if (!r.ok) return out(502, { error: jaError(j?.error?.message) });
    if (!p) return out(502, { error: "画像が生成されませんでした" });
    const u = j.usageMetadata;
    return out(200, { image: `data:${p.inlineData.mimeType || "image/png"};base64,${p.inlineData.data}`, usage: u ? { input_tokens: u.promptTokenCount, output_tokens: u.candidatesTokenCount, total_tokens: u.totalTokenCount } : undefined });
  } catch (e) {
    return out(502, { error: jaError(e instanceof Error ? e.message : "") });
  }
}

function jaError(m) {
  const t = String(m ?? "");
  if (/safety system|safety_violations|content_policy|moderation/i.test(t)) return "AIの安全基準により、この内容では生成できませんでした。写真・プロンプト（言葉づかい）・文字を変えてお試しください";
  if (/rate limit|too many requests/i.test(t)) return "AIが混み合っています。しばらく待ってからもう一度お試しください";
  if (/billing|quota|insufficient/i.test(t)) return "AIの利用上限に達しているため生成できません。管理者にお知らせください";
  if (/api key|incorrect api|invalid_api_key|unauthorized/i.test(t)) return "AIの接続設定に問題があります。管理者にお知らせください";
  if (/image.*(size|large|invalid|format|decode)|unsupported/i.test(t)) return "画像を読み込めませんでした。別の画像でお試しください";
  return "生成に失敗しました。時間をおいてもう一度お試しください";
}
