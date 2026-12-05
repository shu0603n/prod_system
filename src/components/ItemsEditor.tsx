import { emptyItem, type ItemInput } from "../lib/orderItems";

export type Theme = { card: string; line: string; text: string; sub: string; accent: string; input: string };
export const LIGHT: Theme = { card: "#fbfcfd", line: "#dbe3ea", text: "#1d2a33", sub: "#6b7c88", accent: "#06c755", input: "#fff" };
export const DARK: Theme = { card: "#1c1c21", line: "#3a3a40", text: "#f4efe4", sub: "#d7d1c6", accent: "#d4af37", input: "#151518" };

type Opts = Record<string, string[]>;

/** ボトル明細（複数行）の入力部品。/order・/estimate・3Dプレビューの注文で共通利用 */
export default function ItemsEditor({ items, onChange, opts, theme = LIGHT, bottleRequired = true, bottleTypes }: { items: ItemInput[]; onChange: (v: ItemInput[]) => void; opts: Opts; theme?: Theme; bottleRequired?: boolean; bottleTypes?: string[] }) {
  const T = theme;
  const inp: React.CSSProperties = { width: "100%", minHeight: 46, padding: "10px 12px", border: `1px solid ${T.line}`, borderRadius: 10, fontSize: 16, background: T.input, color: T.text, boxSizing: "border-box", fontFamily: "inherit" };
  const lab: React.CSSProperties = { display: "grid", gap: 6, fontSize: 13, fontWeight: 700, color: T.sub };
  const set = (i: number, patch: Partial<ItemInput>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const sel = (i: number, k: "neckLabel" | "capLabel", label: string, list: string[] = []) => (
    <label style={lab}>{label}
      <select style={inp} value={items[i][k]} onChange={(e) => set(i, { [k]: e.target.value })}><option value="">選択してください</option>{list.map((o) => <option key={o} value={o}>{o}</option>)}</select>
    </label>
  );
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {items.map((it, i) => (
        <div key={i} style={{ border: `1px solid ${T.line}`, borderRadius: 12, padding: 12, display: "grid", gap: 12, background: T.card }}>
          <div style={{ display: "flex", alignItems: "center", color: T.text }}><b style={{ fontSize: 14 }}>ボトル {i + 1}</b><span style={{ flex: 1 }} />{items.length > 1 && <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} style={{ border: 0, background: "none", color: "#e0555b", fontSize: 13, cursor: "pointer" }}>削除</button>}</div>
          <label style={lab}>ボトル種類{bottleRequired && " *"}
            <select style={inp} required={bottleRequired} value={it.bottleType} onChange={(e) => set(i, { bottleType: e.target.value })}><option value="">選択してください</option>{(bottleTypes ?? opts.bottle_type ?? []).map((o) => <option key={o} value={o}>{o}</option>)}</select>
          </label>
          <label style={lab}>本数 *<input style={inp} type="number" required min={1} inputMode="numeric" value={it.quantity || ""} onChange={(e) => set(i, { quantity: Number(e.target.value) || 0 })} /></label>
          {sel(i, "neckLabel", "ネックシール", opts.neck_label)}
          {sel(i, "capLabel", "キャップシール", opts.cap_label)}
          <div style={{ display: "grid", gap: 8 }}>
            <span style={lab}>オプション</span>
            {([["led", "LED"], ["swarovski", "スワロ"], ["acrylicKeychain", "アクキー"], ["tablePop", "卓上ポップ"]] as const).map(([k, l]) => (
              <label key={k} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, color: T.text }}><input type="checkbox" style={{ width: 20, height: 20 }} checked={it[k]} onChange={(e) => set(i, { [k]: e.target.checked })} />{l}</label>
            ))}
          </div>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...items, emptyItem()])} disabled={items.length >= 30} style={{ minHeight: 44, border: `1px dashed ${T.accent}`, borderRadius: 10, background: "transparent", color: T.accent, fontWeight: 800, fontSize: 15, cursor: "pointer" }}>＋ ボトルを追加する</button>
      <p style={{ margin: 0, fontSize: 13, color: T.sub }}>合計 <b style={{ color: T.text }}>{items.reduce((n, i) => n + i.quantity, 0)}本</b></p>
    </div>
  );
}
