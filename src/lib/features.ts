/** 機能ごとの表示設定（パラメータ管理で切り替え）。on=本番 / demo=デモ表示 / off=非表示 */
export type FeatureMode = "on" | "demo" | "off";
export const FEATURES = [
  { key: "inventory", label: "在庫管理（仕入れ・在庫・注文の引当）", modes: ["on", "demo", "off"] as FeatureMode[] },
  { key: "invoice", label: "請求書発行", modes: ["demo", "off"] as FeatureMode[] },
] as const;
export type FeatureKey = (typeof FEATURES)[number]["key"];
export type FeatureMap = Record<FeatureKey, FeatureMode>;
export const FEATURE_DEFAULTS: FeatureMap = { inventory: "demo", invoice: "demo" };
export const MODE_LABEL: Record<FeatureMode, string> = { on: "有効（本番）", demo: "デモ表示", off: "表示しない" };
