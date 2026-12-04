/**
 * 保存デザインの仮ストア（DB未接続のため localStorage）。
 * 「画像を保存」で /design から登録し、/admin で一覧表示する。
 */
export interface SavedDesign {
  id: string;
  createdAt: string;
  summary: string; // 文字内容の要約
  withText: string; // 文字付き（dataURL）
  noText: string; // 文字なし（背景+画像）
  bgOnly: string; // 背景のみ
  photoOnly: string; // 画像のみ（透過PNG）
}

const KEY = "oricham-saved-designs";

export function loadDesigns(): SavedDesign[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as SavedDesign[];
  } catch {
    return [];
  }
}

/** 容量超過時は古いものから削除して再試行。保存できたら true */
export function addDesign(d: SavedDesign): boolean {
  const list = [d, ...loadDesigns()];
  while (list.length > 0) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch {
      if (list.length === 1) return false;
      list.pop();
    }
  }
  return false;
}

export function removeDesign(id: string) {
  localStorage.setItem(KEY, JSON.stringify(loadDesigns().filter((d) => d.id !== id)));
}
