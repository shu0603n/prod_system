import type { NextApiRequest, NextApiResponse } from "next";
import { putObject } from "../../../lib/storage";

export const config = { api: { bodyParser: false } };
const MAX = 4 * 1024 * 1024; // サーバー経由の上限（Amplify のリクエスト上限に収まる範囲）

/** 注文の「その他ファイル」を S3 に保存し、"キー|元のファイル名" を返す（ログイン必須は middleware で保証） */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  try {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) {
      size += (c as Buffer).length;
      if (size > MAX) return res.status(413).json({ error: "ファイルが大きすぎます（1ファイル4MBまで）" });
      chunks.push(c as Buffer);
    }
    const name = decodeURIComponent(String(req.query.name ?? "file")).replace(/[|\r\n]/g, "_").slice(0, 120) || "file";
    const ext = (/\.([A-Za-z0-9]{1,8})$/.exec(name)?.[1] ?? "bin").toLowerCase();
    const key = `order-files/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    await putObject(key, Buffer.concat(chunks), String(req.headers["content-type"] || "application/octet-stream"));
    return res.status(201).json({ entry: `${key}|${name}` });
  } catch {
    return res.status(503).json({ error: "アップロードできませんでした" });
  }
}
