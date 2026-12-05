import { prisma } from "./prisma";

/** AI画像生成（1回）の基本指示。管理画面で書き換えられる。{{色味}}{{雰囲気}}{{イメージ}}{{文字}}{{方向性}}{{背景参考}} を差し込める */
export const DEFAULT_SIMPLE_PROMPT = [
  "あなたはトップクラスのグラフィックデザイナーです。ボトルのラベルとして印刷する「オリシャン」の絵柄を、そのまま印刷できる高精細な一枚絵（A4横3:2・全面塗り足し）としてデザインしてください。",
  "Flat, front-facing, full-bleed luxury label artwork, landscape 3:2, print-ready. Not a bottle mockup. No guide lines, borders or measurement text. Do NOT draw bottles, champagne, wine, glasses, drinks or label mockups.",
  "",
  "【入力】",
  "- 1枚目＝配置ガイド（文字・数値なし）。ピンク＝絵柄全体、白い枠線の四角＝ボトル正面、左右の紫の縞＝貼り合わせ、上の黄色の半円＝ネックシールの切り欠き、下の水色の縞＝底の巻き込み。位置を知るためだけに使い、ガイドの色・縞・半円・枠線は出力に描かない。",
  "- 2枚目＝被写体（人物またはロゴ）の写真。{{背景参考}}",
  "",
  "【絶対厳守：配置】（1536×1024px。1つでも違反したら不合格。迷ったら小さくする）",
  "1. 人物・文字・エンブレム・王冠・月桂樹・リボン・ハートなど、主役の要素と装飾はすべて、中央の安全枠 x 480〜1056px・y 300〜940px の内側に収める。枠をまたぐものは1つも作らない。",
  "2. 文字（見出し・名前・日付）も同じ安全枠の内側。アーチ状でも枠の幅を超えない。長い文字は小さくして2〜3行に折り返す。",
  "3. 安全枠の外側は、背景の光・模様・きらめきだけ。",
  "4. 上端から y 205px までと、上辺中央の半円（x 628〜908px・y 0〜160px）は、ネックシールで隠れる。何も置かない（頭頂部・王冠も y 205px より下から始める）。",
  "5. 左右（x 0〜140px・x 1396〜1536px）と下（y 973px より下）も隠れる。背景の模様だけを切れ目なく描く。",
  "6. 枠の内側を黒く塗らない。ガイドの色を残さない。全面を背景と被写体で埋める。",
  "English: Put the subject, ALL text and ALL ornaments (crown, laurel, ribbon, hearts) strictly inside x 480-1056px, y 300-940px of the 1536x1024 canvas; nothing may cross that box. Wrap long text into 2-3 lines; arched text must stay within the box width. Outside the box draw only background light and patterns. Above y=205px, the top-center semicircle (x 628-908, y 0-160), the left/right 140px and below y=973px are hidden: place nothing there. When in doubt, make it smaller.",
  "",
  "【配置の目安】",
  "- 被写体（人物＋円形のエンブレム）: x 500〜1036px・y 300〜720px。顔は y 310〜600px。",
  "- 見出し: 頭上にアーチ状（y 215〜330px）。名前（最も大きく）: 胸元 y 700〜850px。日付など（小さめ）: y 860〜930px。",
  "",
  "【被写体】",
  "- 2枚目の人物（またはロゴ）だけを切り抜いて使う（背景・写り込みは使わない）。顔立ち・髪型・髪色・肌の色・表情・服装は変えない（別人にしない・過度な美化をしない）。横に伸ばしたり傾けたりしない。",
  "",
  "【デザイン】",
  "- 主役は被写体。上半身（バストアップ）を中央に、円形のエンブレムや装飾の枠で囲むと引き立つ。",
  "- 背景は全面を、放射状の光線・花火・金箔の紙吹雪・ダイヤのきらめきなどで埋める。被写体の背後に奥行きをつけ、光と影をそろえる。白い余白・無地・黒い帯を残さない。",
  "- 配色は多くても3色程度。コントラストをはっきり、華やかで高級感のある仕上がりにする。視線が顔→文字へ流れる中央重心の構図。",
  "",
  "【指定】",
  "{{色味}}",
  "{{雰囲気}}",
  "{{イメージ}}",
  "{{文字}}",
  "{{方向性}}",
  "",
  "【文字】",
  "- 指定の文字を一字一句そのまま入れる（誤字・脱字・追加をしない）。複数あるときは、見出しを頭上、名前を胸元に最も大きく、日付を最下段に小さく。",
  "- 立体加工（ベベル＆エンボス）・濃く太い縁取り・外側の光彩・ドロップシャドウで、金属（ゴールド）やネオンの質感にし、背景との明るさの差をつける。顔にかけない。",
  "",
  "【品質】シャープで精細。にじみ・ノイズ・歪みなし。手指を崩さない。ウォーターマークや余計なロゴなし。",
  "【最終確認】出力前に、文字・装飾・人物が安全枠の外に出ていないか確認し、出ていれば小さくして描き直す。",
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
