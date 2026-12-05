import { useMemo, useState } from "react";
import { Portal } from "./AdminLayout";

export type CustomerLite = { id: number; name: string; storeName: string; tel: string; postalCode: string; address: string; media: string };
const FIELDS: { key: keyof Omit<CustomerLite, "id">; label: string }[] = [
  { key: "name", label: "アカウント名" },
  { key: "storeName", label: "店名" },
  { key: "tel", label: "電話番号" },
  { key: "postalCode", label: "郵便番号" },
  { key: "address", label: "住所" },
  { key: "media", label: "媒体" },
];
const norm = (s: string) => s.toLowerCase().replace(/[\s\-ー－]/g, "");

/** 注文にアカウント（顧客）を紐づける専用モーダル。項目ごとに検索して選ぶ */
export default function CustomerPicker({ customers, currentId, onPick, onClose }: { customers: CustomerLite[]; currentId: string; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState<Record<string, string>>({});
  const rows = useMemo(
    () => customers.filter((c) => FIELDS.every((f) => !q[f.key] || norm(c[f.key] ?? "").includes(norm(q[f.key])))),
    [customers, q],
  );
  const inp: React.CSSProperties = { height: 36, padding: "0 10px", border: "1px solid #c3d3db", borderRadius: 6, fontSize: 13, background: "#fff", fontFamily: "inherit", width: "100%", boxSizing: "border-box" };
  const active = Object.values(q).some(Boolean);
  return (
    <Portal>
      <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={onClose}>
        <div className="adm-card" role="dialog" aria-modal="true" aria-label="アカウントを紐づける" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 880, maxHeight: "90vh", display: "flex", flexDirection: "column", padding: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h2 className="adm-h2" style={{ flex: 1, margin: 0 }}>アカウントを紐づける</h2>
            <button className="adm-btn sm" onClick={onClose}>閉じる</button>
          </div>
          <p style={{ fontSize: 12, color: "#77878f", margin: "6px 0 10px" }}>各項目に入力して絞り込み（部分一致・すべての条件を満たすものを表示）。選ぶと、空の項目に顧客の情報が補完されます。</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 }}>
            {FIELDS.map((f) => (
              <label key={f.key} style={{ display: "grid", gap: 3, fontSize: 11, color: "#77878f" }}>{f.label}
                <input style={inp} value={q[f.key] ?? ""} onChange={(e) => setQ((p) => ({ ...p, [f.key]: e.target.value }))} placeholder={`${f.label}で検索`} />
              </label>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "10px 0 6px", fontSize: 12, color: "#4d595e" }}>
            <span>{rows.length}件{active ? `（全${customers.length}件中）` : ""}</span>
            {active && <button className="adm-btn sm" onClick={() => setQ({})}>条件をクリア</button>}
            <span style={{ flex: 1 }} />
            <button className="adm-btn sm" onClick={() => { onPick(""); onClose(); }} disabled={!currentId}>紐づけを外す</button>
          </div>
          <div style={{ overflow: "auto", border: "1px solid #e6edf1", borderRadius: 8, minHeight: 120 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead><tr style={{ color: "#77878f", textAlign: "left", background: "#f7fafc", position: "sticky", top: 0 }}>{FIELDS.map((f) => <th key={f.key} style={{ padding: "6px 8px", whiteSpace: "nowrap" }}>{f.label}</th>)}<th /></tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={FIELDS.length + 1} style={{ padding: 20, textAlign: "center", color: "#77878f" }}>該当するアカウントがありません</td></tr>}
                {rows.map((c) => {
                  const on = String(c.id) === currentId;
                  return (
                    <tr key={c.id} onClick={() => { onPick(String(c.id)); onClose(); }} style={{ borderTop: "1px solid #eef2f5", cursor: "pointer", background: on ? "#eaf3fd" : undefined }}>
                      {FIELDS.map((f) => <td key={f.key} style={{ padding: "7px 8px", maxWidth: f.key === "address" ? 260 : 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: f.key === "name" ? 700 : undefined }} title={c[f.key] ?? ""}>{c[f.key] || "-"}</td>)}
                      <td style={{ padding: "7px 8px", textAlign: "right" }}>{on ? <b style={{ color: "#3385f0" }}>選択中</b> : <span className="adm-btn sm">選ぶ</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Portal>
  );
}
