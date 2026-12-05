/** 注文の明細（サーバー・画面で共通） */
export type ItemInput = {
  bottleType: string;
  quantity: number;
  led: boolean;
  swarovski: boolean;
  neckLabel: string;
  capLabel: string;
  acrylicKeychain: boolean;
  tablePop: boolean;
};
export const emptyItem = (): ItemInput => ({ bottleType: "", quantity: 1, led: false, swarovski: false, neckLabel: "", capLabel: "", acrylicKeychain: false, tablePop: false });

const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

/** 画面・フォームからの入力 → 正規化した明細（不正な行は除く。最大30行） */
export function parseItems(raw: unknown): ItemInput[] {
  if (!Array.isArray(raw)) throw new Error("明細の指定が不正です");
  return raw
    .map((r) => (r ?? {}) as Record<string, unknown>)
    .map((r) => ({
      bottleType: clip(r.bottleType, 120),
      quantity: Math.max(0, Math.min(100000, Math.floor(Number(r.quantity)) || 0)),
      led: Boolean(r.led), swarovski: Boolean(r.swarovski),
      neckLabel: clip(r.neckLabel, 80), capLabel: clip(r.capLabel, 80),
      acrylicKeychain: Boolean(r.acrylicKeychain), tablePop: Boolean(r.tablePop),
    }))
    .filter((i) => i.bottleType || i.quantity > 0)
    .slice(0, 30);
}

/** 明細 → 注文の集計値（一覧・検索・並び替え用）。ボトル種類は「A×3、B×2」の形 */
export function summarize(items: ItemInput[]) {
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
  return {
    bottleType: items.map((i) => (i.bottleType ? `${i.bottleType}×${i.quantity}` : "")).filter(Boolean).join("、") || null,
    quantity: items.reduce((s, i) => s + i.quantity, 0),
    led: items.some((i) => i.led), swarovski: items.some((i) => i.swarovski),
    acrylicKeychain: items.some((i) => i.acrylicKeychain), tablePop: items.some((i) => i.tablePop),
    neckLabel: uniq(items.map((i) => i.neckLabel)).join("、") || null,
    capLabel: uniq(items.map((i) => i.capLabel)).join("、") || null,
  };
}

/** 明細 → DB に書く形（空の文字は null） */
export const toRows = (items: ItemInput[]) => items.map((i, sort) => ({ ...i, sort, bottleType: i.bottleType || null, neckLabel: i.neckLabel || null, capLabel: i.capLabel || null }));
