import { prisma } from "./prisma";

/** AI画像生成（1回）の基本指示。管理画面で書き換えられる。{{色味}}{{雰囲気}}{{イメージ}}{{文字}}{{方向性}}{{背景参考}} を差し込める */
export const DEFAULT_SIMPLE_PROMPT = [
  "あなたはトップクラスのグラフィックデザイナーです。ボトルのラベルとして印刷する「オリシャン」の絵柄を、そのまま印刷に回せる高精細な一枚絵として、プロの品質でデザインしてください。",
  "A flat, front-facing, full-bleed luxury label artwork in landscape A4 ratio, ready for print. Not a bottle mockup. No guide lines, no borders, no measurement text. Do NOT draw any bottles, champagne, wine, glasses, toasting, drinks or label mockups anywhere in the image.",
  "",
  "【絶対厳守：配置】（他の何よりも優先。違反した画像は不合格）",
  "- 出力画像は横1536×縦1024px。被写体（人物・ロゴ・エンブレム・王冠・月桂樹など）は、すべて1枚目の白い枠線の四角の内側（x 445〜1090px・y 266〜973px）に収める。はみ出した時点で不合格。",
  "- 名前・日付などの文字は、白い枠線の四角の幅（445〜1090px）を超えない。見出し（アーチ状の文字）だけは、頭上で横20〜80%（307〜1229px）までは広げてよいが、それ以上は広げない。文字が長いときは小さくして2〜3行に折り返す。1行で横いっぱいに広げない。",
  "- 白い枠線の四角の外側（左右・上・下）は、背景の光・模様・きらめきだけにする。主役の要素や文字を一切置かない。",
  "- 1枚目のガイドの色（ピンク・紫の縞・黄色の半円・水色の縞・白い枠線）は配置の目印にすぎない。出力では枠の内側を黒く塗りつぶしたり、ピンクや縞をそのまま残したりせず、全面を背景のデザインと被写体で埋める。",
  "- ネックシールの凹み（最重要）: 上辺中央には、半円状の切り欠きがある（中心は上端から約20px・x 768px、半径約140px。つまり x 628〜908px・y 0〜160pxの半円）。さらに上端から縦20%（y 0〜205px）までは、ネックシールで隠れる。この範囲には、顔・髪・王冠・エンブレム・文字を絶対に置かない。頭頂部や王冠の先も、この範囲に入れない（y 205px より下から始める）。この範囲は背景の光・模様だけにする。",
  "- 迷ったら、全体を小さくして中央に寄せる。大きく見せるより、はみ出さないことを優先する。",
  "English: Keep every subject strictly inside the black rectangle of the first image (x 445-1090px, y 266-973px of a 1536x1024 canvas). Name and date text must stay inside the rectangle's width; only the arched headline above the head may spread to x 307-1229px. Never let anything cross the rectangle's top or bottom edge or the outer limits. If text is long, shrink it and wrap it into 2-3 lines. Outside the rectangle, draw only background light, sparkles and patterns. When in doubt, make things smaller and more central. The top-center neck-seal notch is a semicircle (x 628-908px, y 0-160px), and everything above y=205px is hidden by the neck seal: never place a face, hair, crown, emblem or text there; start the crown and headline below y=205px.",
  "",
  "【入力】",
  "- 1枚目＝配置ガイド（文字や数値は無い。寸法は下の【印刷範囲】が正）。ピンク＝絵柄全体（A4横 297×210mm）、白い枠線の四角＝ボトル正面の枠、左右の紫の縞＝貼り合わせ、上の黄色の半円＝ネックシールの切り欠き、下の水色の縞＝底の巻き込み。位置と比率を知るためだけに使い、ガイドの色・縞・半円・四角は出力に一切描かない。",
  "- 2枚目＝被写体（人物またはロゴ）の写真。{{背景参考}}",
  "",
  "【被写体】",
  "- 2枚目の人物（またはロゴ）だけをきれいに切り抜いて使う。背景や写り込みは使わない。",
  "- 顔立ち・骨格・髪型・髪色・肌の色・表情・服装の質感は変えない（別人にしない・過度な加工や美化をしない）。",
  "- 横に引き伸ばしたり、斜めに大きく傾けたりしない。",
  "",
  "【配置の目安（この比率で作る・画像全体に対する割合）】",
  "- 被写体（人物＋円形のエンブレム）: 横30〜70%・縦28〜75%。顔は縦29〜58%あたり。",
  "- 見出し（HAPPY BIRTHDAYなど）: 頭上にアーチ状。横20〜80%・縦20〜37%。",
  "- 名前（最も大きく）: 胸元。横31〜69%・縦67〜85%。",
  "- 日付など（小さめ）: 最下段。横29〜71%・縦86〜92%。",
  "- 全体は中央に寄せ、左右の端と上下の端には、背景の光・模様だけを広げる。",
  "",
  "【印刷範囲（最重要・厳守）】",
  "A4横（297×210mm）のラベルとしてボトルに巻かれ、貼ると左右が湾曲し、上下の端は隠れる。数値は画像全体に対する割合。",
  "- 被写体の枠（ボトル正面）＝横130mm×縦145mm。横29〜71%・縦26〜95%（左端から83.5〜213.5mm、上端から55〜200mm）。頭・髪・手・体・ロゴはすべてこの枠内に収め、高さが枠に収まるよう大きさと位置を調整する。頭頂部は縦30%より下に置き、枠の上辺や画像の端で切らない。",
  "- 文字の範囲＝名前・日付は白い枠線の四角の内側（横29〜71%）、見出しは横20〜80%まで。縦は20〜93%。この外には1文字も出さない。上辺中央（横41〜59%・縦15%付近まで）の半円状のくぼみにも、文字や顔をかけない。",
  "- 隠れる部分＝横0〜9%と91〜100%（貼り合わせ。各27mm）、縦0〜17%（ネックシール）、縦95%より下（底の巻き込み）。被写体も文字も置かず、背景の模様・光だけを切れ目なく描く（塗り足し）。",
  "- 巻くと歪むため、円・正方形・直線などの整った図形は枠の外側に大きく置かず、枠の付近にまとめる。",
  "",
  "【デザイン】",
  "- 主役は被写体。中央の枠に、上半身（バストアップ）を大きく堂々と配置する。円形のエンブレムや装飾の枠で囲むと引き立つ。",
  "- 背景は端から端まで全面を、放射状の光線・花火・金箔の紙吹雪・ダイヤのきらめきなど、抽象的で華やかな装飾で埋める。被写体の背後と周囲に奥行きをつけて回り込ませ、光と影をそろえて一体のデザインにする。白い余白・無地・黒い帯を残さない。",
  "- 配色は多くても3色程度、コントラストははっきり。SNSで映える、華やかで高級感のある仕上がりにする。",
  "- 視線が顔→文字へ流れる、中央に重心のある構図。要素を詰め込みすぎず、主役を埋もれさせない。",
  "",
  "【指定】",
  "{{色味}}",
  "{{雰囲気}}",
  "{{イメージ}}",
  "{{文字}}",
  "{{方向性}}",
  "",
  "【文字】",
  "- 指定の文字を一字一句そのまま入れる。誤字・脱字・追加をしない。",
  "- 複数の要素（見出し・名前・日付など）があるときは、見出しを頭上にアーチ状に、名前を胸元に最も大きく、日付などを最下段に小さく配置し、強弱をつける。",
  "- 背景に埋もれないよう、立体加工（ベベル＆エンボス）・濃く太い縁取り・外側の光彩・ドロップシャドウを組み合わせ、金属（ゴールド）やネオンの質感にし、背景と明るさの差をつける。",
  "- 顔にかけない。文字の塊全体を、白い枠線の四角の幅の内側に収める（長い文字は小さくし、2〜3行に折り返す）。横に大きく広げない。",
  "",
  "【品質】",
  "高解像度で、にじみ・ノイズ・不自然な歪みのない、シャープで精細な仕上がり。指や手などの細部を崩さない。ウォーターマークや余計なロゴは入れない。",
  "【最終確認】出力する前に、人物・文字・エンブレムが1枚目の白い枠線の四角の外に出ていないか確認し、出ていれば小さくして描き直す。",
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
