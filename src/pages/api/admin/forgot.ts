import type { NextApiRequest, NextApiResponse } from "next";
import crypto from "node:crypto";
import { prisma } from "../../../lib/prisma";
import { mailConfigured, sendMail } from "../../../lib/mailer";

const hits = new Map<string, number[]>();

/** パスワード再設定メールの送信。登録の有無は答えない（常に同じ応答） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 15 * 60_000);
  if (recent.length >= 5) return res.status(429).json({ error: "しばらくしてからお試しください" });
  hits.set(ip, [...recent, now]);

  const id = String((req.body ?? {}).id ?? "").trim();
  const ok = { ok: true, message: "登録されているメールアドレスの場合、再設定用のメールを送信しました。" };
  if (!id) return res.status(200).json(ok);
  if (!mailConfigured()) return res.status(503).json({ error: "メール送信が未設定です（SMTP_HOST / MAIL_FROM）" });

  try {
    const user = await prisma.adminUser.findFirst({ where: { OR: [{ username: id }, { email: id }] } });
    const to = user?.email ?? (user && user.username.includes("@") ? user.username : null);
    if (user && to) {
      const token = crypto.randomBytes(32).toString("hex");
      await prisma.passwordReset.create({
        data: { userId: user.id, tokenHash: crypto.createHash("sha256").update(token).digest("hex"), expiresAt: new Date(now + 30 * 60_000) },
      });
      const base = process.env.SITE_URL || `https://${req.headers.host}`;
      await sendMail(
        to,
        "【AIオリシャンメーカー】パスワード再設定のご案内",
        `管理者パスワードの再設定を受け付けました。\n30分以内に、次のリンクから新しいパスワードを設定してください。\n\n${base}/admin/reset?token=${token}\n\n心当たりがない場合は、このメールを破棄してください。`,
      );
    }
  } catch (e) {
    console.error("forgot error", e);
    return res.status(503).json({ error: "送信できませんでした。しばらくしてからお試しください" });
  }
  return res.status(200).json(ok);
}
