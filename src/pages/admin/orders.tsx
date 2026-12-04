import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import OrderForm, { emptyOrder, type OrderInput } from "../../components/admin/OrderForm";
import AdminLayout, { IconSvg, Portal } from "../../components/admin/AdminLayout";
import { ORDER_COLUMNS, STATUS_LIST, fetchOrders, statusOf, type AdminOrder } from "../../lib/adminOrders";
import { removeDesign } from "../../lib/savedDesigns";

const IMAGES = [
  ["withText", "文字あり", "jpg"],
  ["noText", "文字なし", "jpg"],
  ["bgOnly", "背景のみ", "jpg"],
  ["photoOnly", "素材のみ（透過）", "png"],
] as const;

const ymOf = (o: AdminOrder) => (o.orderDate || o.createdAt).slice(0, 7);
const shiftMonth = (ym: string, d: number) => {
  const [y, m] = ym.split("-").map(Number);
  const t = new Date(y, m - 1 + d, 1);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}`;
};
const ymLabel = (ym: string) => `${ym.slice(0, 4)}年${Number(ym.slice(5))}月`;
const dash = <span style={{ color: "#9caeb8" }}>-</span>;

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [source, setSource] = useState<"server" | "local">("server");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<string>("ALL");
  const [ym, setYm] = useState<string | null>(null); // null = 全て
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

  const inPeriod = useMemo(() => orders.filter((o) => ym === null || ymOf(o) === ym), [orders, ym]);
  const counts = (k: string) => (k === "ALL" ? inPeriod.length : inPeriod.filter((o) => o.status === k).length);
  const rows = inPeriod.filter(
    (o) =>
      (tab === "ALL" || o.status === tab) &&
      (q === "" || [o.no, o.designNumber, o.customer, o.customerAccount, o.storeName, o.personalName, o.receiptName, o.tel, o.bottleType, o.address, o.design?.summary ?? ""].some((v) => v.toLowerCase().includes(q))),
  );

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
    const r = await fetch("/api/admin/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) });
    if (r.ok) {
      setAdding(false);
      setMsg("");
      await load();
    } else setMsg(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "追加できませんでした");
  };

  const cell = (o: AdminOrder, key: string, kind?: string) => {
    if (key === "status") {
      const st = statusOf(o.status);
      return source === "server" ? (
        <select aria-label={`${o.no} のステータス`} value={o.status} onChange={(e) => setStatus(o, e.target.value)} style={{ color: st.fg, background: st.bg, border: 0, borderRadius: 999, padding: "5px 10px", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
          {STATUS_LIST.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      ) : <span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span>;
    }
    if (kind === "customer") return o.customerId ? <Link href={`/admin/customers/${o.customerId}`} style={{ color: "#3385f0", fontWeight: 700 }}>{o.customerAccount}</Link> : dash;
    if (kind === "files")
      return o.files.length ? (
        <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>{o.files.map((f) => <a key={f.entry} href={f.url} target="_blank" rel="noreferrer" style={{ color: "#3385f0" }} title={f.name}>{f.name.length > 14 ? `${f.name.slice(0, 13)}…` : f.name}</a>)}</span>
      ) : dash;
    const v = o[key as keyof AdminOrder];
    if (kind === "bool") return <b style={{ color: v ? "#126a3a" : "#9caeb8" }}>{v ? "○" : "-"}</b>;
    if (key === "amount") return v === null ? dash : `¥${Number(v).toLocaleString("ja-JP")}`;
    if (key === "designNumber") return source === "server" ? <Link href={`/admin/orders/${o.id}`} style={{ color: "inherit", fontWeight: 700 }}>{String(v) || o.no}</Link> : String(v) || o.no;
    if (key === "orderDate") return String(v || o.createdAt.slice(0, 10)).replace(/-/g, "/");
    return v === "" || v === null || v === undefined ? dash : String(v);
  };

  return (
    <AdminLayout
      title="注文管理表"
      crumb="注文管理表"
      actions={<><span className="adm-chip" style={{ background: "#eaf0f3", color: "#4d595e" }}>{source === "server" ? "DB" : "仮保存（DB未接続）"}</span><button className="adm-btn" onClick={load}>再取得</button>{source === "server" && <button className="adm-btn pri" onClick={() => setAdding(true)}>＋ 手動で追加</button>}</>}
    >
      {msg && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16, background: "#fdeceb", color: "#c62d33" }}>{msg}</div>}
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <div className="adm-seg" role="group" aria-label="期間">
          <button className={ym === null ? "on" : ""} onClick={() => setYm(null)}>全て</button>
        </div>
        <span aria-hidden style={{ color: "#c3d3db" }}>|</span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }} role="group" aria-label="月の切り替え">
          <button className="adm-btn sm" aria-label="前の月" onClick={() => setYm(shiftMonth(ym ?? new Date().toISOString().slice(0, 7), -1))}>＜</button>
          <button className={`adm-btn sm${ym !== null ? " pri" : ""}`} style={{ minWidth: 110 }} onClick={() => setYm(new Date().toISOString().slice(0, 7))}>{ymLabel(ym ?? new Date().toISOString().slice(0, 7))}</button>
          <button className="adm-btn sm" aria-label="次の月" onClick={() => setYm(shiftMonth(ym ?? new Date().toISOString().slice(0, 7), 1))}>＞</button>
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
            <tr>{[...ORDER_COLUMNS.map((c) => c.label), "画像", ""].map((h, i) => <th key={i} scope="col">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                {ORDER_COLUMNS.map((c) => (
                  <td key={c.key} style={{ whiteSpace: c.key === "address" ? "normal" : "nowrap", minWidth: c.key === "address" ? 200 : undefined }}>{cell(o, c.key as string, c.kind)}</td>
                ))}
                <td>
                  {o.design ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="adm-thumb" src={o.design.withText} alt={`${o.no} 文字あり`} title="押すと詳細を表示" onClick={() => (source === "server" ? router.push(`/admin/orders/${o.id}`) : setView(o))} />
                  ) : dash}
                </td>
                <td>
                  <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                    {source === "server" && <Link href={`/admin/orders/${o.id}`} className="adm-btn ico" aria-label="編集" title="編集"><IconSvg kind="edit" /></Link>}
                    <button className="adm-btn ico dng" aria-label="削除" title="削除" onClick={() => del(o)}><IconSvg kind="del" /></button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={ORDER_COLUMNS.length + 2} style={{ padding: 32, textAlign: "center", color: "#77878f" }}>該当する注文がありません（/design の「注文する」を押すか、「＋ 手動で追加」で登録できます）</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {adding && (
        <Portal>
        <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 100 }} onClick={() => setAdding(false)}>
          <div className="adm-card" role="dialog" aria-modal="true" aria-label="注文を手動で追加" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 820, maxHeight: "92vh", overflowY: "auto", padding: 20 }}>
            <h2 className="adm-h2">注文を手動で追加</h2>
            <OrderForm initial={emptyOrder} submitLabel="追加する" onSubmit={add} onCancel={() => setAdding(false)} />
          </div>
        </div>
        </Portal>
      )}

      {view?.design && (
        <Portal>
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
        </Portal>
      )}
    </AdminLayout>
  );
}
