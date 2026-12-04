import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import OrderForm, { emptyOrder, type OrderInput } from "../../components/admin/OrderForm";
import AdminLayout from "../../components/admin/AdminLayout";
import { STATUS_LIST, fetchOrders, statusOf, type AdminOrder } from "../../lib/adminOrders";
import { removeDesign } from "../../lib/savedDesigns";

const IMAGES = [
  ["withText", "文字あり", "jpg"],
  ["noText", "文字なし", "jpg"],
  ["bgOnly", "背景のみ", "jpg"],
  ["photoOnly", "素材のみ（透過）", "png"],
] as const;

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [source, setSource] = useState<"server" | "local">("server");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<string>("ALL");
  const [period, setPeriod] = useState<"all" | "month">("all");
  const [view, setView] = useState<AdminOrder | null>(null);
  const [msg, setMsg] = useState("");
  const [adding, setAdding] = useState(false);
  const q = String(router.query.q ?? "").toLowerCase();

  const load = useCallback(async () => {
    setLoading(true);
    const r = await fetchOrders();
    setOrders(r.orders);
    setSource(r.source);
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const inPeriod = useMemo(() => {
    const ym = new Date().toISOString().slice(0, 7);
    return orders.filter((o) => period === "all" || o.createdAt.startsWith(ym));
  }, [orders, period]);
  const counts = (k: string) => (k === "ALL" ? inPeriod.length : inPeriod.filter((o) => o.status === k).length);
  const rows = inPeriod.filter((o) => (tab === "ALL" || o.status === tab) && (q === "" || [o.no, o.customer, o.contact, o.product, o.note, o.design?.summary ?? ""].some((v) => v.toLowerCase().includes(q))));

  const call = async (method: string, url: string, body?: unknown) => {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) setMsg(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "失敗しました");
    else setMsg("");
    await load();
  };
  const setStatus = (o: AdminOrder, status: string) => (source === "server" ? call("PATCH", "/api/admin/orders", { id: o.id, status }) : undefined);
  const del = async (o: AdminOrder) => {
    if (!window.confirm(`${o.no} を削除しますか？（画像も削除されます）`)) return;
    if (source === "server") await call("DELETE", `/api/admin/orders?id=${o.id}`);
    else {
      removeDesign(String(o.id));
      await load();
    }
  };
  const add = async (v: OrderInput) => {
    const r = await fetch("/api/admin/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: v.status, customer: v.customer, contact: v.contact, product: v.product, qty: v.qty, amount: v.amount, deliveryDate: v.deliveryDate, note: v.note }),
    });
    if (r.ok) {
      setAdding(false);
      setMsg("");
      await load();
    } else setMsg(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "追加できませんでした");
  };

  return (
    <AdminLayout
      title="注文管理表"
      crumb="注文管理表"
      actions={<><span className="adm-chip" style={{ background: "#eaf0f3", color: "#4d595e" }}>{source === "server" ? "DB" : "仮保存（DB未接続）"}</span><button className="adm-btn" onClick={load}>再取得</button>{source === "server" && <button className="adm-btn pri" onClick={() => setAdding(true)}>＋ 手動で追加</button>}</>}
    >
      {msg && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16, background: "#fdeceb", color: "#c62d33" }}>{msg}</div>}
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
        <div className="adm-seg" role="group" aria-label="期間">
          <button className={period === "all" ? "on" : ""} onClick={() => setPeriod("all")}>全て</button>
          <button className={period === "month" ? "on" : ""} onClick={() => setPeriod("month")}>当月</button>
        </div>
      </div>
      <div className="adm-tabs" role="tablist">
        {[{ key: "ALL", label: "全て" }, ...STATUS_LIST].map((s) => (
          <button key={s.key} role="tab" aria-selected={tab === s.key} className={`adm-tab${tab === s.key ? " on" : ""}`} onClick={() => setTab(s.key)}>
            {s.label}<span className="adm-badge">{counts(s.key)}</span>
          </button>
        ))}
      </div>
      <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table className="adm-table">
          <thead>
            <tr>{["注文番号", "ステータス", "お名前・店名", "連絡先", "ボトル", "本数", "金額", "納期", "画像", "注文日", ""].map((h) => <th key={h} scope="col">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((o) => {
              const st = statusOf(o.status);
              return (
                <tr key={o.id}>
                  <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{source === "server" ? <Link href={`/admin/orders/${o.id}`} style={{ color: "inherit" }}>{o.no}</Link> : o.no}</td>
                  <td>
                    {source === "server" ? (
                      <select
                        aria-label={`${o.no} のステータス`}
                        value={o.status}
                        onChange={(e) => setStatus(o, e.target.value)}
                        style={{ color: st.fg, background: st.bg, border: 0, borderRadius: 999, padding: "5px 10px", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
                      >
                        {STATUS_LIST.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                      </select>
                    ) : <span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span>}
                  </td>
                  <td>{o.customer || <span style={{ color: "#9caeb8" }}>-</span>}</td>
                  <td>{o.contact || <span style={{ color: "#9caeb8" }}>-</span>}</td>
                  <td>{o.product || <span style={{ color: "#9caeb8" }}>-</span>}</td>
                  <td>{o.qty}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{o.amount === null ? <span style={{ color: "#9caeb8" }}>-</span> : `¥${o.amount.toLocaleString("ja-JP")}`}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{o.deliveryDate || <span style={{ color: "#9caeb8" }}>-</span>}</td>
                  <td>
                    {o.design ? (
                      <div style={{ display: "flex", gap: 6 }}>
                        {IMAGES.map(([k, label]) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={k} className="adm-thumb" src={o.design?.[k]} alt={`${o.no} ${label}`} title={label} onClick={() => setView(o)} />
                        ))}
                      </div>
                    ) : <span style={{ color: "#9caeb8" }}>-</span>}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>{new Date(o.createdAt).toLocaleDateString("ja-JP")}</td>
                  <td>
                    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                      {source === "server" && <Link href={`/admin/orders/${o.id}`} className="adm-btn sm">編集</Link>}
                      <button className="adm-btn sm dng" onClick={() => del(o)}>削除</button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={11} style={{ padding: 32, textAlign: "center", color: "#77878f" }}>該当する注文がありません（/design の「注文する」を押すと、ここに登録されます）</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {adding && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 100 }} onClick={() => setAdding(false)}>
          <div className="adm-card" role="dialog" aria-modal="true" aria-label="注文を手動で追加" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 720, maxHeight: "92vh", overflowY: "auto", padding: 20 }}>
            <h2 className="adm-h2">注文を手動で追加</h2>
            <OrderForm initial={emptyOrder} submitLabel="追加する" onSubmit={add} onCancel={() => setAdding(false)} />
          </div>
        </div>
      )}

      {view?.design && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 100 }} onClick={() => setView(null)}>
          <div className="adm-card" role="dialog" aria-modal="true" aria-label="注文の画像" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 920, maxHeight: "92vh", overflowY: "auto", padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
              <h2 className="adm-h2">{view.no}　{view.customer}</h2>
              <button className="adm-btn sm" onClick={() => setView(null)}>閉じる</button>
            </div>
            <div style={{ fontSize: 12, color: "#77878f", marginBottom: 14 }}>文字: {view.design.summary || "（なし）"}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 14 }}>
              {IMAGES.map(([k, label, ext]) => (
                <figure key={k} style={{ margin: 0 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={view.design?.[k]} alt={label} style={{ width: "100%", display: "block", borderRadius: 8, border: "1px solid #dbe6eb", background: "repeating-conic-gradient(#eef3f6 0 25%,#fff 0 50%) 0 0/16px 16px" }} />
                  <figcaption style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, marginTop: 6 }}>
                    <b>{label}</b>
                    <a href={view.design?.[k]} download={`${view.no}-${label}.${ext}`} className="adm-btn sm pri">ダウンロード</a>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
