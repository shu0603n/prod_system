import { useState } from "react";
import { STATUS_LIST } from "../../lib/adminOrders";

export type OrderInput = {
  status: string;
  customer: string;
  contact: string;
  product: string;
  qty: string;
  amount: string;
  deliveryDate: string;
  note: string;
};

export const emptyOrder: OrderInput = { status: "NEW", customer: "", contact: "", product: "", qty: "", amount: "", deliveryDate: "", note: "" };

/** 手動追加（モーダル）と詳細画面の編集で共通の入力フォーム */
export default function OrderForm({ initial, submitLabel, onSubmit, onCancel }: { initial: OrderInput; submitLabel: string; onSubmit: (v: OrderInput) => Promise<void>; onCancel?: () => void }) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof OrderInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  const row: React.CSSProperties = { display: "grid", gap: 4, fontSize: 13, color: "#4d595e" };
  const inp: React.CSSProperties = { width: "100%", boxSizing: "border-box", minHeight: 38, padding: "6px 10px", border: "1px solid #dbe6eb", borderRadius: 6, fontSize: 14, background: "#fff", color: "#1f2a30" };
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSubmit(v);
        setBusy(false);
      }}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: 12 }}>
        <label style={row}>お名前・店名<input style={inp} value={v.customer} onChange={set("customer")} required /></label>
        <label style={row}>連絡先（電話・メール）<input style={inp} value={v.contact} onChange={set("contact")} /></label>
        <label style={row}>ボトル<input style={inp} value={v.product} onChange={set("product")} placeholder="例: 750ml シャンパン" /></label>
        <label style={row}>本数<input style={inp} type="number" min={0} value={v.qty} onChange={set("qty")} /></label>
        <label style={row}>金額（円）<input style={inp} type="number" min={0} value={v.amount} onChange={set("amount")} /></label>
        <label style={row}>納期<input style={inp} type="date" value={v.deliveryDate} onChange={set("deliveryDate")} /></label>
        <label style={row}>ステータス
          <select style={inp} value={v.status} onChange={set("status")}>
            {STATUS_LIST.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
      </div>
      <label style={{ ...row, marginTop: 12 }}>備考<textarea style={{ ...inp, minHeight: 80 }} value={v.note} onChange={set("note")} /></label>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
        {onCancel && <button type="button" className="adm-btn" onClick={onCancel}>キャンセル</button>}
        <button type="submit" className="adm-btn pri" disabled={busy}>{busy ? "保存中…" : submitLabel}</button>
      </div>
    </form>
  );
}
