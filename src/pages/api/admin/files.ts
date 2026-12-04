import type { NextApiRequest, NextApiResponse } from "next";
import { readLocal, safeKey, storageDriver, viewUrl } from "../../../lib/storage";

/** 管理者専用の画像配信（middlewareで認証済み）。s3 の場合は署名付きURLへリダイレクト */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const key = safeKey(String(req.query.key ?? ""));
    if (storageDriver() === "s3") return res.redirect(302, await viewUrl(key));
    const buf = await readLocal(key);
    const ext = key.split(".").pop() ?? "";
    const types: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", pdf: "application/pdf", svg: "image/svg+xml" };
    res.setHeader("Content-Type", types[ext] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=300");
    return res.status(200).send(buf);
  } catch {
    return res.status(404).json({ error: "Not Found" });
  }
}
