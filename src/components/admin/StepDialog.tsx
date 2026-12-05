import { useState } from "react";
import { Portal } from "./AdminLayout";
import { ORDER_OPTIONS, type AdminOrder } from "../../lib/adminOrders";

export type StepKey = "start" | "produced" | "ship" | "deliver";

type Field = { key: string; label: string; kind: "date" | "text" | "printer" | "printMethod" | "shipping" };
/** ステータスごとの「次へ進める」操作: ボタン名・入力項目（日付は自動で今日・任意で修正）・進む先 */
export const STEPS: Record<StepKey, { from: string; button: string; title: string; to: string; fields: Field[]; stamp: string }> = {
  start: { from: "PAID", button: "制作開始", title: "制作を開始する", to: "制作中", stamp: "productionStartedAt", fields: [{ key: "productionStartedAt", label: "制作開始日", kind: "date" }, { key: "printer", label: "印刷機（任意）", kind: "printer" }, { key: "printMethod", label: "印刷方式（任意）", kind: "printMethod" }] },
  produced: { from: "IN_PRODUCTION", button: "制作完了", title: "制作を完了する", to: "制作完了", stamp: "producedAt", fields: [{ key: "producedAt", label: "制作完了日", kind: "date" }] },
  ship: { from: "PRODUCED", button: "発送", title: "発送する", to: "発送済", stamp: "shippedAt", fields: [{ key: "shippedAt", label: "発送日", kind: "date" }, { key: "shippingMethod", label: "配送方法（任意）", kind: "shipping" }, { key: "trackingNo", label: "追跡番号（任意）", kind: "text" }] },
  deliver: { from: "SHIPPED", button: "納品完了", title: "納品完了にする", to: "納品完了", stamp: "deliveredAt", fields: [{ key: "deliveredAt", label: "納品日", kind: "date" }] },
};
export const stepFor = (status: string): StepKey | null => (Object.keys(STEPS) as StepKey[]).find((k) => STEPS[k].from === status) ?? null;

const today = () => new Date().toISOString().slice(0, 10);

export default function StepDialog({ order, step, onClose, onDone }: { order: AdminOrder; step: StepKey; onClose: () => void; onDone: () => void }) {
  const cfg = STEPS[step];
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(cfg.fields.map((f) => [f.key, f.kind === "date" ? today() : String((order as unknown as Record<string, unknown>)[f.key] ?? "")])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async () => {
    setBusy(true); setErr("");
    const r = await fetch("/api/admin/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: order.id, step, ...v }) });
    if (r.ok) onDone(); else setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "更新できませんでした");
    setBusy(false);
  };
  const inp: React.CSSProperties = { height: 40, padding: "0 10px", border: "1px solid #c3d3db", borderRadius: 6, fontSize: 14, background: "#fff", fontFamily: "inherit", width: "100%" };
  const opts = (k: Field["kind"]) => (k === "printer" ? ORDER_OPTIONS.printer : k === "printMethod" ? ORDER_OPTIONS.printMethod : ORDER_OPTIONS.shippingMethod);
  return (
    <Portal>
      <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={onClose}>
        <div className="adm-card" role="dialog" aria-modal="true" aria-label={cfg.title} onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 420, padding: 20 }}>
          <h2 className="adm-h2">{cfg.title}　{order.no}</h2>
          <p style={{ fontSize: 13, color: "#4d595e", margin: "10px 0 14px" }}>{order.customer || order.storeName}　{order.bottleType} {order.qty}本</p>
          <div style={{ display: "grid", gap: 12 }}>
            {cfg.fields.map((f) => (
              <label key={f.key} style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>{f.label}
                {f.kind === "date" ? <input type="date" style={inp} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
                  : f.kind === "text" ? <input style={inp} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
                  : <select style={inp} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}><option value="">未選択</option>{opts(f.kind).map((o) => <option key={o} value={o}>{o}</option>)}</select>}
              </label>
            ))}
          </div>
          <p style={{ fontSize: 12, color: "#77878f", margin: "12px 0 0" }}>確定すると、日付が記録され、ステータスが「{cfg.to}」になります。</p>
          {err && <p role="alert" style={{ color: "#c62d33", fontSize: 13 }}>{err}</p>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
            <button className="adm-btn" onClick={onClose}>キャンセル</button>
            <button className="adm-btn pri" disabled={busy} onClick={submit}>{busy ? "更新中…" : `${cfg.button}を確定`}</button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
