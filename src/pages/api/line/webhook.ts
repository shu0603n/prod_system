import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { fetchProfile, verifySignature } from "../../../lib/line";

export const config = { api: { bodyParser: false } };

/** LINE公式アカウントの Webhook。友達追加（follow）で顧客を自動登録する */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks);
  if (!verifySignature(raw, req.headers["x-line-signature"] as string | undefined)) return res.status(401).json({ error: "invalid signature" });
  try {
    const body = JSON.parse(raw.toString("utf8")) as { events?: { type: string; source?: { userId?: string } }[] };
    for (const ev of body.events ?? []) {
      const userId = ev.source?.userId;
      if (ev.type !== "follow" || !userId) continue;
      const exists = await prisma.customer.findUnique({ where: { lineUserId: userId } });
      if (exists) continue;
      const profile = await fetchProfile(userId);
      await prisma.customer.create({ data: { name: profile?.displayName || "LINE友達", media: "LINE", lineUserId: userId } });
    }
  } catch {
    return res.status(500).json({ error: "error" }); // LINE 側が再送する
  }
  return res.status(200).json({ ok: true });
}
