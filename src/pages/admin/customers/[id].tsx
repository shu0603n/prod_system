import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import AdminLayout, { IconSvg } from "../../../components/admin/AdminLayout";
import CustomerDialog, { type CustomerInput } from "../../../components/admin/CustomerDialog";
import { fetchOrders, statusOf, type AdminOrder } from "../../../lib/adminOrders";

type Detail = CustomerInput & { id: number; orderCount: number; orders: { id: number; no: string; orderer: string; designNumber: string; status: string; qty: number; amount: number | null; bottleType: string; date: string }[] };

/** 顧客の詳細: 情報と注文履歴。注文（注文者は自由入力）をここから紐づけ・解除できる */
export default function CustomerDetail() {
  const router = useRouter();
  const id = Number(router.query.id);
  const [c, setC] = useState<Detail | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "none">("loading");
  const [free, setFree] = useState<AdminOrder[]>([]);
  const [pick, setPick] = useState("");
  const [edit, setEdit] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    if (!Number.isFinite(id)) return;
    const r = await fetch(`/api/admin/customers?id=${id}`).catch(() => null);
    const row = r?.ok ? ((await r.json()) as { customers: Detail[] }).customers[0] : undefined;
    setC(row ?? null); setState(row ? "ok" : "none");
    const o = await fetchOrders();
    setFree(o.source === "server" ? o.orders.filter((x) => x.customerId === null) : []);
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const link = async (orderId: number | string, customerId: number | null) => {
    const r = await fetch("/api/admin/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: orderId, customerId }) });
    setMsg(r.ok ? "" : "更新できませんでした"); setPick(""); await load();
  };
  const save = async (v: CustomerInput): Promise<string | null> => {
    const r = await fetch("/api/admin/customers", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...v }) });
    if (!r.ok) return ((await r.json().catch(() => ({}))) as { error?: string }).error ?? "保存できませんでした";
    setEdit(false); await load(); return null;
  };
  const del = async () => {
    if (!c || !window.confirm(`顧客「${c.name}」を削除しますか？（紐づいた注文は残り、紐づけだけ外れます）`)) return;
    const r = await fetch(`/api/admin/customers?id=${id}`, { method: "DELETE" });
    if (r.ok) router.replace("/admin/customers"); else setMsg("削除できませんでした");
  };

  // 名前が近い未紐づけの注文を先頭に
  const key = (c?.name ?? "").replace(/\s/g, "").toLowerCase();
  const sortedFree = [...free].sort((a, b) => Number(b.customer.replace(/\s/g, "").toLowerCase().includes(key) && !!key) - Number(a.customer.replace(/\s/g, "").toLowerCase().includes(key) && !!key));
  const info: [string, string][] = c ? [["店名", c.storeName], ["TEL", c.tel], ["媒体", c.media], ["郵便番号", c.postalCode], ["住所", c.address], ["メモ", c.note]] : [];

  return (
    <AdminLayout
      title={c ? c.name : "顧客詳細"}
      crumb="顧客管理 / 詳細"
      actions={<><Link href="/admin/customers" className="adm-btn">一覧へ戻る</Link>{c && <><button className="adm-btn ico" aria-label="編集" title="編集" onClick={() => setEdit(true)}><IconSvg kind="edit" /></button><button className="adm-btn ico dng" aria-label="削除" title="削除" onClick={del}><IconSvg kind="del" /></button></>}</>}
    >
      {msg && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16, background: "#fdeceb", color: "#c62d33" }}>{msg}</div>}
      {state === "none" && <p>顧客が見つかりません（DBに接続できない、または削除済みです）。</p>}
      {c && (
        <>
          <section className="adm-card" style={{ padding: 20 }}>
            <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(240px,100%),1fr))", gap: 14, margin: 0 }}>
              {info.map(([k, v]) => <div key={k} style={k === "住所" || k === "メモ" ? { gridColumn: "1 / -1" } : undefined}><dt style={{ fontSize: 12, color: "#77878f" }}>{k}</dt><dd style={{ margin: "2px 0 0", whiteSpace: "pre-wrap" }}>{v || "-"}</dd></div>)}
            </dl>
          </section>
          <section className="adm-card" style={{ marginTop: 24 }}>
            <div style={{ padding: 20 }}><h2 className="adm-h2">注文履歴（{c.orderCount}件）</h2></div>
            <div style={{ overflowX: "auto" }}>
              <table className="adm-table" style={{ minWidth: 640 }}>
                <thead><tr>{["注文番号", "注文日", "注文者", "ボトル", "本数", "金額", "ステータス", ""].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                <tbody>
                  {c.orders.map((o) => {
                    const st = statusOf(o.status);
                    return (
                      <tr key={o.id}>
                        <td style={{ fontWeight: 700 }}><Link href={`/admin/orders/${o.id}`} style={{ color: "#3385f0" }}>{o.designNumber || o.no}</Link></td>
                        <td>{o.date.replace(/-/g, "/")}</td>
                        <td>{o.orderer || "-"}</td>
                        <td>{o.bottleType || "-"}</td>
                        <td>{o.qty}</td>
                        <td>{o.amount === null ? "-" : `¥${o.amount.toLocaleString("ja-JP")}`}</td>
                        <td><span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span></td>
                        <td><button className="adm-btn sm" onClick={() => link(o.id, null)}>紐づけ解除</button></td>
                      </tr>
                    );
                  })}
                  {c.orders.length === 0 && <tr><td colSpan={8} style={{ padding: 28, textAlign: "center", color: "#77878f" }}>まだ注文が紐づいていません</td></tr>}
                </tbody>
              </table>
            </div>
            <div style={{ padding: 16, display: "flex", gap: 8, flexWrap: "wrap", background: "#f7fafc", borderRadius: "0 0 12px 12px" }}>
              <select className="adm-in" style={{ flex: 1, minWidth: 200 }} aria-label="紐づける注文" value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">未紐づけの注文から選ぶ（{free.length}件）</option>
                {sortedFree.map((o) => <option key={o.id} value={String(o.id)}>{o.no} / {o.customer || "注文者なし"} / {(o.orderDate || o.createdAt).slice(0, 10)} / {o.qty}本</option>)}
              </select>
              <button className="adm-btn pri" disabled={!pick} onClick={() => link(pick, id)}>この顧客に紐づける</button>
            </div>
          </section>
        </>
      )}
      {edit && c && <CustomerDialog title="顧客を編集" initial={{ name: c.name, storeName: c.storeName, tel: c.tel, postalCode: c.postalCode, address: c.address, media: c.media, note: c.note }} onSave={save} onClose={() => setEdit(false)} />}
    </AdminLayout>
  );
}
