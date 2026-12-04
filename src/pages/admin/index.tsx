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
    ["未対応（注文）", `${orders.filter((o) => o.status === "NEW").length}件`],
    ["今月の注文", `${orders.filter((o) => o.createdAt.startsWith(ym)).length}件`],
    ["本数の合計（キャンセル除く）", `${active.reduce((s, o) => s + o.qty, 0)}本`],
  ];

  // 直近14日と、その前の14日（点線）
  type Tab = { key: string; label: string; pick: (o: AdminOrder) => number; match: (o: AdminOrder) => boolean; unit: string };
  const tabs: Tab[] = [
    { key: "orders", label: "注文数推移", pick: () => 1, match: () => true, unit: "件" },
    { key: "qty", label: "本数推移", pick: (o) => o.qty, match: (o) => o.status !== "CANCELED", unit: "本" },
    { key: "new", label: "未対応推移", pick: () => 1, match: (o) => o.status === "NEW", unit: "件" },
    { key: "cancel", label: "キャンセル推移", pick: () => 1, match: (o) => o.status === "CANCELED", unit: "件" },
  ];
  const [tabKey, setTabKey] = useState("orders");
  const tab = tabs.find((t) => t.key === tabKey) ?? tabs[0];
  const series = useMemo(() => {
    const sumDay = (offset: number) => {
      const key = new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
      return orders.filter((o) => tab.match(o) && o.createdAt.startsWith(key)).reduce((s, o) => s + tab.pick(o), 0);
    };
    const cur: { label: string; n: number }[] = [];
    const prev: number[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      cur.push({ label: `${d.getMonth() + 1}/${d.getDate()}`, n: sumDay(i) });
      prev.push(sumDay(i + 14));
    }
    return { cur, prev };
  }, [orders, tab]);
  const total = series.cur.reduce((s, d) => s + d.n, 0);
  const max = Math.max(4, ...series.cur.map((d) => d.n), ...series.prev);
  const W = 640, H = 260, padL = 44, padR = 12, padT = 12, padB = 30;
  const X = (i: number) => padL + (i * (W - padL - padR)) / 13;
  const Y = (n: number) => H - padB - (n / max) * (H - padT - padB);
  const line = series.cur.map((d, i) => `${i ? "L" : "M"}${X(i)},${Y(d.n)}`).join(" ");
  const area = `${line} L${X(13)},${H - padB} L${X(0)},${H - padB} Z`;
  const dashed = series.prev.map((n, i) => `${i ? "L" : "M"}${X(i)},${Y(n)}`).join(" ");
  const byStatus = STATUS_LIST.map((s) => ({ ...s, n: orders.filter((o) => o.status === s.key).length }));
  const maxS = Math.max(4, ...byStatus.map((s) => s.n));
  const BW = 420, BH = 260, bpL = 36, bpB = 62;
  const bw = (BW - bpL - 8) / Math.max(1, byStatus.length);

  const icons = [
    { bg: "#e8f1ff", fg: "#3385f0", d: "M6 4h12v16H6zM9 9h6M9 13h6" },
    { bg: "#fff1e3", fg: "#f7931e", d: "M5 17l5-5 3 3 6-7M15 8h4v4" },
    { bg: "#e6f6ee", fg: "#12a05c", d: "M4 7h16v10H4zM4 11h16M8 15h3" },
    { bg: "#e3f4f8", fg: "#169bbd", d: "M5 6a2 2 0 104 0 2 2 0 00-4 0zM15 18a2 2 0 104 0 2 2 0 00-4 0zM9 6h5a3 3 0 010 6h-4a3 3 0 000 6h5" },
  ];
  const links = ["注文管理表で", "未対応の", "今月分の", "キャンセルを除く"];
  const linkTexts = ["すべての注文を見る", "未対応を確認する", "今月の注文を見る", "注文管理表を開く"];

  return (
    <AdminLayout title="ダッシュボード" actions={<span className="adm-chip" style={{ background: "#eaf0f3", color: "#4d595e" }}>{source === "server" ? "DB" : "仮保存（DB未接続）"}</span>}>
      <div className="adm-stats adm-bleed" style={{ borderRadius: 0, border: 0, borderBottom: "1px solid #d8e2e8" }}>
        {stats.map(([label, val], i) => (
          <div key={label} className="adm-stat" style={{ padding: "32px 28px" }}>
            <div style={{ fontSize: 16, fontWeight: 600, color: "#2b3a42" }}>{label}</div>
            <div style={{ width: 48, height: 48, borderRadius: 10, background: icons[i].bg, display: "grid", placeItems: "center", marginTop: 20 }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={icons[i].fg} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[i].d} /></svg>
            </div>
            <div style={{ fontSize: 32, fontWeight: 700, marginTop: 16 }}>{val}</div>
            <div style={{ fontSize: 12, color: "#4d595e", marginTop: 22 }}>{links[i]} <Link href="/admin/orders" style={{ color: "#3385f0", fontWeight: 600 }}>{linkTexts[i]}</Link></div>
          </div>
        ))}
      </div>

      <div className="adm-bleed" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(340px,1fr))" }}>
        <section className="adm-pad" style={{ minWidth: 0 }} aria-labelledby="trend">
          <h2 id="trend" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>推移</h2>
          <div style={{ display: "flex", gap: 24, borderBottom: "1px solid #d8e2e8", overflowX: "auto" }} role="tablist">
            {tabs.map((t) => {
              const on = t.key === tabKey;
              return (
                <button key={t.key} role="tab" aria-selected={on} onClick={() => setTabKey(t.key)} style={{ background: "none", border: 0, borderBottom: `2px solid ${on ? "#3385f0" : "transparent"}`, padding: "0 0 10px", cursor: "pointer", textAlign: "left", whiteSpace: "nowrap", font: "inherit" }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: on ? "#3385f0" : "#2b3a42" }}>{t.label}</div>
                  <div style={{ fontSize: 24, marginTop: 6, color: "#1c2a31" }}>{on ? `${total}${t.unit}` : "　"}</div>
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 24, fontSize: 13, fontWeight: 600, margin: "22px 0 4px" }}>
            <span><i style={{ display: "inline-block", width: 18, height: 3, background: "#6ea8f5", borderRadius: 2, marginRight: 8, verticalAlign: "middle" }} />直近14日</span>
            <span><i style={{ display: "inline-block", width: 18, height: 0, borderTop: "3px dashed #8fd9c0", marginRight: 8, verticalAlign: "middle" }} />その前の14日</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%" }} role="img" aria-label={tab.label}>
            {[0, 1, 2, 3, 4].map((i) => {
              const y = padT + (i * (H - padT - padB)) / 4;
              return <g key={i}><line x1={padL} x2={W - padR} y1={y} y2={y} stroke="#e5edf1" /><text x={padL - 8} y={y + 4} fontSize="11" textAnchor="end" fill="#77878f">{Math.round(max - (i * max) / 4)}</text></g>;
            })}
            <path d={area} fill="#6ea8f51f" />
            <path d={dashed} fill="none" stroke="#8fd9c0" strokeWidth="1.5" strokeDasharray="5 4" />
            <path d={line} fill="none" stroke="#6ea8f5" strokeWidth="2" strokeLinejoin="round" />
            {series.cur.map((d, i) => (i % 2 === 0 ? <text key={i} x={X(i)} y={H - 8} fontSize="11" textAnchor="middle" fill="#77878f">{d.label}</text> : null))}
          </svg>
        </section>

        <section className="adm-pad" style={{ borderLeft: "1px solid #d8e2e8", minWidth: 0 }} aria-labelledby="bystatus">
          <h2 id="bystatus" style={{ fontSize: 24, fontWeight: 600, margin: 0 }}>ステータス別の注文</h2>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: "#4d595e" }}>全期間の注文をステータスごとに集計</p>
          <svg viewBox={`0 0 ${BW} ${BH}`} style={{ width: "100%", marginTop: 20 }} role="img" aria-label="ステータス別">
            {[0, 1, 2, 3, 4].map((i) => {
              const y = 8 + (i * (BH - bpB - 8)) / 4;
              return <g key={i}><line x1={bpL} x2={BW - 4} y1={y} y2={y} stroke="#e5edf1" /><text x={bpL - 6} y={y + 4} fontSize="11" textAnchor="end" fill="#77878f">{Math.round(maxS - (i * maxS) / 4)}</text></g>;
            })}
            {byStatus.map((s, i) => {
              const h = (s.n / maxS) * (BH - bpB - 8);
              const x = bpL + 6 + i * bw;
              return (
                <g key={s.key}>
                  <rect x={x} y={BH - bpB - h} width={bw - 12} height={h} fill="#a3c7fa" rx="2" />
                  <text transform={`translate(${x + (bw - 12) / 2},${BH - bpB + 12}) rotate(-40)`} fontSize="11" textAnchor="end" fill="#4d595e">{s.label}</text>
                </g>
              );
            })}
          </svg>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 12, fontSize: 14, fontWeight: 600 }}>
            <Link href="/admin/orders" style={{ color: "#3385f0" }}>すべての注文 ›</Link>
            <Link href="/admin/orders" style={{ color: "#3385f0" }}>注文管理表へ ↗</Link>
          </div>
        </section>
      </div>

      <section className="adm-card" style={{ marginTop: 32 }} aria-labelledby="recent">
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
