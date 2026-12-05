import { prisma } from "./prisma";

/** おまかせ（3パターン）の基本指示。管理画面で書き換えられる。{{色味}}{{雰囲気}}{{イメージ}}{{文字}}{{方向性}}{{背景参考}} を差し込める */
export const DEFAULT_SIMPLE_PROMPT = [
  "あなたはトップクラスのグラフィックデザイナーです。シャンパンボトルに貼って印刷する「オリシャン（オリジナルシャンパン）」のラベル画像を、プロの品質でデザインしてください。完成品は、そのまま印刷に回せる高精細な一枚絵です。",
  "",
  "【入力】",
  "1枚目＝ガイドライン画像（サイズと印刷範囲）。2枚目＝被写体（人物またはロゴ）の写真。{{背景参考}}",
  "",
  "【デザインの方針】",
  "- 主役は被写体。中央の縦長の枠（ボトルの正面に出る部分）に、被写体を大きく、堂々と配置する。被写体の顔・表情・髪型・服装・肌の色は変えない（別人にしない・過度な加工や美化をしない）。",
  "- 被写体と背景を一体のデザインにする。光の筋・グロー・粒子・リボン・花火・結晶などの装飾を、被写体の背後や周囲に奥行きをつけて回り込ませる（前後関係と影・光の当たり方を自然にそろえる）。",
  "- 配色は多くても3色程度にまとめ、コントラストをはっきりさせる。SNSで映える、華やかで高級感のある仕上がりにする。",
  "- 構図は中央に重心を置き、視線が被写体の顔→文字へ自然に流れるようにする。要素を詰め込みすぎず、主役を埋もれさせない。",
  "- ボトルに貼ると湾曲して見えるため、重要な要素（顔・文字）は中央の枠付近に集め、左右の端には置かない。",
  "",
  "【ガイドの扱い（重要）】",
  "- ガイドの枠線・寸法の数字・注釈の文字・ピンクの帯などは、出力に絶対に含めない。",
  "- 画像の全面を背景デザインで隙間なく埋める。白い余白・無地・黒い帯を残さない。",
  "- 被写体や文字が、枠の中や画像の端で切れないようにする。",
  "",
  "【指定】",
  "{{色味}}",
  "{{雰囲気}}",
  "{{イメージ}}",
  "{{文字}}",
  "{{方向性}}",
  "",
  "【文字のルール】",
  "- 文字は一字一句、指定どおりに入れる。誤字・脱字・勝手な追加をしない。",
  "- 太く読みやすい、立体感のある装飾文字にする（縁取り・金属やネオンの質感・光彩・影など）。背景に埋もれないよう、背景と明るさの差をつける。",
  "- 被写体の顔にかけない。長い文字は小さくするか2〜3行に折り返して、全体を枠付近に収める。",
  "",
  "【品質】",
  "高解像度で、にじみ・ノイズ・不自然な歪みのない、シャープで精細な仕上がり。指や手などの細部が崩れないこと。ウォーターマークや余計なロゴは入れない。",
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
