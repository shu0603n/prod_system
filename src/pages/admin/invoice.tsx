import { useEffect, useMemo, useState } from "react";
import AdminLayout, { DemoBanner } from "../../components/admin/AdminLayout";
import { useFeatures } from "../../lib/useFeatures";
import { ORDER_OPTIONS, fetchOrders, type AdminOrder } from "../../lib/adminOrders";

const OPTIONS = [["led", "LED", 1500], ["swarovski", "スワロフスキー", 3000], ["neck", "ネックシール", 300], ["cap", "キャップシール", 200], ["keychain", "アクリルキーチェーン", 500], ["pop", "卓上ポップ", 400]] as const;
const yen = (n: number) => `¥${Math.round(n).toLocaleString("ja-JP")}`;
const today = () => new Date().toISOString().slice(0, 10);
const plus = (d: number) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

/** 請求書発行（デモ）: 注文から請求書を自動作成・送信できる未実装機能のイメージ */
export default function Invoice() {
  const { features, loaded } = useFeatures();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [f, setF] = useState({ company: "", person: "", email: "", tel: "", address: "", date: today(), due: plus(30), bottle: "", qty: 1, price: 4800 });
  const [opts, setOpts] = useState<Record<string, boolean>>({});
  const [auto, setAuto] = useState({ create: true, mail: true, remind: false });
  const [msg, setMsg] = useState("");
  useEffect(() => { void fetchOrders().then((r) => setOrders(r.orders)); }, []);

  const fill = (id: string) => {
    const o = orders.find((x) => String(x.id) === id);
    if (!o) return;
    setF((p) => ({ ...p, company: o.storeName || o.customer, person: o.personalName || o.customer, tel: o.tel, address: o.address, bottle: o.bottleType, qty: o.qty || 1 }));
    setOpts({ led: o.led, swarovski: o.swarovski, neck: !!o.neckLabel && o.neckLabel !== "デフォ", cap: !!o.capLabel && o.capLabel !== "なし", keychain: o.acrylicKeychain, pop: o.tablePop });
    setMsg(`注文 ${o.no} の内容を自動で入力しました（デモ）`);
  };

  const lines = useMemo(() => {
    const out: { name: string; qty: number; price: number }[] = [];
    if (f.qty > 0) out.push({ name: f.bottle || "ボトル（種類未選択）", qty: f.qty, price: f.price });
    for (const [k, label, price] of OPTIONS) if (opts[k]) out.push({ name: label, qty: f.qty, price });
    return out;
  }, [f, opts]);
  const sub = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const tax = Math.floor(sub * 0.1);

  const inp: React.CSSProperties = { height: 42, padding: "0 12px", border: 0, borderRadius: 6, background: "#eaf0f3", fontSize: 14, width: "100%", fontFamily: "inherit" };
  const t = (k: "company" | "person" | "email" | "tel" | "address", label: string, wide = false) => (
    <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f", gridColumn: wide ? "1 / -1" : undefined }}>{label}<input style={inp} value={f[k]} onChange={(e) => setF((p) => ({ ...p, [k]: e.target.value }))} /></label>
  );
  const h = (x: string) => <h3 style={{ margin: "24px 0 12px", fontSize: 14, color: "#4d595e", borderTop: "1px solid #dbe6eb", paddingTop: 20 }}>{x}</h3>;

  if (loaded && features.invoice === "off") return <AdminLayout title="請求書発行" crumb="請求書発行"><p>この機能は、現在表示しない設定になっています（パラメータ管理 → 機能の表示設定）。</p></AdminLayout>;
  return (
    <AdminLayout title="請求書発行" crumb="請求書発行" actions={<span className="adm-chip" style={{ background: "#fff1e3", color: "#c76a00" }}>デモ</span>}>
      <DemoBanner feature="請求書の自動発行" points={["注文が入った時点で、請求書を自動で作成（PDF）", "お客様のメールへ自動で送信し、入金期限の前に自動でリマインド", "入金を確認すると、ステータスが自動で「入金確認済」に変わります"]} />
      {msg && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16, background: "#eaf3fd", color: "#1c4984" }}>{msg}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(420px,100%),1fr))", gap: 24, alignItems: "start" }}>
        <section className="adm-card" style={{ padding: 24 }}>
          <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>注文から自動入力
            <select style={inp} defaultValue="" onChange={(e) => fill(e.target.value)}>
              <option value="">注文を選ぶ（{orders.length}件）</option>
              {orders.map((o) => <option key={o.id} value={String(o.id)}>{o.no} / {o.customer || "注文者なし"} / {o.qty}本</option>)}
            </select>
          </label>
          {h("請求先情報")}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(200px,100%),1fr))", gap: 12 }}>{t("company", "会社名 / 店名")}{t("person", "担当者名")}{t("email", "メールアドレス")}{t("tel", "電話番号")}{t("address", "住所", true)}</div>
          {h("請求日・支払期限")}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>請求日<input type="date" style={inp} value={f.date} onChange={(e) => setF((p) => ({ ...p, date: e.target.value }))} /></label>
            <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>支払期限<input type="date" style={inp} value={f.due} onChange={(e) => setF((p) => ({ ...p, due: e.target.value }))} /></label>
          </div>
          {h("ボトル情報")}
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 12 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>ボトル種類<select style={inp} value={f.bottle} onChange={(e) => setF((p) => ({ ...p, bottle: e.target.value }))}><option value="">選択</option>{ORDER_OPTIONS.bottleType.map((b) => <option key={b} value={b}>{b}</option>)}</select></label>
            <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>本数<input type="number" min={1} style={inp} value={f.qty} onChange={(e) => setF((p) => ({ ...p, qty: Math.max(0, Number(e.target.value) || 0) }))} /></label>
            <label style={{ display: "grid", gap: 4, fontSize: 12, color: "#77878f" }}>単価（円）<input type="number" min={0} style={inp} value={f.price} onChange={(e) => setF((p) => ({ ...p, price: Math.max(0, Number(e.target.value) || 0) }))} /></label>
          </div>
          {h("オプション")}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
            {OPTIONS.map(([k, label]) => <label key={k} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}><input type="checkbox" checked={!!opts[k]} onChange={(e) => setOpts((p) => ({ ...p, [k]: e.target.checked }))} />{label}</label>)}
          </div>
          {h("自動発行のルール")}
          <div style={{ display: "grid", gap: 10 }}>
            {([["create", "注文が入ったら請求書を自動で作成"], ["mail", "作成した請求書をメールで自動送信"], ["remind", "支払期限の3日前に自動でリマインド"]] as const).map(([k, label]) => (
              <label key={k} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14 }}><input type="checkbox" checked={auto[k]} onChange={(e) => setAuto((p) => ({ ...p, [k]: e.target.checked }))} />{label}<span className="adm-demo-tag" style={{ marginLeft: 0 }}>デモ</span></label>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 24, flexWrap: "wrap" }}>
            <button className="adm-btn pri" onClick={() => setMsg("デモのため、請求書のPDFは作成されません。導入すると、ここから自動で作成・送信されます")}>請求書を作成して送信</button>
            <button className="adm-btn" onClick={() => setMsg("デモのため、PDFはダウンロードされません")}>PDFをダウンロード</button>
          </div>
        </section>

        <section className="adm-card" style={{ padding: 28, background: "#fff" }} aria-label="請求書プレビュー">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <h2 style={{ margin: 0, fontSize: 26, letterSpacing: 6 }}>請 求 書</h2>
            <div style={{ fontSize: 12, textAlign: "right", color: "#4d595e" }}>請求日 {f.date.replace(/-/g, "/")}<br />支払期限 {f.due.replace(/-/g, "/")}</div>
          </div>
          <div style={{ marginTop: 22, borderBottom: "2px solid #1b2124", paddingBottom: 6, fontSize: 18, fontWeight: 700 }}>{f.company || "（請求先）"} 御中</div>
          {f.person && <div style={{ fontSize: 13, marginTop: 4 }}>{f.person} 様</div>}
          <div style={{ fontSize: 12, color: "#77878f", marginTop: 2 }}>{f.address}</div>
          <div style={{ marginTop: 22, background: "#f7fafc", borderRadius: 8, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontWeight: 700 }}>ご請求金額（税込）</span><span style={{ fontSize: 26, fontWeight: 800 }}>{yen(sub + tax)}</span>
          </div>
          <table className="adm-table" style={{ marginTop: 18 }}>
            <thead><tr><th>品目</th><th style={{ textAlign: "right" }}>数量</th><th style={{ textAlign: "right" }}>単価</th><th style={{ textAlign: "right" }}>金額</th></tr></thead>
            <tbody>{lines.map((l) => <tr key={l.name}><td>{l.name}</td><td style={{ textAlign: "right" }}>{l.qty}</td><td style={{ textAlign: "right" }}>{yen(l.price)}</td><td style={{ textAlign: "right" }}>{yen(l.qty * l.price)}</td></tr>)}</tbody>
          </table>
          <div style={{ marginTop: 14, marginLeft: "auto", width: 240, fontSize: 13, display: "grid", gap: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span>小計</span><span>{yen(sub)}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span>消費税（10%）</span><span>{yen(tax)}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: 15, borderTop: "1px solid #dbe6eb", paddingTop: 6 }}><span>合計</span><span>{yen(sub + tax)}</span></div>
          </div>
          <p style={{ marginTop: 22, fontSize: 11, color: "#9caeb8" }}>※ デモ表示です。金額・単価は例であり、実際の価格とは異なります。</p>
        </section>
      </div>
    </AdminLayout>
  );
}
