import nodemailer from "nodemailer";

/**
 * メール送信（SMTP）。AWS SES を使う場合は SES の SMTP 認証情報を設定する。
 *   SMTP_HOST / SMTP_PORT(既定587) / SMTP_USER / SMTP_PASSWORD / MAIL_FROM
 */
export function mailConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.MAIL_FROM);
}

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const port = Number(process.env.SMTP_PORT ?? 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD ?? "" } : undefined,
  });
  await transport.sendMail({ from: process.env.MAIL_FROM, to, subject, text });
}
