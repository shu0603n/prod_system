import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AdminLayout from "../../components/admin/AdminLayout";
import { STATUS_LIST, fetchOrders, statusOf, type AdminOrder } from "../../lib/adminOrders";
import { useFeatures } from "../../lib/useFeatures";

const yen = (n: number) => `¥${Math.round(n).toLocaleString("ja-JP")}`;
const dayKey = (o: AdminOrder) => (o.orderDate || o.createdAt).slice(0, 10);
const money = (o: AdminOrder) => o.invoiceTotal ?? o.amount ?? 0;
const ymOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** ダッシュボード: 今日やること（要対応）→ 今月の数字 → 推移 → 注意が必要なもの → 最近の注文 */
export default function Dashboard() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [source, setSource] = useState<"server" | "local">("server");
  const [loaded, setLoaded] = useState(false);
  const [lowStock, setLowStock] = useState<{ name: string; stock: number; point: number }[] | null>(null);
  const [customers, setCustomers] = useState<number | null>(null);
  const { features } = useFeatures();
  type Agg = { calls: number; fails: number; tokens: number; input: number; output: number; images: number };
  const [ai, setAi] = useState<{ price: { inputPerM: number; outputPerM: number; usdJpy: number }; estimate: { todayUsd: number; monthUsd: number; totalUsd: number }; actual: { usd: number; days: { day: string; usd: number }[] } | null; actualError: string; actualConfigured: boolean; today: Agg; month: Agg; total: { calls: number; tokens: number; input: number; output: number }; byKind: (Agg & { kind: string; label: string })[]; days: { day: string; calls: number; tokens: number }[] } | null | "error">(null);
  useEffect(() => {
    void fetchOrders().then((r) => { setOrders(r.orders); setSource(r.source); setLoaded(true); });
    void fetch("/api/admin/customers").then((r) => (r.ok ? r.json() : null)).then((j: { customers: unknown[] } | null) => j && setCustomers(j.customers.length)).catch(() => undefined);
  }, []);
  useEffect(() => {
    void fetch("/api/admin/ai-usage").then((r) => (r.ok ? r.json() : Promise.reject())).then(setAi).catch(() => setAi("error"));
  }, []);
  useEffect(() => {
    if (features.inventory !== "on") return;
    void fetch("/api/admin/inventory").then((r) => (r.ok ? r.json() : null)).then((j: { items: { name: string; stock: number; reorderPoint: number }[] } | null) => j && setLowStock(j.items.filter((i) => i.stock < i.reorderPoint).map((i) => ({ name: i.name, stock: i.stock, point: i.reorderPoint }))));
  }, [features.inventory]);

  const now = new Date();
  const thisM = ymOf(now);
  const lastM = ymOf(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const alive = orders.filter((o) => o.status !== "CANCELED");
  const inM = (m: string) => alive.filter((o) => dayKey(o).startsWith(m));
  const sum = (xs: AdminOrder[], f: (o: AdminOrder) => number) => xs.reduce((s, o) => s + f(o), 0);
  const cur = inM(thisM), prev = inM(lastM);
  const delta = (a: number, b: number) => (b === 0 ? (a === 0 ? "" : "新規") : `${a >= b ? "+" : "−"}${Math.abs(Math.round(((a - b) / b) * 100))}%`);
  const kpis: { label: string; value: string; sub: string; up?: boolean }[] = [
    { label: "今月の売上（税込）", value: yen(sum(cur, money)), sub: `先月 ${yen(sum(prev, money))} ${delta(sum(cur, money), sum(prev, money))}`, up: sum(cur, money) >= sum(prev, money) },
    { label: "今月の注文数", value: `${cur.length}件`, sub: `先月 ${prev.length}件 ${delta(cur.length, prev.length)}`, up: cur.length >= prev.length },
    { label: "今月の本数", value: `${sum(cur, (o) => o.qty)}本`, sub: `先月 ${sum(prev, (o) => o.qty)}本` },
    { label: "入金待ちの金額", value: yen(sum(orders.filter((o) => o.status === "INVOICE_SENT"), money)), sub: `${orders.filter((o) => o.status === "INVOICE_SENT").length}件` },
    { label: "顧客数", value: customers === null ? "-" : `${customers}件`, sub: "登録済みの顧客" },
  ];

  // 要対応: ステータスごとの「次にやること」
  const count = (k: string) => orders.filter((o) => o.status === k).length;
  const todo = [
    { key: "NEW", title: "請求書の発行", n: count("NEW"), hint: "新しい注文", color: "#3385f0" },
    { key: "INVOICE_SENT", title: "入金の確認", n: count("INVOICE_SENT"), hint: "入金待ち", color: "#d98a00" },
    { key: "PAID", title: "制作の開始", n: count("PAID"), hint: "入金確認済", color: "#12a05c" },
    { key: "IN_PRODUCTION", title: "制作の完了", n: count("IN_PRODUCTION"), hint: "制作中", color: "#0f8a82" },
    { key: "PRODUCED", title: "発送", n: count("PRODUCED"), hint: "制作完了", color: "#245da8" },
    { key: "SHIPPED", title: "納品の確認", n: count("SHIPPED"), hint: "発送済", color: "#6b4fc4" },
  ];

  // 注意: 支払期限を過ぎた入金待ち
  const today = now.toISOString().slice(0, 10);
  const overdue = orders.filter((o) => o.status === "INVOICE_SENT" && o.invoiceDueAt && o.invoiceDueAt < today).sort((a, b) => a.invoiceDueAt.localeCompare(b.invoiceDueAt));
  const noInvoiceOld = orders.filter((o) => o.status === "NEW" && Date.now() - new Date(o.createdAt).getTime() > 3 * 86400000);

  // 推移（直近30日）
  type Tab = { key: string; label: string; val: (o: AdminOrder) => number; fmt: (n: number) => string };
  const tabs: Tab[] = [
    { key: "orders", label: "注文数", val: () => 1, fmt: (n) => `${n}件` },
    { key: "qty", label: "本数", val: (o) => o.qty, fmt: (n) => `${n}本` },
    { key: "sales", label: "売上", val: money, fmt: yen },
  ];
  const [tabKey, setTabKey] = useState("orders");
  const tab = tabs.find((t) => t.key === tabKey) ?? tabs[0];
  const series = useMemo(() => {
    const out: { label: string; n: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      out.push({ label: `${d.getMonth() + 1}/${d.getDate()}`, n: alive.filter((o) => dayKey(o) === key).reduce((s, o) => s + tab.val(o), 0) });
    }
    return out;
  }, [orders, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = series.reduce((s, d) => s + d.n, 0);
  const max = Math.max(1, ...series.map((d) => d.n));
  const W = 1100, H = 260, pL = 8, pR = 8, pT = 12, pB = 26;
  const bw = (W - pL - pR) / series.length;

  const byStatus = STATUS_LIST.map((s) => ({ ...s, n: count(s.key) }));
  const maxS = Math.max(1, ...byStatus.map((s) => s.n));
  const card: React.CSSProperties = { background: "#fff", border: "1px solid #dbe6eb", borderRadius: 12 };

  return (
    <AdminLayout title="ダッシュボード" actions={<span className="adm-chip" style={{ background: "#eaf0f3", color: "#4d595e" }}>{source === "server" ? "DB" : "仮保存（DB未接続）"}</span>}>
      {/* 要対応 */}
      <section aria-labelledby="todo">
        <h2 id="todo" className="adm-h2" style={{ marginBottom: 12 }}>今日やること</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
          {todo.map((t) => (
            <Link key={t.key} href={`/admin/orders?status=${t.key}`} style={{ ...card, padding: "14px 16px", textDecoration: "none", color: "inherit", borderLeft: `4px solid ${t.n ? t.color : "#dbe6eb"}`, opacity: t.n ? 1 : 0.65 }}>
              <div style={{ fontSize: 12, color: "#77878f" }}>{t.hint}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 4 }}><span style={{ fontSize: 30, fontWeight: 800, color: t.n ? t.color : "#9caeb8" }}>{t.n}</span><span style={{ fontSize: 12 }}>件</span></div>
              <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>{t.title} ›</div>
            </Link>
          ))}
          {features.inventory === "on" && (
            <Link href="/admin/inventory" style={{ ...card, padding: "14px 16px", textDecoration: "none", color: "inherit", borderLeft: `4px solid ${lowStock?.length ? "#c62d33" : "#dbe6eb"}` }}>
              <div style={{ fontSize: 12, color: "#77878f" }}>在庫が不足</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 4 }}><span style={{ fontSize: 30, fontWeight: 800, color: lowStock?.length ? "#c62d33" : "#9caeb8" }}>{lowStock?.length ?? "-"}</span><span style={{ fontSize: 12 }}>品目</span></div>
              <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>仕入れ・発注 ›</div>
            </Link>
          )}
        </div>
      </section>

      {/* 今月の数字 */}
      <section aria-labelledby="kpi" style={{ marginTop: 28 }}>
        <h2 id="kpi" className="adm-h2" style={{ marginBottom: 12 }}>今月の数字</h2>
        <div style={{ ...card, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", overflow: "hidden" }}>
          {kpis.map((k, i) => (
            <div key={k.label} style={{ padding: "18px 20px", borderLeft: i ? "1px solid #edf2f5" : 0, borderTop: "0" }}>
              <div style={{ fontSize: 12, color: "#77878f", fontWeight: 600 }}>{k.label}</div>
              <div style={{ fontSize: 26, fontWeight: 800, marginTop: 6 }}>{loaded ? k.value : "-"}</div>
              <div style={{ fontSize: 12, marginTop: 4, color: k.up === undefined ? "#77878f" : k.up ? "#12a05c" : "#c62d33" }}>{k.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 注意 + ステータス別 */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(360px,100%),1fr))", gap: 20, marginTop: 28 }}>
        <section style={{ ...card, padding: 20 }} aria-labelledby="warn">
          <h2 id="warn" className="adm-h2">確認が必要なもの</h2>
          <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0, display: "grid", gap: 8, fontSize: 13 }}>
            {overdue.map((o) => (
              <li key={o.id}><Link href={`/admin/orders/${o.id}`} style={{ display: "flex", gap: 8, alignItems: "center", textDecoration: "none", color: "inherit", padding: "8px 10px", background: "#fdeceb", borderRadius: 8 }}>
                <span className="adm-chip" style={{ background: "#c62d33", color: "#fff" }}>支払期限超過</span><b>{o.no}</b><span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.customerAccount || o.customer}</span><span>{o.invoiceDueAt.replace(/-/g, "/")}</span>
              </Link></li>
            ))}
            {noInvoiceOld.map((o) => (
              <li key={o.id}><Link href={`/admin/orders?status=NEW`} style={{ display: "flex", gap: 8, alignItems: "center", textDecoration: "none", color: "inherit", padding: "8px 10px", background: "#fff4d6", borderRadius: 8 }}>
                <span className="adm-chip" style={{ background: "#d98a00", color: "#fff" }}>請求書が未発行</span><b>{o.no}</b><span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.customerAccount || o.customer}</span><span>{o.createdAt.slice(0, 10).replace(/-/g, "/")}</span>
              </Link></li>
            ))}
            {(lowStock ?? []).slice(0, 5).map((i) => (
              <li key={i.name}><Link href="/admin/inventory" style={{ display: "flex", gap: 8, alignItems: "center", textDecoration: "none", color: "inherit", padding: "8px 10px", background: "#fff4d6", borderRadius: 8 }}>
                <span className="adm-chip" style={{ background: "#d98a00", color: "#fff" }}>在庫不足</span><b style={{ flex: 1 }}>{i.name}</b><span>{i.stock}本 / 発注点{i.point}本</span>
              </Link></li>
            ))}
            {loaded && !overdue.length && !noInvoiceOld.length && !(lowStock ?? []).length && <li style={{ color: "#12a05c", padding: "8px 0" }}>✓ 今、確認が必要なものはありません</li>}
          </ul>
        </section>

        <section style={{ ...card, padding: 20 }} aria-labelledby="bystatus">
          <h2 id="bystatus" className="adm-h2">ステータス別の注文</h2>
          <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
            {byStatus.map((s) => (
              <Link key={s.key} href={`/admin/orders?status=${s.key}`} style={{ textDecoration: "none", color: "inherit" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 3 }}><span>{s.label}</span><b>{s.n}</b></div>
                <div style={{ height: 8, borderRadius: 6, background: "#eef3f6" }}><div style={{ width: `${(s.n / maxS) * 100}%`, height: "100%", borderRadius: 6, background: s.fg, opacity: 0.75 }} /></div>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* 推移 */}
      <section style={{ ...card, padding: 20, marginTop: 20 }} aria-labelledby="trend">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h2 id="trend" className="adm-h2">直近30日の推移　<span style={{ fontSize: 14, fontWeight: 600, color: "#4d595e" }}>合計 {tab.fmt(total)}</span></h2>
          <div role="tablist" className="adm-seg">{tabs.map((t) => <button key={t.key} role="tab" aria-selected={t.key === tabKey} className={t.key === tabKey ? "on" : ""} onClick={() => setTabKey(t.key)}>{t.label}</button>)}</div>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", marginTop: 12 }} role="img" aria-label={`直近30日の${tab.label}`}>
          {[0, 1, 2, 3].map((i) => { const y = pT + (i * (H - pT - pB)) / 3; return <line key={i} x1={pL} x2={W - pR} y1={y} y2={y} stroke="#e5edf1" />; })}
          {series.map((d, i) => {
            const h = (d.n / max) * (H - pT - pB);
            return (
              <g key={i}>
                <rect x={pL + i * bw + 2} y={H - pB - h} width={bw - 4} height={Math.max(h, d.n ? 2 : 0)} rx="2" fill="#6ea8f5"><title>{d.label}: {tab.fmt(d.n)}</title></rect>
                {i % 3 === 0 && <text x={pL + i * bw + bw / 2} y={H - 8} fontSize="10" textAnchor="middle" fill="#77878f">{d.label}</text>}
              </g>
            );
          })}
        </svg>
      </section>

      {/* AI利用状況 */}
      <section style={{ ...card, padding: 20, marginTop: 20 }} aria-labelledby="aiuse">
        <h2 id="aiuse" className="adm-h2">AIの利用状況</h2>
        {ai === null ? <p style={{ color: "#77878f", fontSize: 13 }}>読み込み中…</p> : ai === "error" ? <p style={{ color: "#77878f", fontSize: 13 }}>AIの利用記録を読み込めません（データベース未接続、またはマイグレーション前）。</p> : (() => {
          const n = (v: number) => v.toLocaleString("ja-JP");
          const max = Math.max(1, ...ai.days.map((d) => d.calls));
          const tiles = [
            { l: "今日のAI利用", v: `${n(ai.today.calls)}回`, s: `トークン ${n(ai.today.tokens)}` },
            { l: "今月のAI利用", v: `${n(ai.month.calls)}回`, s: `失敗 ${n(ai.month.fails)}回 ／ 画像 ${n(ai.month.images)}枚` },
            { l: "今月の使用トークン", v: n(ai.month.tokens), s: `入力 ${n(ai.month.input)} ／ 出力 ${n(ai.month.output)}` },
            { l: "累計", v: `${n(ai.total.calls)}回`, s: `トークン ${n(ai.total.tokens)}` },
          ];
          const jpy = (u: number) => "約¥" + Math.round(u * ai.price.usdJpy).toLocaleString("ja-JP");
          const usd = (u: number) => "$" + u.toFixed(2);
          const costs = [
            { l: "今日の概算", v: jpy(ai.estimate.todayUsd), s: usd(ai.estimate.todayUsd) },
            { l: "今月の概算", v: jpy(ai.estimate.monthUsd), s: usd(ai.estimate.monthUsd) },
            { l: "累計の概算", v: jpy(ai.estimate.totalUsd), s: usd(ai.estimate.totalUsd) },
            { l: "今月の実際の利用額（OpenAI）", v: ai.actual ? jpy(ai.actual.usd) : "-", s: ai.actual ? usd(ai.actual.usd) + "（請求ベース）" : ai.actualConfigured ? (ai.actualError || "取得できません") : "管理用キー未設定" },
          ];
          return (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginTop: 12 }}>
                {tiles.map((t) => (
                  <div key={t.l} style={{ border: "1px solid #e6edf1", borderRadius: 12, padding: "12px 14px" }}>
                    <div style={{ fontSize: 12, color: "#77878f" }}>{t.l}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>{t.v}</div>
                    <div style={{ fontSize: 11, color: "#77878f", marginTop: 2 }}>{t.s}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginTop: 12 }}>
                {costs.map((t) => (
                  <div key={t.l} style={{ border: "1px solid #e6edf1", borderRadius: 12, padding: "12px 14px", background: "#f9fbfc" }}>
                    <div style={{ fontSize: 12, color: "#77878f" }}>{t.l}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>{t.v}</div>
                    <div style={{ fontSize: 11, color: t.s === "管理用キー未設定" ? "#d98a00" : "#77878f", marginTop: 2 }}>{t.s}</div>
                  </div>
                ))}
              </div>
              <p style={{ margin: "8px 0 0", fontSize: 11, color: "#77878f", lineHeight: 1.6 }}>概算は、記録したトークン数 × 単価（入力 ${ai.price.inputPerM}／出力 ${ai.price.outputPerM}／100万トークン、$1={ai.price.usdJpy}円）での目安で、実際の請求とは差が出ます。{!ai.actualConfigured && "実際の利用額を出すには、環境変数 OPENAI_ADMIN_KEY（OpenAIの管理用キー）を設定してください。"}</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(320px,100%),1fr))", gap: 20, marginTop: 16 }}>
                <div style={{ overflowX: "auto" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>今月の種類別</div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead><tr style={{ color: "#77878f", textAlign: "right" }}><th style={{ textAlign: "left", padding: "4px 6px" }}>種類</th><th style={{ padding: "4px 6px" }}>回数</th><th style={{ padding: "4px 6px" }}>失敗</th><th style={{ padding: "4px 6px" }}>トークン</th></tr></thead>
                    <tbody>
                      {ai.byKind.length === 0 && <tr><td colSpan={4} style={{ padding: 8, color: "#77878f" }}>今月の利用はまだありません</td></tr>}
                      {ai.byKind.map((k) => (
                        <tr key={k.kind} style={{ borderTop: "1px solid #eef2f5", textAlign: "right" }}><td style={{ textAlign: "left", padding: "6px" }}>{k.label}</td><td style={{ padding: "6px" }}>{n(k.calls)}</td><td style={{ padding: "6px", color: k.fails ? "#c62d33" : undefined }}>{n(k.fails)}</td><td style={{ padding: "6px" }}>{n(k.tokens)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>直近30日の利用回数</div>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 90 }} role="img" aria-label="直近30日のAI利用回数">
                    {ai.days.map((d) => <div key={d.day} title={`${d.day}: ${d.calls}回 / ${n(d.tokens)}トークン`} style={{ flex: 1, minHeight: 2, height: `${Math.max(2, (d.calls / max) * 100)}%`, background: d.calls ? "#3385f0" : "#e6edf1", borderRadius: 2 }} />)}
                  </div>
                </div>
              </div>
            </>
          );
        })()}
      </section>

      {/* 最近の注文 */}
      <section className="adm-card" style={{ marginTop: 20 }} aria-labelledby="recent">
        <div style={{ padding: 20, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 id="recent" className="adm-h2">最近の注文</h2>
          <Link href="/admin/orders" className="adm-btn sm">すべて見る</Link>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="adm-table" style={{ minWidth: 640 }}>
            <thead><tr>{["注文番号", "ステータス", "注文者", "内容", "金額", "注文日", ""].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
            <tbody>
              {orders.slice(0, 8).map((o) => {
                const st = statusOf(o.status);
                return (
                  <tr key={o.id}>
                    <td style={{ fontWeight: 700 }}>{source === "server" ? <Link href={`/admin/orders/${o.id}`} style={{ color: "inherit" }}>{o.no}</Link> : o.no}</td>
                    <td><span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span></td>
                    <td>{o.customerAccount || o.customer || "-"}</td>
                    <td style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.bottleType || `${o.qty}本`}</td>
                    <td>{money(o) ? yen(money(o)) : "-"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{new Date(o.createdAt).toLocaleDateString("ja-JP")}</td>
                    <td>{/* eslint-disable-next-line @next/next/no-img-element */}{o.design && <img className="adm-thumb" src={o.design.withText} alt={`${o.no} 文字あり`} />}</td>
                  </tr>
                );
              })}
              {orders.length === 0 && <tr><td colSpan={7} style={{ padding: 28, textAlign: "center", color: "#77878f" }}>まだ注文はありません</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </AdminLayout>
  );
}
