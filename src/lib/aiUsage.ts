import { prisma } from "./prisma";

export type OpenAiUsage = { input_tokens?: number; output_tokens?: number; total_tokens?: number };

/** AI（OpenAI）を呼んだ記録を残す。記録に失敗しても本処理には影響させない */
export async function logAiUsage(p: { kind: "image" | "scene" | "text" | "background" | "removebg"; model?: string; ok: boolean; usage?: OpenAiUsage; images?: number; started: number; error?: string; ip?: string }) {
  try {
    const u = p.usage ?? {};
    const input = Math.max(0, Math.floor(u.input_tokens ?? 0));
    const output = Math.max(0, Math.floor(u.output_tokens ?? 0));
    await prisma.aiUsage.create({
      data: {
        kind: p.kind, model: p.model ?? "gpt-image-1", ok: p.ok,
        inputTokens: input, outputTokens: output, totalTokens: Math.max(0, Math.floor(u.total_tokens ?? input + output)),
        images: p.images ?? 0, ms: Math.max(0, Date.now() - p.started), error: p.error ? p.error.slice(0, 300) : null, ip: p.ip ? p.ip.slice(0, 64) : null,
      },
    });
  } catch {
    /* DB未接続・未マイグレーションのときは記録だけ諦める */
  }
}
