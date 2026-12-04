import { useState } from "react";
import { ORDER_COLUMNS, ORDER_OPTIONS, STATUS_LIST, type AdminOrder } from "../../lib/adminOrders";

export type OrderInput = Record<string, string | boolean>;

const SKIP = new Set(["orderCount"]); // 発注回数は自動計算（入力不可）

export const emptyOrder: OrderInput = Object.fromEntries(
  ORDER_COLUMNS.filter((c) => !SKIP.has(c.key as string)).map((c) => [c.key, c.kind === "bool" ? false : c.key === "status" ? "NEW" : ""]),
);

/** 注文 → フォームの初期値 */
export function toInput(o: AdminOrder): OrderInput {
  const out: OrderInput = {};
  for (const c of ORDER_COLUMNS) {
    if (SKIP.has(c.key as string)) continue;
    const v = o[c.key as keyof AdminOrder];
    out[c.key] = c.kind === "bool" ? Boolean(v) : v === null || v === undefined ? "" : String(v);
  }
  return out;
}

/** 手動追加（モーダル）と詳細画面の編集で共通の入力フォーム（項目は元の注文管理表と同じ） */
export default function OrderForm({ initial, submitLabel, onSubmit, onCancel }: { initial: OrderInput; submitLabel: string; onSubmit: (v: OrderInput) => Promise<void>; onCancel?: () => void }) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const row: React.CSSProperties = { display: "grid", gap: 4, fontSize: 13, color: "#4d595e" };
  const inp: React.CSSProperties = { width: "100%", boxSizing: "border-box", minHeight: 38, padding: "6px 10px", border: "1px solid #dbe6eb", borderRadius: 6, fontSize: 14, background: "#fff", color: "#1f2a30" };
  const set = (k: string, val: string | boolean) => setV((p) => ({ ...p, [k]: val }));
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSubmit(v);
        setBusy(false);
      }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(220px,100%),1fr))", gap: 12 }}>
        {ORDER_COLUMNS.filter((c) => !SKIP.has(c.key as string)).map((c) => {
          const k = c.key as string;
          if (k === "status")
            return (
              <label key={k} style={row}>{c.label}
                <select style={inp} value={String(v[k])} onChange={(e) => set(k, e.target.value)}>
                  {STATUS_LIST.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </label>
            );
          if (c.kind === "bool")
            return (
              <label key={k} style={{ ...row, gridAutoFlow: "column", justifyContent: "start", alignItems: "center", gap: 8, minHeight: 38, alignSelf: "end" }}>
                <input type="checkbox" checked={Boolean(v[k])} onChange={(e) => set(k, e.target.checked)} style={{ width: 18, height: 18 }} />{c.label}
              </label>
            );
          if (c.kind === "select") {
            const opts = ORDER_OPTIONS[k as keyof typeof ORDER_OPTIONS] as readonly string[];
            return (
              <label key={k} style={row}>{c.label}
                <select style={inp} value={String(v[k])} onChange={(e) => set(k, e.target.value)}>
                  <option value="">未選択</option>
                  {(v[k] && !opts.includes(String(v[k])) ? [...opts, String(v[k])] : opts).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </label>
            );
          }
          if (c.kind === "textarea")
            return <label key={k} style={{ ...row, gridColumn: "1 / -1" }}>{c.label}<textarea style={{ ...inp, minHeight: 64 }} value={String(v[k])} onChange={(e) => set(k, e.target.value)} /></label>;
          return (
            <label key={k} style={row}>{c.label}
              <input style={inp} type={c.kind === "number" ? "number" : c.kind === "date" ? "date" : "text"} min={c.kind === "number" ? 0 : undefined} value={String(v[k])} onChange={(e) => set(k, e.target.value)} />
            </label>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
        {onCancel && <button type="button" className="adm-btn" onClick={onCancel}>キャンセル</button>}
        <button type="submit" className="adm-btn pri" disabled={busy}>{busy ? "保存中…" : submitLabel}</button>
      </div>
    </form>
  );
}
