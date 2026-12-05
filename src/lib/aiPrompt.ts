import { prisma } from "./prisma";

/** AI画像生成（1回）の基本指示。管理画面で書き換えられる。{{色味}}{{雰囲気}}{{イメージ}}{{文字}}{{方向性}}{{背景参考}} を差し込める */
export const DEFAULT_SIMPLE_PROMPT = [
  "あなたはトップクラスのグラフィックデザイナーです。ボトルのラベルとして印刷する「オリシャン」の絵柄を、そのまま印刷できる高精細な一枚絵（横長3:2・全面塗り足し）としてデザインしてください。",
  "Flat front-facing full-bleed luxury label artwork, landscape 3:2, print-ready. No bottles, champagne, glasses, drinks, mockups, guide lines, borders or measurement text.",
  "",
  "【構図ルール：ステージと塗り足し】（最重要。1536×1024pxの画像で考える）",
  "- 中央の縦長の「ステージ」＝ x 480〜1056px・y 300〜940px（横の約37%・縦の約62%）。人物・文字・エンブレム・王冠・月桂樹・リボン・ハートなど、主役の要素と装飾はすべて、このステージの内側だけに描く。1つもはみ出させない。",
  "- ステージの外側は「塗り足し」。光線・花火・金箔・きらめき・模様などの背景だけを、端から端まで全面に描く。人物・文字・エンブレムなど形のある主役の要素は一切置かない。",
  "- 特にステージの上（y 0〜300px）・左右（x 0〜480px と 1056〜1536px）・下（y 940px〜）は背景だけ。上端 y 0〜205px と上辺中央の半円（x 628〜908px・y 0〜160px）は隠れるので、頭頂部も王冠もここに入れない。",
  "- 文字は横幅がステージ（約576px）に収まる大きさにする。長い文字は小さくして2〜3行に折り返す。アーチ状でも幅を超えない。",
  "- 迷ったら小さく、中央に寄せる。大きく見せるより、はみ出さないことを優先する。",
  "English: Draw the subject, ALL text and ALL ornaments only inside the central portrait 'stage' x 480-1056px, y 300-940px; none may touch or cross its edges. Everything outside the stage is bleed: only background light, rays, sparkles and patterns, with no figures, text or emblems. Wrap long text into 2-3 lines within the stage width. When unsure, make it smaller.",
  "",
  "【入力】",
  "- 1枚目＝配置ガイド（文字なし）。ピンク＝絵柄全体、白い枠線の四角＝ステージの目安、縞と半円＝隠れる部分。位置を知るためだけに使い、ガイドの色・縞・半円・枠線は出力に描かない。枠の内側を黒く塗らない。",
  "- 2枚目＝被写体（人物またはロゴ）の写真。{{背景参考}}",
  "",
  "【被写体】",
  "2枚目の人物（またはロゴ）だけを切り抜いて使う（背景・写り込みは使わない）。顔立ち・髪型・髪色・肌の色・表情・服装は変えない（別人にしない・過度な美化をしない）。横に伸ばしたり傾けたりしない。上半身（バストアップ）を、ステージ内の x 500〜1036px・y 300〜720px（顔は y 310〜600px）に、円形のエンブレムや装飾の枠で囲んで配置する。",
  "",
  "【デザイン】",
  "- 背景は放射状の光線・花火・金箔の紙吹雪・ダイヤのきらめきなどで全面を埋め、被写体の背後に奥行きをつけて光と影をそろえる。白い余白・無地・黒い帯を残さない。",
  "- 配色は多くても3色程度、コントラストをはっきり。華やかで高級感があり、視線が顔→文字へ流れる中央重心の構図にする。",
  "",
  "【指定】",
  "{{色味}}",
  "{{雰囲気}}",
  "{{イメージ}}",
  "{{文字}}",
  "{{方向性}}",
  "",
  "【文字】",
  "- 指定の文字を一字一句そのまま入れる（誤字・脱字・追加をしない）。複数あるときは、見出しを頭上（y 215〜330px）にアーチ状、名前を胸元（y 700〜850px）に最も大きく、日付を最下段（y 860〜930px）に小さく。",
  "- 立体加工（ベベル＆エンボス）・濃く太い縁取り・外側の光彩・ドロップシャドウで、金属（ゴールド）やネオンの質感にし、背景との明るさの差をつける。顔にかけない。",
  "",
  "【品質】シャープで精細。にじみ・ノイズ・歪みなし。手指を崩さない。ウォーターマークや余計なロゴなし。",
  "【最終確認】出力前に、人物・文字・装飾がステージの外に出ていないか確認し、出ていれば小さくして描き直す。",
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
