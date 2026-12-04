import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AdminLayout from "../../components/admin/AdminLayout";
import { STATUS_LIST, fetchOrders, statusOf, type AdminOrder } from "../../lib/adminOrders";

/** ダッシュボード: 注文の件数・推移・最近の注文 */
export default function Dashboard() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [source, setSource] = useState<"server" | "local">("server");
  useEffect(() => {
    void fetchOrders().then((r) => {
      setOrders(r.orders);
      setSource(r.source);
    });
  }, []);

  const ym = new Date().toISOString().slice(0, 7);
  const active = orders.filter((o) => o.status !== "CANCELED");
  const stats: [string, string][] = [
    ["注文数", `${orders.length}件`],
    ["未対応（新規・確認中）", `${orders.filter((o) => o.status === "NEW" || o.status === "DESIGN_CHECK").length}件`],
    ["今月の注文", `${orders.filter((o) => o.createdAt.startsWith(ym)).length}件`],
    ["本数の合計（キャンセル除く）", `${active.reduce((s, o) => s + o.qty, 0)}本`],
  ];

  // 直近14日の注文数
  const days = useMemo(() => {
    const out: { label: string; n: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      out.push({ label: `${d.getMonth() + 1}/${d.getDate()}`, n: orders.filter((o) => o.createdAt.startsWith(key)).length });
    }
    return out;
  }, [orders]);
  const max = Math.max(3, ...days.map((d) => d.n));
  const W = 640, H = 220, pad = 28;
  const pts = days.map((d, i) => [pad + (i * (W - pad * 2)) / 13, H - pad - (d.n / max) * (H - pad * 2)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ");
  const area = `${line} L${pts[13][0]},${H - pad} L${pts[0][0]},${H - pad} Z`;
  const byStatus = STATUS_LIST.map((s) => ({ ...s, n: orders.filter((o) => o.status === s.key).length }));
  const maxS = Math.max(1, ...byStatus.map((s) => s.n));

  return (
    <AdminLayout title="ダッシュボード" actions={<span className="adm-chip" style={{ background: "#eaf0f3", color: "#4d595e" }}>{source === "server" ? "DB" : "仮保存（DB未接続）"}</span>}>
      <div className="adm-stats">
        {stats.map(([label, val]) => (
          <div key={label} className="adm-stat">
            <div style={{ fontSize: 15, fontWeight: 700 }}>{label}</div>
            <div style={{ fontSize: 34, fontWeight: 800, marginTop: 14 }}>{val}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", gap: 24, marginTop: 24 }}>
        <section className="adm-card" style={{ padding: 20 }} aria-labelledby="trend">
          <h2 id="trend" className="adm-h2">注文数の推移（直近14日）</h2>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", marginTop: 12 }} role="img" aria-label="注文数の推移">
            {[0, 1, 2, 3].map((i) => <line key={i} x1={pad} x2={W - pad} y1={pad + (i * (H - pad * 2)) / 3} y2={pad + (i * (H - pad * 2)) / 3} stroke="#e5edf1" />)}
            <path d={area} fill="#3385f01a" />
            <path d={line} fill="none" stroke="#3385f0" strokeWidth="2.5" strokeLinejoin="round" />
            {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.5" fill="#3385f0" />)}
            {days.map((d, i) => (i % 2 === 0 ? <text key={i} x={pts[i][0]} y={H - 6} fontSize="11" textAnchor="middle" fill="#77878f">{d.label}</text> : null))}
          </svg>
        </section>
        <section className="adm-card" style={{ padding: 20 }} aria-labelledby="bystatus">
          <h2 id="bystatus" className="adm-h2">ステータス別</h2>
          <div style={{ marginTop: 16, display: "grid", gap: 14 }}>
            {byStatus.map((s) => (
              <div key={s.key}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}><span>{s.label}</span><b>{s.n}</b></div>
                <div style={{ height: 10, borderRadius: 6, background: "#eef3f6" }}><div style={{ width: `${(s.n / maxS) * 100}%`, height: "100%", borderRadius: 6, background: s.fg, opacity: 0.75 }} /></div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="adm-card" style={{ marginTop: 24 }} aria-labelledby="recent">
        <div style={{ padding: 20, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 id="recent" className="adm-h2">最近の注文</h2>
          <Link href="/admin/orders" className="adm-btn sm">すべて見る</Link>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="adm-table" style={{ minWidth: 600 }}>
            <thead><tr>{["注文番号", "ステータス", "お名前・店名", "本数", "画像", "注文日"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {orders.slice(0, 5).map((o) => {
                const st = statusOf(o.status);
                return (
                  <tr key={o.id}>
                    <td style={{ fontWeight: 700 }}>{o.no}</td>
                    <td><span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span></td>
                    <td>{o.customer || "-"}</td>
                    <td>{o.qty}</td>
                    <td>{/* eslint-disable-next-line @next/next/no-img-element */}{o.design && <img className="adm-thumb" src={o.design.withText} alt={`${o.no} 文字あり`} />}</td>
                    <td>{new Date(o.createdAt).toLocaleDateString("ja-JP")}</td>
                  </tr>
                );
              })}
              {orders.length === 0 && <tr><td colSpan={6} style={{ padding: 28, textAlign: "center", color: "#77878f" }}>まだ注文はありません</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </AdminLayout>
  );
}
