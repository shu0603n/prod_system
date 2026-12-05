import crypto from "crypto";

/** Lambda（oricham_product）を呼ぶための短時間トークン。Next側で発行し、Lambda側で同じ秘密鍵で検証する */
export type LambdaJob = { exp: number; model: string; quality: string; size: string; ph: string };
const hash = (s: string) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 32);
const sign = (secret: string, base: string) => crypto.createHmac("sha256", secret).update(base).digest("hex");

export function lambdaConfigured() {
  return !!(process.env.AI_LAMBDA_URL && process.env.LAMBDA_SECRET);
}
export function makeLambdaToken(prompt: string, o: { model: string; quality: string; size: string }): { token: string; exp: number } {
  const exp = Date.now() + 5 * 60 * 1000;
  // モデル名に「.」が入る（gpt-image-2.5-flare など）ので、区切りと混ざらないよう base64url にして入れる
  const base = [exp, Buffer.from(o.model).toString("base64url"), o.quality, o.size, hash(prompt)].join(".");
  return { token: base + "." + sign(process.env.LAMBDA_SECRET as string, base), exp };
}
export function verifyLambdaToken(token: string): LambdaJob | null {
  const secret = process.env.LAMBDA_SECRET;
  const p = String(token ?? "").split(".");
  if (!secret || p.length !== 6) return null;
  const base = p.slice(0, 5).join(".");
  const a = Buffer.from(sign(secret, base)), b = Buffer.from(p[5]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const [exp, model, quality, size, ph] = p;
  if (Number(exp) < Date.now()) return null;
  return { exp: Number(exp), model: Buffer.from(model, "base64url").toString(), quality, size, ph };
}
