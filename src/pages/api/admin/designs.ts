import type { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "../../../lib/prisma";
import { deleteObject, viewUrl } from "../../../lib/storage";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const rows = await prisma.design.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
      const designs = await Promise.all(
        rows.map(async (d) => ({
          id: d.id,
          createdAt: d.createdAt.toISOString(),
          summary: d.summary,
          withText: await viewUrl(d.withTextKey),
          noText: await viewUrl(d.noTextKey),
          bgOnly: await viewUrl(d.bgOnlyKey),
          photoOnly: await viewUrl(d.photoOnlyKey),
        })),
      );
      return res.status(200).json({ designs });
    }
    if (req.method === "DELETE") {
      const id = String(req.query.id ?? "");
      const d = await prisma.design.findUnique({ where: { id } });
      if (!d) return res.status(404).json({ error: "Not Found" });
      await Promise.all([d.withTextKey, d.noTextKey, d.bgOnlyKey, d.photoOnlyKey].map((k) => deleteObject(k).catch(() => undefined)));
      await prisma.design.delete({ where: { id } });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method Not Allowed" });
  } catch {
    return res.status(503).json({ error: "データベースに接続できません" });
  }
}
