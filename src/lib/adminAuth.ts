/**
 * 管理者セッション（署名付きCookie）。Edge(middleware) と Node(API) の両方で動くよう Web Crypto を使用。
 * トークン形式: <user(URLエンコード)>.<有効期限(秒)>.<HMAC-SHA256(base64url)>
 */
export const ADMIN_COOKIE = "admin_session";
export const SESSION_TTL_SEC = 60 * 60 * 8; // 8時間
export const REMEMBER_TTL_SEC = 60 * 60 * 24 * 30; // 「ログイン情報を保存」時は30日（利用のたびに延長）

const enc = new TextEncoder();

function b64url(buf: ArrayBuffer): string {
  let s = "";
  new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function getSecret(): string {
  const s = process.env.ADMIN_SESSION_SECRET ?? "";
  if (s.length < 16) throw new Error("ADMIN_SESSION_SECRET が未設定、または短すぎます（16文字以上）");
  return s;
}

export async function createSessionToken(user: string, ttl = SESSION_TTL_SEC): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const body = `${encodeURIComponent(user)}.${exp}`;
  return `${body}.${await sign(body, getSecret())}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [user, exp, sig] = parts;
  if (!Number.isFinite(Number(exp)) || Number(exp) < Date.now() / 1000) return false;
  try {
    return safeEqual(sig, await sign(`${user}.${exp}`, getSecret()));
  } catch {
    return false;
  }
}

/** ID/パスワードの照合（タイミング攻撃対策に固定長ハッシュ同士を比較） */
export async function checkCredentials(user: string, password: string): Promise<boolean> {
  const u = process.env.ADMIN_USER ?? "";
  const p = process.env.ADMIN_PASSWORD ?? "";
  if (!u || !p) return false;
  const h = async (v: string) => b64url(await crypto.subtle.digest("SHA-256", enc.encode(v)));
  const [a, b, c, d] = await Promise.all([h(user), h(u), h(password), h(p)]);
  return safeEqual(a, b) && safeEqual(c, d);
}

/** Cookie のトークンからログイン中のユーザー名を取り出す（署名検証は middleware 済み前提） */
export function sessionUser(cookieHeader: string | undefined): string | null {
  const m = new RegExp(`(?:^|; )${ADMIN_COOKIE}=([^;]+)`).exec(cookieHeader ?? "");
  const user = m?.[1]?.split(".")[0];
  return user ? decodeURIComponent(user) : null;
}

/** Cookie のトークンの残り有効秒数 */
export function sessionRemaining(cookieHeader: string | undefined): number {
  const m = new RegExp(`(?:^|; )${ADMIN_COOKIE}=([^;]+)`).exec(cookieHeader ?? "");
  const exp = Number(m?.[1]?.split(".")[1]);
  return Number.isFinite(exp) ? exp - Math.floor(Date.now() / 1000) : 0;
}
