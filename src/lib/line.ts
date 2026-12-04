import crypto from "node:crypto";

/** Webhook の署名検証（X-Line-Signature = HMAC-SHA256(body, channel secret) の base64） */
export function verifySignature(raw: Buffer, signature: string | undefined): boolean {
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret || !signature) return false;
  const mac = crypto.createHmac("sha256", secret).update(raw).digest("base64");
  const a = Buffer.from(mac);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** LIFF の ID トークンを LINE に検証してもらい、userId（sub）と表示名を得る。未設定・不正なら null */
export async function verifyIdToken(idToken: string): Promise<{ userId: string; name: string } | null> {
  const clientId = process.env.LINE_LOGIN_CHANNEL_ID;
  if (!clientId || !idToken) return null;
  try {
    const r = await fetch("https://api.line.me/oauth2/v2.1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ id_token: idToken, client_id: clientId }),
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { sub?: string; name?: string };
    return j.sub ? { userId: j.sub, name: j.name ?? "" } : null;
  } catch {
    return null;
  }
}

/** 友達追加時のプロフィール取得（Messaging API のチャネルアクセストークンが必要） */
export async function fetchProfile(userId: string): Promise<{ displayName: string } | null> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) return null;
  try {
    const r = await fetch(`https://api.line.me/v2/bot/profile/${encodeURIComponent(userId)}`, { headers: { Authorization: `Bearer ${token}` } });
    return r.ok ? ((await r.json()) as { displayName: string }) : null;
  } catch {
    return null;
  }
}
