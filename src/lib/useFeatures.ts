import { useEffect, useState } from "react";
import { FEATURE_DEFAULTS, type FeatureMap } from "./features";

let cache: FeatureMap | null = null;
const subs = new Set<(f: FeatureMap) => void>();

/** 機能の表示設定を読み込む（サイドバーと各ページで共有） */
export async function reloadFeatures(): Promise<FeatureMap> {
  const j = await fetch("/api/admin/features").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  cache = (j?.features as FeatureMap | undefined) ?? cache ?? FEATURE_DEFAULTS;
  subs.forEach((f) => f(cache as FeatureMap));
  return cache;
}

export function useFeatures(): { features: FeatureMap; loaded: boolean } {
  const [f, setF] = useState<FeatureMap>(cache ?? FEATURE_DEFAULTS);
  const [loaded, setLoaded] = useState(cache !== null);
  useEffect(() => {
    subs.add(setF);
    void reloadFeatures().then(() => setLoaded(true));
    return () => void subs.delete(setF);
  }, []);
  return { features: f, loaded };
}
