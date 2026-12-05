/**
 * 画像生成に使うモデルを決める。OpenAIのプロジェクトによって使えるモデルが違う（gpt-image-1 が無い場合がある）ので、
 * 環境変数 OPENAI_IMAGE_MODEL があればそれを、なければ /v1/models で使えるものを優先順に選ぶ。
 */
/** 実績のあるモデル（エモリスエージェントで稼働中）。環境変数 OPENAI_IMAGE_MODEL で変更できる */
export const DEFAULT_IMAGE_MODEL = "gpt-image-2.5-flare";
const PREFER = [DEFAULT_IMAGE_MODEL, "gpt-image-2", "gpt-image-1.5", "gpt-image-1", "gpt-image-1-mini", "chatgpt-image-latest"];
let cache: { at: number; ids: string[] } | null = null;

export async function listImageModels(key: string): Promise<string[] | null> {
  if (cache && Date.now() - cache.at < 10 * 60 * 1000) return cache.ids;
  try {
    const r = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${key}` } });
    if (!r.ok) return null; // モデル一覧を読む権限がないキー
    const j = (await r.json()) as { data?: { id: string }[] };
    const ids = (j.data ?? []).map((m) => m.id).filter((id) => /image/.test(id));
    cache = { at: Date.now(), ids };
    return ids;
  } catch {
    return null;
  }
}

/** 使うモデル。エモリスエージェントと同じ gpt-image-2.5-flare を固定で使う（環境変数 OPENAI_IMAGE_MODEL があればそれを優先） */
export async function pickImageModel(_key: string): Promise<string | null> {
  void _key;
  return process.env.OPENAI_IMAGE_MODEL?.trim() || DEFAULT_IMAGE_MODEL;
}

export const NO_IMAGE_MODEL = "このOpenAIキーでは画像生成モデルが使えません。OpenAIの管理画面で、キーのプロジェクトに画像モデル（gpt-image系）の利用を許可するか、組織の認証（Verify Organization）を行ってください。";
