import { useEffect, useMemo, useState } from "react";
import { loadDesigns, removeDesign, type SavedDesign } from "../../lib/savedDesigns";
import AdminLayout from "../../components/admin/AdminLayout";
import Link from "next/link";

/** 管理画面（仮）: 各ページへのリンクと注文一覧（サンプルデータ） */

type Param = { key: string; label: string; kind: "text" | "color"; hint: string };
type LinkItem = { href: string; title: string; desc: string; params?: Param[] };

const TITLE: Param = { key: "title", label: "title（プレビュー見出し）", kind: "text", hint: "初期値「完成イメージ」" };
const COLOR: Param = { key: "color", label: "color（アクセント色）", kind: "color", hint: "文字・ボタン・選択枠の色" };
const BGCOLOR: Param = { key: "bgcolor", label: "bgcolor（背景色）", kind: "color", hint: "ページ背景の色" };

const LINKS: LinkItem[] = [
  { href: "/", title: "見積・注文ページ", desc: "商品選択・オプション・数量から見積もりを作成" },
  { href: "/design", title: "AIオリシャンメーカー", desc: "2Dデザイン編集（A4ガイド・背景透過）と3Dボトルプレビュー" },
  { href: "/bottle-maker", title: "ボトルメーカー（標準）", desc: "ラベル画像をアップロードして3Dで確認", params: [TITLE, COLOR, BGCOLOR] },
  { href: "/bottle-maker?type=オリシャンメーカー", title: "ボトルメーカー（オリシャン）", desc: "オリシャン向けボトルメーカー", params: [TITLE] },
  { href: "/api/products", title: "商品API（JSON）", desc: "商品データの取得エンドポイント" },
];

type Status = "新規" | "デザイン確認中" | "製作中" | "発送済み" | "キャンセル";

// [文字色, 背景色]
const STATUS_COLOR: Record<Status, [string, string]> = {
  新規: ["#1c4984", "#eaf3fd"],
  デザイン確認中: ["#8a5a00", "#fff4d6"],
  製作中: ["#a14a00", "#ffe9d6"],
  発送済み: ["#126a3a", "#dff6e8"],
  キャンセル: ["#4d595e", "#ebf2f5"],
};

// 仮データ（DB未接続）
const ORDERS: { id: string; date: string; customer: string; product: string; qty: number; total: number; status: Status }[] = [
  { id: "A-1007", date: "2026-12-04", customer: "涼介様（ラウンジA）", product: "モマンドール ブリュット", qty: 12, total: 168000, status: "新規" },
  { id: "A-1006", date: "2026-12-03", customer: "株式会社サンプル", product: "リステル【マスカット】", qty: 24, total: 216000, status: "デザイン確認中" },
  { id: "A-1005", date: "2026-12-02", customer: "Club ROSE", product: "バーロワ(ピーチ)", qty: 6, total: 72000, status: "製作中" },
  { id: "A-1004", date: "2026-11-29", customer: "山田 太郎", product: "プロヴェット(ロゼ)", qty: 3, total: 45000, status: "発送済み" },
  { id: "A-1003", date: "2026-11-27", customer: "Bar MOON", product: "LED発光ボトル", qty: 10, total: 150000, status: "発送済み" },
  { id: "A-1002", date: "2026-11-20", customer: "鈴木 花子", product: "モーヴ(ホワイトグレープ)", qty: 2, total: 28000, status: "キャンセル" },
];

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

function buildUrl(href: string, params: Param[], values: Record<string, string>) {
  const [path, query = ""] = href.split("?");
  const sp = new URLSearchParams(query);
  params.forEach((p) => {
    const v = (values[p.key] ?? "").trim();
    if (v) sp.set(p.key, p.kind === "color" ? v.replace("#", "") : v);
  });
  const qs = sp.toString();
  return qs ? `${path}?${qs}` : path;
}

export default function AdminPage() {
  const [designs, setDesigns] = useState<SavedDesign[]>([]);
  const [source, setSource] = useState<"server" | "local">("local");
  const [serverOrders, setServerOrders] = useState<typeof ORDERS | null>(null);
  const reloadDesigns = async () => {
    try {
      const r = await fetch("/api/admin/designs");
      if (r.ok) {
        const j = (await r.json()) as { designs: SavedDesign[] };
        setDesigns(j.designs);
        setSource("server");
        return;
      }
    } catch {
      /* DB未接続 → ローカル保存を表示 */
    }
    setDesigns(loadDesigns());
    setSource("local");
  };
  useEffect(() => {
    reloadDesigns();
    fetch("/api/admin/orders")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j || j.orders.length === 0) return;
        const MAP: Record<string, Status> = { NEW: "新規", DESIGN_CHECK: "デザイン確認中", IN_PRODUCTION: "製作中", SHIPPED: "発送済み", CANCELED: "キャンセル" };
        setServerOrders(j.orders.map((o: { id: string; date: string; customer: string; product: string; qty: number; status: string }) => ({ ...o, total: 0, status: MAP[o.status] ?? "新規" })));
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [dlg, setDlg] = useState<LinkItem | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const open = (l: LinkItem) => {
    setVals({});
    setCopied(false);
    setDlg(l);
  };
  const url = dlg ? buildUrl(dlg.href, dlg.params ?? [], vals) : "";

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Status | "すべて">("すべて");

  const rows = useMemo(
    () =>
      (serverOrders ?? ORDERS).filter(
        (o) =>
          (status === "すべて" || o.status === status) &&
          (q === "" || [o.id, o.customer, o.product].some((v) => v.toLowerCase().includes(q.toLowerCase()))),
      ),
    [q, status, serverOrders],
  );
  const total = rows.reduce((s, o) => (o.status === "キャンセル" ? s : s + o.total), 0);

  const count = (st: Status) => (serverOrders ?? ORDERS).filter((o) => o.status === st).length;
  const stats: [string, string, string][] = [
    ["注文数", `${(serverOrders ?? ORDERS).length}件`, "#3385f0"],
    ["未対応（新規・確認中）", `${count("新規") + count("デザイン確認中")}件`, "#f5a524"],
    ["保存されたデザイン", `${designs.length}件`, "#7c5cfc"],
    ["売上（キャンセル除く）", yen(total), "#2fb36a"],
  ];
  const stOf = (st: Status) => STATUS_COLOR[st];

  return (
    <AdminLayout title="ダッシュボード" actions={<span className="adm-chip" style={{ background: "#fff4d6", color: "#8a5a00" }}>仮運用</span>}>
      <div className="adm-stats">
        {stats.map(([label, val, c]) => (
          <div key={label} className="adm-card" style={{ padding: 18, borderTop: `3px solid ${c}` }}>
            <div style={{ fontSize: 12, color: "#77878f", fontWeight: 700 }}>{label}</div>
            <div style={{ fontSize: 26, fontWeight: 800, marginTop: 6 }}>{val}</div>
          </div>
        ))}
      </div>

      <section id="orders" aria-labelledby="orders-h" style={{ marginTop: 24, scrollMarginTop: 90 }}>
        <div className="adm-card">
          <div style={{ padding: 16, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div>
              <h2 id="orders-h" className="adm-h2">注文一覧{serverOrders ? "" : "（仮データ）"}</h2>
              <div style={{ fontSize: 12, color: "#77878f", marginTop: 2 }}>{rows.length}件 ／ 合計 {yen(total)}（キャンセル除く）</div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", flex: "1 1 320px", justifyContent: "flex-end" }}>
              <label style={{ flex: "1 1 220px", maxWidth: 360 }}>
                <span style={{ position: "absolute", left: -9999 }}>検索</span>
                <input className="adm-in" value={q} onChange={(e) => setQ(e.target.value)} placeholder="注文番号・お客様・商品で検索" />
              </label>
              <label>
                <span style={{ position: "absolute", left: -9999 }}>ステータス</span>
                <select className="adm-in" value={status} onChange={(e) => setStatus(e.target.value as Status | "すべて")} style={{ width: "auto" }}>
                  {["すべて", ...Object.keys(STATUS_COLOR)].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="adm-table">
              <thead>
                <tr>{["注文番号", "注文日", "お客様", "商品", "数量", "金額", "ステータス"].map((h) => <th key={h} scope="col">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td style={{ fontWeight: 700 }}>{o.id}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{o.date}</td>
                    <td>{o.customer}</td>
                    <td>{o.product}</td>
                    <td>{o.qty}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{yen(o.total)}</td>
                    <td><span className="adm-chip" style={{ color: stOf(o.status)[0], background: stOf(o.status)[1] }}>{o.status}</span></td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={7} style={{ padding: 28, textAlign: "center", color: "#77878f" }}>該当する注文がありません</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div style={{ padding: "10px 16px", fontSize: 11, color: "#77878f" }}>{serverOrders ? "※ DBの注文を表示しています（金額は未集計）。" : "※ サンプルデータです。DBに注文が無い／未接続のため表示しています。"}</div>
        </div>
      </section>

      <section id="designs" aria-labelledby="designs-h" style={{ marginTop: 24, scrollMarginTop: 90 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          <h2 id="designs-h" className="adm-h2">保存されたデザイン{source === "server" ? "（DB・S3）" : "（仮：DB未接続のためこのブラウザ内に保存）"}</h2>
          <span style={{ fontSize: 12, color: "#77878f" }}>{designs.length}件</span>
        </div>
        {designs.length === 0 && (
          <div className="adm-card" style={{ padding: 20, color: "#77878f", fontSize: 13 }}>まだありません。/design の3Dプレビューで「注文する」を押すと、ここに登録されます。</div>
        )}
        <div style={{ display: "grid", gap: 16 }}>
          {designs.map((d) => (
            <article key={d.id} className="adm-card" style={{ padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span><b>{d.id}</b>　<span style={{ color: "#77878f", fontSize: 13 }}>{new Date(d.createdAt).toLocaleString("ja-JP")}</span></span>
                <button className="adm-btn dng" onClick={async () => {
                  if (source === "server") await fetch(`/api/admin/designs?id=${encodeURIComponent(d.id)}`, { method: "DELETE" });
                  else removeDesign(d.id);
                  reloadDesigns();
                }}>削除</button>
              </div>
              <div style={{ fontSize: 12, color: "#77878f", margin: "6px 0 12px" }}>文字: {d.summary || "（なし）"}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 12 }}>
                {([["文字付き", d.withText, "jpg"], ["文字なし", d.noText, "jpg"], ["背景のみ", d.bgOnly, "jpg"], ["画像のみ（透過）", d.photoOnly, "png"]] as const).map(([label, src, ext]) => (
                  <figure key={label} style={{ margin: 0 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`${d.id} ${label}`} style={{ width: "100%", display: "block", borderRadius: 10, border: "1px solid #dbe6eb", background: "repeating-conic-gradient(#eef3f6 0 25%,#fff 0 50%) 0 0/16px 16px" }} />
                    <figcaption style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, marginTop: 6 }}>
                      {label}
                      <a href={src} download={`${d.id}-${label}.${ext}`} style={{ color: "#2b71cc", fontWeight: 700 }}>保存</a>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section id="links" aria-labelledby="links-h" style={{ marginTop: 24, scrollMarginTop: 90 }}>
        <h2 id="links-h" className="adm-h2" style={{ marginBottom: 12 }}>ページへのリンク</h2>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 12 }}>
          {LINKS.map((l) => (
            <li key={l.href}>
              {l.params ? (
                <button onClick={() => open(l)} className="adm-card" style={{ display: "block", width: "100%", textAlign: "left", font: "inherit", cursor: "pointer", padding: "14px 16px", color: "inherit", minHeight: 96 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{l.title} ⚙</div>
                  <div style={{ fontSize: 12, color: "#77878f", marginTop: 4, lineHeight: 1.5 }}>{l.desc}</div>
                  <div style={{ fontSize: 11, color: "#2b71cc", marginTop: 6 }}>パラメータ{l.params.length}個を設定して開く</div>
                </button>
              ) : (
                <Link href={l.href} className="adm-card" style={{ display: "block", padding: "14px 16px", color: "inherit", textDecoration: "none", minHeight: 96 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{l.title} ›</div>
                  <div style={{ fontSize: 12, color: "#77878f", marginTop: 4, lineHeight: 1.5 }}>{l.desc}</div>
                  <div style={{ fontSize: 11, color: "#2b71cc", marginTop: 6, wordBreak: "break-all" }}>{l.href}</div>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      {dlg && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 100 }} onClick={() => setDlg(null)}>
          <div className="adm-card" role="dialog" aria-modal="true" aria-labelledby="dlg-t" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 460, padding: 20, maxHeight: "90vh", overflowY: "auto" }}>
            <h2 id="dlg-t" className="adm-h2">{dlg.title}</h2>
            <p style={{ fontSize: 12, color: "#77878f", margin: "4px 0 14px" }}>設定したい項目だけ入力してください（空欄はデフォルト）。</p>
            {(dlg.params ?? []).map((p) => (
              <div key={p.key} style={{ marginBottom: 12 }}>
                <label htmlFor={`p-${p.key}`} style={{ fontSize: 13, display: "block", fontWeight: 600 }}>{p.label}</label>
                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  {p.kind === "color" && (
                    <input type="color" aria-label={`${p.key} カラーピッカー`} value={/^#[0-9a-f]{6}$/i.test(vals[p.key] ?? "") ? vals[p.key] : "#2e5b45"} onChange={(e) => setVals({ ...vals, [p.key]: e.target.value })} style={{ width: 52, height: 42, padding: 2, background: "#fff", border: "1px solid #dbe6eb", borderRadius: 10 }} />
                  )}
                  <input className="adm-in" id={`p-${p.key}`} value={vals[p.key] ?? ""} placeholder={p.kind === "color" ? "例: #c8a415（未指定）" : p.hint} onChange={(e) => setVals({ ...vals, [p.key]: e.target.value })} style={{ flex: 1, minWidth: 0 }} />
                </div>
                <div style={{ fontSize: 11, color: "#77878f", marginTop: 3 }}>{p.hint}</div>
              </div>
            ))}
            <div style={{ fontSize: 11, color: "#2b71cc", wordBreak: "break-all", background: "#eaf3fd", borderRadius: 10, padding: "8px 10px", margin: "4px 0 14px" }}>{url}</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <a className="adm-btn pri" href={url} style={{ flex: "2 1 140px", minHeight: 44 }}>この設定で開く ›</a>
              <button className="adm-btn" onClick={() => { navigator.clipboard?.writeText(window.location.origin + url); setCopied(true); }} style={{ flex: "1 1 90px", minHeight: 44 }}>{copied ? "コピー済" : "URLをコピー"}</button>
              <button className="adm-btn" onClick={() => setDlg(null)} style={{ flex: "1 1 70px", minHeight: 44 }}>閉じる</button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
