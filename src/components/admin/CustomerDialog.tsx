import { useState } from "react";
import { ORDER_OPTIONS } from "../../lib/adminOrders";
import { Portal } from "./AdminLayout";

export type CustomerInput = { name: string; storeName: string; tel: string; postalCode: string; address: string; media: string; note: string };
export const emptyCustomer: CustomerInput = { name: "", storeName: "", tel: "", postalCode: "", address: "", media: "", note: "" };

/** 顧客（アカウント）の登録・編集ダイアログ */
export default function CustomerDialog({ title, initial, onSave, onClose }: { title: string; initial: CustomerInput; onSave: (v: CustomerInput) => Promise<string | null>; onClose: () => void }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const row: React.CSSProperties = { display: "grid", gap: 4, fontSize: 13, color: "#4d595e" };
  const inp: React.CSSProperties = { width: "100%", minHeight: 38, padding: "6px 10px", border: "1px solid #dbe6eb", borderRadius: 6, fontSize: 14, background: "#fff", color: "#1f2a30" };
  const t = (k: keyof CustomerInput, label: string, extra?: React.CSSProperties) => (
    <label style={{ ...row, ...extra }}>{label}<input style={inp} value={v[k]} onChange={(e) => setV((p) => ({ ...p, [k]: e.target.value }))} /></label>
  );
  const opts = v.media && !(ORDER_OPTIONS.media as readonly string[]).includes(v.media) ? [...ORDER_OPTIONS.media, v.media] : ORDER_OPTIONS.media;
  return (
    <Portal>
      <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={onClose}>
        <form
          className="adm-card" role="dialog" aria-modal="true" aria-label={title}
          onClick={(e) => e.stopPropagation()}
          onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr((await onSave(v)) ?? ""); setBusy(false); }}
          style={{ width: "100%", maxWidth: 640, maxHeight: "92vh", overflowY: "auto", padding: 20 }}
        >
          <h2 className="adm-h2">{title}</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(240px,100%),1fr))", gap: 12, marginTop: 14 }}>
            {t("name", "アカウント名 *", { gridColumn: "1 / -1" })}
            {t("storeName", "店名")}
            {t("tel", "TEL")}
            {t("postalCode", "郵便番号")}
            <label style={row}>媒体
              <select style={inp} value={v.media} onChange={(e) => setV((p) => ({ ...p, media: e.target.value }))}>
                <option value="">未選択</option>
                {opts.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
            <label style={{ ...row, gridColumn: "1 / -1" }}>住所<textarea style={{ ...inp, minHeight: 56 }} value={v.address} onChange={(e) => setV((p) => ({ ...p, address: e.target.value }))} /></label>
            <label style={{ ...row, gridColumn: "1 / -1" }}>メモ<textarea style={{ ...inp, minHeight: 56 }} value={v.note} onChange={(e) => setV((p) => ({ ...p, note: e.target.value }))} /></label>
          </div>
          {err && <p role="alert" style={{ color: "#c62d33", fontSize: 13 }}>{err}</p>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
            <button type="button" className="adm-btn" onClick={onClose}>キャンセル</button>
            <button type="submit" className="adm-btn pri" disabled={busy || !v.name.trim()}>{busy ? "保存中…" : "保存する"}</button>
          </div>
        </form>
      </div>
    </Portal>
  );
}
