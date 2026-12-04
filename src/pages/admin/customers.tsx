import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AdminLayout, { IconSvg } from "../../components/admin/AdminLayout";
import { fetchOrders, type AdminOrder } from "../../lib/adminOrders";

type Customer = { name: string; store: string; tel: string; media: string; count: number; last: string; lastId: number | string };

/** 顧客管理: 注文のアカウント名ごとに集計（注文管理表が元データ） */
export default function Customers() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [source, setSource] = useState<"server" | "local">("server");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const load = () => void fetchOrders().then((r) => { setOrders(r.orders); setSource(r.source); });
  useEffect(load, []);

  const customers = useMemo(() => {
    const m = new Map<string, Customer & { t: number }>();
    for (const o of orders) {
      const name = o.customer.trim();
      if (!name) continue;
      const t = new Date(o.orderDate || o.createdAt).getTime();
      const c = m.get(name);
      if (!c) m.set(name, { name, store: o.storeName, tel: o.tel, media: o.media, count: 1, last: (o.orderDate || o.createdAt).slice(0, 10), lastId: o.id, t });
      else {
        c.count++;
        if (t >= c.t) Object.assign(c, { t, last: (o.orderDate || o.createdAt).slice(0, 10), lastId: o.id, store: o.storeName || c.store, tel: o.tel || c.tel, media: o.media || c.media });
      }
    }
    return [...m.values()].sort((a, b) => b.t - a.t);
  }, [orders]);

  const kw = q.trim().toLowerCase();
  const rows = customers.filter((c) => !kw || [c.name, c.store, c.tel].some((s) => s.toLowerCase().includes(kw)));
  const per = 20;
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const cur = Math.min(page, pages);
  const shown = rows.slice((cur - 1) * per, cur * per);

  return (
    <AdminLayout title="顧客管理" crumb="顧客管理" actions={<><span className="adm-chip" style={{ background: "#eaf0f3", color: "#4d595e" }}>{source === "server" ? "DB" : "仮保存（DB未接続）"}</span><button className="adm-btn" onClick={load}>再取得</button></>}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 16, flexWrap: "wrap" }}>
        <input className="adm-in" style={{ maxWidth: 280, background: "#eaf0f3", border: 0 }} aria-label="顧客を検索" placeholder="アカウント名・店名・TELで検索" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <span style={{ fontWeight: 700, color: "#4d595e" }}>{rows.length}件</span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="adm-table">
          <thead><tr>{["アカウント名", "店名", "TEL", "媒体", "注文回数", "最終注文日", ""].map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.name}>
                <td style={{ fontWeight: 700 }}>{c.name}</td>
                <td>{c.store || "-"}</td>
                <td style={{ whiteSpace: "nowrap" }}>{c.tel || "-"}</td>
                <td>{c.media ? <span className="adm-chip" style={{ background: "#eaf3fd", color: "#3385f0" }}>{c.media}</span> : "-"}</td>
                <td style={{ fontWeight: 700, color: "#3385f0" }}>{c.count}回</td>
                <td style={{ whiteSpace: "nowrap" }}>{c.last}</td>
                <td><div style={{ display: "flex", justifyContent: "flex-end" }}>{source === "server" && <Link href={`/admin/orders/${c.lastId}`} className="adm-btn ico" aria-label="最新の注文を編集" title="最新の注文を編集"><IconSvg kind="edit" /></Link>}</div></td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={7} style={{ padding: 32, textAlign: "center", color: "#77878f" }}>該当する顧客がいません（注文のアカウント名から自動で作成されます）</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16, padding: "12px 16px", background: "#f7fafc", borderRadius: 12, fontSize: 13 }}>
        <span>{rows.length === 0 ? "0件" : `${(cur - 1) * per + 1}–${Math.min(cur * per, rows.length)} / ${rows.length}件`}</span>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button className="adm-btn sm" disabled={cur <= 1} onClick={() => setPage(cur - 1)} aria-label="前のページ">＜</button>
          <span style={{ minWidth: 48, textAlign: "center", fontWeight: 700 }}>{cur} / {pages}</span>
          <button className="adm-btn sm" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="次のページ">＞</button>
        </div>
      </div>
    </AdminLayout>
  );
}
