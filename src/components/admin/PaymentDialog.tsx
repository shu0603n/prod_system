import { useState } from "react";
import { Portal } from "./AdminLayout";
import type { AdminOrder } from "../../lib/adminOrders";

/** 入金確認: 入金金額（任意）を入れて「入金確認済」にする。入金確認フラグは自動でONになる */
export default function PaymentDialog({ order, onClose, onDone }: { order: AdminOrder; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState(order.invoiceTotal !== null ? String(order.invoiceTotal) : order.amount !== null ? String(order.amount) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async () => {
    setBusy(true); setErr("");
    const r = await fetch("/api/admin/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: order.id, confirmPayment: true, paidAmount: amount === "" ? null : Number(amount) }) });
    if (r.ok) onDone(); else setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "更新できませんでした");
    setBusy(false);
  };
  return (
    <Portal>
      <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={onClose}>
        <div className="adm-card" role="dialog" aria-modal="true" aria-label="入金確認" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 420, padding: 20 }}>
          <h2 className="adm-h2">入金確認　{order.no}</h2>
          <p style={{ fontSize: 13, color: "#4d595e", margin: "10px 0 14px" }}>{order.customer || order.storeName}{order.invoiceTotal !== null && <>　請求額 <b>¥{order.invoiceTotal.toLocaleString("ja-JP")}</b></>}</p>
          <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>入金金額（円・任意）
            <input type="number" min={0} inputMode="numeric" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} style={{ height: 40, padding: "0 10px", border: "1px solid #c3d3db", borderRadius: 6, fontSize: 15 }} />
          </label>
          <p style={{ fontSize: 12, color: "#77878f", margin: "10px 0 0" }}>確認すると、入金確認フラグがONになり、ステータスが「入金確認済」になります。</p>
          {err && <p role="alert" style={{ color: "#c62d33", fontSize: 13 }}>{err}</p>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
            <button className="adm-btn" onClick={onClose}>キャンセル</button>
            <button className="adm-btn pri" disabled={busy} onClick={submit}>{busy ? "更新中…" : "入金を確認する"}</button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
