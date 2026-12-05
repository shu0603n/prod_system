import { prisma } from "./prisma";

/** おまかせ（3パターン）の基本指示。管理画面で書き換えられる。{{色味}}{{雰囲気}}{{イメージ}}{{文字}}{{方向性}}{{背景参考}} を差し込める */
export const DEFAULT_SIMPLE_PROMPT = [
  "オリシャン（オリジナルシャンパン）のラベルのデザインを作成してください。",
  "1枚目はガイドライン（サイズ・印刷範囲）の画像、2枚目が被写体（人物またはロゴ）です。{{背景参考}}",
  "中央の縦長の枠（ボトルの正面になる部分）に被写体を大きく見栄え良く配置し、そのまわりに背景・光・装飾を回り込ませて、被写体と一体になった華やかなデザインにする。被写体の顔・服装・見た目は変えない。",
  "ガイドの枠線・注釈の文字・ピンクの帯などは、出力に絶対に含めない。画像の全面を背景デザインで埋め、余白や無地を残さない。",
  "{{色味}}",
  "{{雰囲気}}",
  "{{イメージ}}",
  "{{文字}}",
  "{{方向性}}",
].join("\n");

const KEY = "aiprompt";
let cache: { at: number; v: string } | null = null;

export async function loadSimplePrompt(): Promise<string> {
  if (cache && Date.now() - cache.at < 15000) return cache.v;
  let v = DEFAULT_SIMPLE_PROMPT;
  try {
    const row = await prisma.appSetting.findUnique({ where: { key: KEY } });
    if (row?.value?.trim()) v = row.value;
  } catch { /* DB不調時は既定の指示 */ }
  cache = { at: Date.now(), v };
  return v;
}
export async function saveSimplePrompt(v: string) {
  if (!v.trim()) await prisma.appSetting.deleteMany({ where: { key: KEY } });
  else await prisma.appSetting.upsert({ where: { key: KEY }, create: { key: KEY, value: v }, update: { value: v } });
  cache = null;
}

/** 差し込み項目を置き換える。テンプレートに書かれていない項目は、末尾に自動で足す（入力が無視されないように） */
export function fillPrompt(tpl: string, vals: Record<string, string>): string {
  let out = tpl;
  const missing: string[] = [];
  for (const [k, v] of Object.entries(vals)) {
    const tag = `{{${k}}}`;
    if (out.includes(tag)) out = out.split(tag).join(v);
    else if (v && k !== "背景参考" ) missing.push(v);
  }
  out = out.replace(/\{\{[^}]+\}\}/g, "");
  return [out, ...missing].join("\n").split("\n").filter((l, i, a) => l.trim() || (i > 0 && a[i - 1].trim())).join("\n").trim();
}
