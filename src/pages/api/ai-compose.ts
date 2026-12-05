import type { NextApiRequest, NextApiResponse } from "next";
import { fillPrompt, loadSimplePrompt } from "../../lib/aiPrompt";
import { NO_IMAGE_MODEL, pickImageModel } from "../../lib/openaiModel";
import { clientIp, guardAi } from "../../lib/ipGuard";
import { lambdaConfigured, makeLambdaToken } from "../../lib/lambdaToken";
import { logAiUsage, type OpenAiUsage } from "../../lib/aiUsage";

/**
 * AI合成API（画像→画像）。OpenAI の画像編集API（gpt-image-1）に、写真・背景イメージ・（生成済みの画像）を渡して合成する。
 *  mode "scene": 写真 + 背景イメージ → 人物と背景を合成した画像（文字なし）
 *  mode "text" : ②の合成画像 + 文字情報 → 文字入りの完成画像
 * OPENAI_API_KEY 未設定なら 501（画面側は簡易合成にフォールバック）。公開エンドポイントなので、管理画面で設定するIPの許可/ブロックと大量アクセスの自動ブロックを適用する。
 */
const MAX_IMAGES = 3;
const MAX_BYTES = 4 * 1024 * 1024;

/** 人物・被写体を変えないための共通ルール（段階が進むほど顔などが変わる問題への対策） */
const KEEP_RULES = [
  "【最重要：元の写真を変えないルール】",
  "- 人物の顔（顔立ち・表情・肌の色・髪型・髪色・年齢感）、体型、服装、持ち物、ポーズ、写っている被写体やロゴの形・色は、元の写真から一切変更しないこと。別人にしたり、美化・若返り・加工・描き直しをしない。",
  "- 元の写真に写っているものを消したり、増やしたり、置き換えたりしない。",
  "- 変えてよいのは背景・光・色味・文字だけ。人物は元の写真の切り抜きをそのまま使うつもりで扱う。",
  "- 元の写真がスマホのスクリーンショットでも、SNSの画面枠・アイコン・ボタン・キャプションや重ねた文字は一切使わない。人物（またはロゴ）だけを使う。",
  "- ガイドの枠線・斜線・寸法の数字・注釈・帯・上部の半円の塗りつぶしは、出力に絶対に描かない（ガイドは位置の目安にだけ使い、端まで背景で塗り足す）。",
].join("\n");

const LAYOUT: Record<string, string> = {
  arch: "文字は人物の頭の上に沿って弧を描くアーチ状に配置する",
  rise: "文字は右上がりに斜めに配置する",
  vertical: "文字は画像の右側に縦書きで配置する",
  auto: "文字の配置は構図に合わせて最も見栄えのする位置にする",
};

/**
 * 印刷ガイド（ボトルラベル A4横 297×210mm）をAIへの指示に組み込む。
 *  ボトル正面（黒枠）= 横130×縦155mm。左端から83.5mm、上端から45mm。ここだけがボトルの正面に出る。
 *  生成画像（3:2）はA4に全面フィットで貼るため、左右が約3%ずつ切れる。画像上の位置に直すと
 *  内側のガイド枠（ボトル正面）は 横 29〜71% ／ 縦 21〜95%（外側の大きな枠の上辺は無視し、必ずこの内側の枠に合わせる）。
 */
const PRINT_RULES = [
  "【印刷範囲のルール（必ず守る）】",
  "- この画像はボトルのラベル（A4横）に印刷される。画像の中央にある縦長の枠（画像の横29%〜71%、縦26%〜95%の範囲。外側の大きな枠ではなく、この内側の枠）が、ボトルの正面に出る領域。",
  "- 人物・被写体・ロゴは、すべてこの内側の枠に完全に収めること。枠の外側や、枠の縁にかかる配置は禁止。被写体の頭・手・体が枠で切れたり、画像の端で切れたりしないこと（枠の縁から少し余白をあける。特に被写体の頭頂部・髪・帽子・手などの一番上は、枠の上辺（縦26%）より下、縦30%以下には出さない）。",
  "- 【文字の範囲（絶対厳守）】文字は、外側の大きな枠の内側の安全エリア（画像の横14%〜86%、縦20%〜91%）に完全に収めること。1文字でもこの範囲の外に出る・枠の線や画像の端にかかる配置は禁止。外側の枠の上辺の中央（横42%〜58%、縦16%付近まで）には半円状のくぼみ（ネックシールの切り欠き）があり、ここと、くぼみの周囲の縦20%より上には、文字を一切置かない。内側の枠の外でも、安全エリアの内側なら文字を置いてよい。",
  "- 外側の大きな枠より外（横0〜12%と88〜100%の貼り合わせ部分、縦0〜17%、縦94%より下の底の巻き込み部分）は隠れるので、被写体も文字も置かない。",
  "- 【禁止】画像の中に、ボトル・シャンパン・ワイン・グラス・乾杯・飲み物・ラベルの見本（モックアップ）など、お酒に関係する物を描かない。ラベルの絵柄だけを作る。背景は光・花火・紙吹雪・模様・ボケなどの抽象的な装飾にする。",
  "- 背景の模様・光・色は、枠の外側も含めて画像全面にしっかり描くこと（余白を白や無地にしない）。",
].join("\n");

function toBlob(dataUrl: string): Blob {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new Error("画像の形式が不正です");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > MAX_BYTES) throw new Error("画像が大きすぎます");
  return new Blob([buf], { type: `image/${m[1]}` });
}

/** OpenAIの英語エラーを、利用者にわかる日本語にする */
function jaError(m?: string): string {
  const t = String(m ?? "");
  if (/safety system|safety_violations|content_policy|moderation/i.test(t)) return "AIの安全基準により、この内容では生成できませんでした。写真・プロンプト（言葉づかい）・文字を変えてお試しください";
  if (/rate limit|too many requests/i.test(t)) return "AIが混み合っています。しばらく待ってからもう一度お試しください";
  if (/billing|quota|insufficient/i.test(t)) return "AIの利用上限に達しているため生成できません。管理者にお知らせください";
  if (/api key|incorrect api|invalid_api_key|unauthorized/i.test(t)) return "AIの接続設定に問題があります。管理者にお知らせください";
  if (/timeout|timed out|aborted|fetch failed|ECONN/i.test(t)) return "AIとの通信がタイムアウトしました。もう一度お試しください";
  if (/image.*(size|large|invalid|format|decode)|unsupported/i.test(t)) return "画像を読み込めませんでした。別の画像でお試しください";
  return "生成に失敗しました。時間をおいてもう一度お試しください";
}

/** 作成した画像を拡大縮小・移動したあとの、足りない背景を描き足す指示（マスクの透明な部分だけを描く） */
const EXTEND_PROMPT = [
  "1枚目はボトルのラベル用の完成した絵柄です。マスクで透明になっている部分だけを、既存の絵柄とつながる背景で描き足してください。",
  "- 既存の部分（人物・文字・エンブレム・装飾・背景）は一切変えない。",
  "- 描き足す部分は、既存の背景と同じ色味・光線・きらめき・金箔・模様・質感の続きだけを描く。継ぎ目や境目が見えないようにする。",
  "- 新しい人物・文字・ロゴ・エンブレム・ボトル・グラスなど、形のあるものは描き足さない。背景だけにする。",
  "- 既存の絵柄の端で途切れている物（人物・文字・リボン・日付・王冠・エンブレム・装飾）の続きや同じものを、描き足す部分に描かない（二重に描かない）。その近くでも、描き足す部分は背景の光・模様だけにする。",
  "- 描き足す部分は、既存の絵柄より目立たせず、同じ明るさ・同じ密度・同じ模様の大きさにそろえる。果物や葉などの新しい題材を足さない。",
  "- 画像の端から端まで、白い余白・無地・黒い帯を残さない。",
].join("\n");

/** 画面から選べるモデル（許可リスト）。ここに無い名前は無視して既定のモデルを使う */
const OPENAI_MODELS = ["gpt-image-2.5-flare", "gpt-image-1.5", "gpt-image-1"];
const GEMINI_MODELS = ["gemini-2.5-flash-image", "gemini-3.1-flash-image", "gemini-3-pro-image"];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });
  const gemini = (req.body as { provider?: string } | undefined)?.provider === "gemini";
  const key = gemini ? process.env.GEMINI_API_KEY : process.env.OPENAI_API_KEY;
  if (!key) return res.status(501).json({ error: gemini ? "Geminiが未設定です（GEMINI_API_KEY）" : "AI画像生成が未設定です（OPENAI_API_KEY）" });
  if (!(await guardAi(req, res))) return;
  const ip = clientIp(req);


  const b = (req.body ?? {}) as { mask?: string; mode?: string; images?: string[]; prompt?: string; text?: string; layout?: string; placed?: boolean; tasteHint?: string; colors?: string[]; moods?: string[]; style?: string; refine?: boolean };
  const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
  const images = (Array.isArray(b.images) ? b.images : []).slice(0, MAX_IMAGES);
  if (!images.length) return res.status(400).json({ error: "画像がありません" });

  let prompt: string;
  if (b.mode === "extend") {
    prompt = EXTEND_PROMPT;
  } else if (b.mode === "simple") {
    // 画像生成（1回）：ガイドと被写体から一度でデザインを作る
    const text = clip(b.text, 120);
    prompt = fillPrompt(await loadSimplePrompt(), {
      背景参考: images.length > 2 ? "3枚目は背景の参考イメージです。色・模様・雰囲気を反映してください。" : "",
      色味: b.colors?.length ? `色味: ${b.colors.slice(0, 6).map((c) => clip(c, 20)).join("・")}` : "",
      雰囲気: b.moods?.length ? `雰囲気: ${b.moods.map((c) => clip(c, 20)).join("・")}` : "",
      イメージ: clip(b.prompt, 300) ? `イメージ: ${clip(b.prompt, 300)}` : "",
      文字: text ? `文字: 「${text}」を一字一句この通りに、大きく装飾的なデザイン文字で入れる。文字は被写体の顔を隠さず、重要な部分は中央の枠の近くに収める。${b.layout && LAYOUT[b.layout] ? `文字の配置: ${LAYOUT[b.layout]}（ただし黒い四角からはみ出さない）。` : ""}${clip(b.style, 200) ? `文字の雰囲気: ${clip(b.style, 200)}。` : ""}` : "文字は入れない。",
      方向性: clip(b.tasteHint, 80) ? `パターンの方向性: ${clip(b.tasteHint, 80)}` : "",
    });
  } else if (b.mode === "text") {
    const text = clip(b.text, 120);
    if (!text && !b.refine) return res.status(400).json({ error: "文字を入力してください" });
    if (b.refine && !clip(b.style, 200)) return res.status(400).json({ error: "修正したい内容をプロンプトに入力してください" });
    prompt = [
      b.refine
        ? [
            "1枚目はすでに文字が入っているボトルのラベル用のデザインです。変更してよいのは「文字」だけです。人物・被写体・背景・色・光・構図は1枚目からピクセル単位で一切変えず、文字の内容・位置・大きさ・書体・装飾だけを、以下の指示に合わせて修正してください。",
            images.length > 1 ? "2枚目は同じデザインの文字なし版です。文字以外の部分は2枚目と1枚目で同一なので、文字を消す・直す部分は2枚目の絵で補ってください。" : "",
          ].filter(Boolean).join("\n")
        : "この画像（ボトルのラベル用のデザイン）を、構図・人物・背景はピクセル単位でそのまま維持して、文字だけを追加した完成デザインにしてください。文字以外の部分は1枚目と同一にすること。",
      !b.refine && images.length > 1 ? "2枚目は元の人物写真です。人物の顔・服装・被写体は、必ず2枚目と同じ見た目に保つこと（1枚目で変わっていたら2枚目に戻す）。" : "",
      KEEP_RULES,
      // 微調整のときは、文字の内容・配置は1枚目のまま。プロンプトの修正点だけを反映する（二重に適用しない）
      ...(b.refine
        ? [`修正の指示（この内容だけを反映し、それ以外の文字・配置・装飾は1枚目のまま）: ${clip(b.style, 200)}`]
        : [
            `追加する文字（一字一句この通りに、誤字なく）: 「${text}」`,
            LAYOUT[b.layout ?? "auto"] ?? LAYOUT.auto,
            `文字の雰囲気: ${clip(b.style, 200) || "背景・雰囲気に自動で合わせる。立体加工（ベベル＆エンボス）・濃く太い縁取り・外側の光彩・ドロップシャドウを組み合わせ、ゴールドやネオンの質感で、派手な背景でも輪郭がくっきり読める文字にする"}`,
          ]),
      "人物の顔を隠さないこと。文字はすべて安全エリア（横14%〜86%、縦20%〜91%）の内側に必ず収め、長い文字は小さくするか2行・3行に折り返して、1文字もはみ出させないこと。上部中央の半円状のくぼみ（横42%〜58%、縦16%付近まで）には絶対に重ねない。装飾（縁取り・輝き・影）も含めて安全エリアの内側に収め、余白を残すこと。",
      PRINT_RULES,
    ].join("\n");
  } else {
    prompt = [
      ...(b.refine
        ? [
            "この画像（人物と背景を合成した、ボトルのラベル用の画像）をベースに、構図・人物（顔・服装）・全体の雰囲気はできるだけ維持したまま、以下の指示の部分だけを微調整してください。全面を作り直さないこと。",
            images.length > 1 ? "2枚目は元の人物写真です。人物の顔・服装・被写体は2枚目と同じ見た目に保つこと。" : "",
            KEEP_RULES,
          ]
        : [
            b.placed
              ? "1枚目は、人物（被写体）がすでにボトルラベルの正しい位置に配置済みのレイアウト画像です。周囲の灰色の部分や元写真の背景は、まだ作っていない背景です。" + (images.length > 1 ? "2枚目以降は背景の雰囲気の参考イメージです。" : "")
              : "1枚目は人物（または被写体・ロゴ）の写真、2枚目以降は背景の雰囲気の参考イメージです。",
            ...(b.placed ? ["【位置の厳守】1枚目の人物の位置・大きさ・切り取り範囲は絶対に変えない。人物を拡大・縮小・移動・トリミングしない。特に人物の頭頂部・髪の一番上の位置を、1枚目より上に動かさない。変えるのは周囲の背景（灰色部分と元の背景）だけで、人物の外側の背景を2枚目の世界観で描き込む。"] : []),
            images.length > 1 ? "2枚目の背景イメージの色・模様・質感・雰囲気・光を最優先で忠実に反映して背景を作ること（無視して別の背景にしない）。" : clip(b.tasteHint, 80) ? `背景イメージ（参考画像なし。このイメージと色味で背景を作る）: ${clip(b.tasteHint, 80)}` : "",
            "人物をそのまま（顔・服装を変えずに）使い、指定された背景イメージの世界観・色味・光の表現で背景だけを作って、自然に合成した横長のボトルラベル用の画像にしてください。参考イメージに写っている人物の顔や特徴を、1枚目の人物に混ぜないこと。",
            KEEP_RULES,
          ]),
      "画像の中に文字・ロゴ・透かしは入れないでください。人物は枠の中央寄りに全身または上半身が切れずに収まるよう配置し、人物の上側に文字を入れる余白を残してください。",
      PRINT_RULES,
      !b.refine && b.colors?.length ? `色味: ${b.colors.slice(0, 6).map((c) => clip(c, 20)).join("・")}` : "",
      !b.refine && b.moods?.length ? `雰囲気: ${b.moods.map((c) => clip(c, 20)).join("・")}` : "",
      clip(b.prompt, 300) ? `追加の指示: ${clip(b.prompt, 300)}` : "",
    ].filter(Boolean).join("\n");
  }

  const asked = String((req.body as { model?: string } | undefined)?.model ?? "");
  if (gemini) {
    const gm = GEMINI_MODELS.includes(asked) ? asked : process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";
    // Lambda が設定されていれば、時間のかかる生成はそちらで行う（Amplifyの約30秒の制限を避ける）
    if (lambdaConfigured()) {
      const { token } = makeLambdaToken(prompt, { model: gm, quality: "-", size: "1536x1024" });
      return res.status(200).json({ lambda: { url: process.env.AI_LAMBDA_URL, token, prompt, model: gm, quality: "-", size: "1536x1024", kind: b.mode === "text" ? "text" : b.mode === "simple" ? "image" : "scene" } });
    }
    return composeGemini(res, key, images, prompt, gm);
  }
  const model = OPENAI_MODELS.includes(asked) ? asked : await pickImageModel(key);
  if (!model) return res.status(503).json({ error: NO_IMAGE_MODEL });
  const started = Date.now();
  const kind = b.mode === "text" ? "text" : b.mode === "simple" || b.mode === "extend" ? "image" : "scene";
  const quality = b.mode === "simple" || b.mode === "extend" ? (process.env.AI_QUALITY_SIMPLE || "low") : (process.env.AI_QUALITY || "medium");
  // Lambda（oricham_product）が設定されていれば、時間のかかる生成はそちらで行う（Amplifyの約30秒の制限を避ける）
  if (lambdaConfigured()) {
    const { token } = makeLambdaToken(prompt, { model, quality, size: "1536x1024" });
    return res.status(200).json({ lambda: { url: process.env.AI_LAMBDA_URL, token, prompt, model, quality, size: "1536x1024", kind } });
  }
  try {
    const form = new FormData();
    form.append("model", model);
    form.append("prompt", prompt);
    form.append("size", "1536x1024");
    // 画像生成（simple）はAmplifyの約30秒の制限に収めるため、既定を low にする（環境変数 AI_QUALITY_SIMPLE / AI_QUALITY で変更可）
    form.append("quality", b.mode === "simple" ? (process.env.AI_QUALITY_SIMPLE || "low") : (process.env.AI_QUALITY || "medium"));
    form.append("n", "1");
    images.forEach((d, i) => form.append("image[]", toBlob(d), `img${i}.${d.startsWith("data:image/png") ? "png" : "jpg"}`));
    if (b.mode === "extend" && typeof b.mask === "string" && b.mask.startsWith("data:image/png")) form.append("mask", toBlob(b.mask), "mask.png");
    const r = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
    const data = (await r.json()) as { data?: { b64_json?: string }[]; usage?: OpenAiUsage; error?: { message?: string } };
    if (!r.ok) { console.error("[ai-compose] OpenAI error", r.status, data.error?.message); await logAiUsage({ ip, model, kind, ok: false, usage: data.usage, started, error: data.error?.message }); return res.status(502).json({ error: jaError(data.error?.message) }); }
    const img = data.data?.[0]?.b64_json;
    await logAiUsage({ ip, model, kind, ok: !!img, usage: data.usage, images: img ? 1 : 0, started, error: img ? undefined : "画像なし" });
    if (!img) return res.status(502).json({ error: "画像が生成されませんでした" });
    return res.status(200).json({ image: `data:image/png;base64,${img}`, model });
  } catch (e) {
    await logAiUsage({ ip, model, kind, ok: false, started, error: e instanceof Error ? e.message : "error" });
    return res.status(502).json({ error: jaError(e instanceof Error ? e.message : "") });
  }
}

/** 出力サイズ。Gemini 3 Pro は 2K（既定は 1K の約2倍の解像度）。応答サイズの上限（約6MB）に収めるため、他のモデルは既定のまま。環境変数 GEMINI_IMAGE_SIZE（1K / 2K / 4K）で変更できる */
function imageSize(model: string): { imageSize?: string } {
  const v = process.env.GEMINI_IMAGE_SIZE?.trim();
  if (v) return /^gemini-3/.test(model) ? { imageSize: v } : {};
  return model === "gemini-3-pro-image" ? { imageSize: "2K" } : {};
}

/** Gemini の画像モデル（画像→画像）。環境変数 GEMINI_IMAGE_MODEL で変更できる */
async function composeGemini(res: NextApiResponse, key: string, images: string[], prompt: string, chosen?: string) {
  const model = chosen || process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";
  try {
    const parts: unknown[] = [{ text: prompt }];
    for (const d of images) {
      const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(d);
      if (!m) throw new Error("画像の形式が不正です");
      toBlob(d); // サイズの検証
      parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
    }
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "3:2", ...imageSize(model) } } }),
    });
    const j = (await r.json()) as { candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[]; error?: { message?: string } };
    if (!r.ok) return res.status(502).json({ error: (j.error?.message ?? `HTTP ${r.status}`).split("\n")[0].slice(0, 300), model });
    const p = j.candidates?.[0]?.content?.parts?.find((x) => x.inlineData?.data);
    if (!p?.inlineData) return res.status(502).json({ error: "画像が生成されませんでした", model });
    return res.status(200).json({ image: `data:${p.inlineData.mimeType ?? "image/png"};base64,${p.inlineData.data}`, model });
  } catch (e) {
    return res.status(502).json({ error: e instanceof Error ? e.message : "生成に失敗しました", model });
  }
}

export const config = { api: { bodyParser: { sizeLimit: "12mb" } }, maxDuration: 120 };
