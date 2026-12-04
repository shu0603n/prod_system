import { useEffect, useMemo, useState } from "react";
import { loadDesigns, removeDesign, type SavedDesign } from "../../lib/savedDesigns";
import Head from "next/head";
import Link from "next/link";

/** 管理画面（仮）: 各ページへのリンクと注文一覧（サンプルデータ） */

const GOLD = "#e8c36a";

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

const STATUS_COLOR: Record<Status, string> = {
  新規: "#4aa3ff",
  デザイン確認中: "#e8c36a",
  製作中: "#ff9f43",
  発送済み: "#2fc16a",
  キャンセル: "#8a8a8a",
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
  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/admin/login";
  };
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

  const card: React.CSSProperties = { background: "#16161a", border: "1px solid #2a2a2f", borderRadius: 12 };

  return (
    <>
      <Head>
        <title>管理画面</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex" />
      </Head>
      <div style={{ minHeight: "100vh", background: "#0d0d0f", color: "#f4efe4", fontFamily: "'Noto Sans JP', system-ui, sans-serif" }}>
        <div style={{ maxWidth: 1040, margin: "0 auto", padding: "20px 16px 48px" }}>
          <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <h1 style={{ margin: 0, fontSize: 22 }}>管理画面</h1>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 12, color: "#1a1205", background: GOLD, padding: "4px 10px", borderRadius: 999, fontWeight: 700 }}>仮</span>
              <a href="/admin/users" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", padding: "0 14px", borderRadius: 999, border: "1px solid #3a3a40", color: "#d7d1c6", fontSize: 13, textDecoration: "none" }}>アカウント管理</a>
              <button onClick={logout} style={{ minHeight: 44, padding: "0 14px", borderRadius: 999, border: "1px solid #3a3a40", background: "none", color: "#d7d1c6", cursor: "pointer", fontSize: 13 }}>ログアウト</button>
            </div>
          </header>

          <section aria-labelledby="links" style={{ marginTop: 20 }}>
            <h2 id="links" style={{ fontSize: 15, color: GOLD, margin: "0 0 10px" }}>ページへのリンク</h2>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 10 }}>
              {LINKS.map((l) => (
                <li key={l.href}>
                  {l.params ? (
                    <button onClick={() => open(l)} style={{ ...card, display: "block", width: "100%", textAlign: "left", font: "inherit", cursor: "pointer", padding: "14px 16px", color: "inherit", minHeight: 88 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{l.title} ⚙</div>
                      <div style={{ fontSize: 12, color: "#a9a39a", marginTop: 4, lineHeight: 1.5 }}>{l.desc}</div>
                      <div style={{ fontSize: 11, color: GOLD, marginTop: 6 }}>パラメータ{l.params.length}個を設定して開く</div>
                    </button>
                  ) : (
                    <Link href={l.href} style={{ ...card, display: "block", padding: "14px 16px", color: "inherit", textDecoration: "none", minHeight: 88 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{l.title} ›</div>
                      <div style={{ fontSize: 12, color: "#a9a39a", marginTop: 4, lineHeight: 1.5 }}>{l.desc}</div>
                      <div style={{ fontSize: 11, color: GOLD, marginTop: 6, wordBreak: "break-all" }}>{l.href}</div>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="designs" style={{ marginTop: 28 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <h2 id="designs" style={{ fontSize: 15, color: GOLD, margin: 0 }}>保存されたデザイン{source === "server" ? "（DB・S3）" : "（仮：DB未接続のためこのブラウザ内に保存）"}</h2>
              <span style={{ fontSize: 12, color: "#a9a39a" }}>{designs.length}件</span>
            </div>
            {designs.length === 0 && (
              <p style={{ fontSize: 13, color: "#a9a39a" }}>まだありません。/design の3Dプレビューで「画像を保存」を押すと、ここに登録されます。</p>
            )}
            <div style={{ display: "grid", gap: 12, marginTop: 10 }}>
              {designs.map((d) => (
                <article key={d.id} style={{ ...card, padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontSize: 13 }}>
                    <span><b>{d.id}</b>　{new Date(d.createdAt).toLocaleString("ja-JP")}</span>
                    <button onClick={async () => {
                      if (source === "server") await fetch(`/api/admin/designs?id=${encodeURIComponent(d.id)}`, { method: "DELETE" });
                      else removeDesign(d.id);
                      reloadDesigns();
                    }} style={{ background: "none", border: "1px solid #3a3a40", borderRadius: 8, color: "#d7d1c6", minHeight: 36, padding: "0 12px", cursor: "pointer" }}>削除</button>
                  </div>
                  <div style={{ fontSize: 12, color: "#a9a39a", margin: "4px 0 10px" }}>文字: {d.summary || "（なし）"}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 10 }}>
                    {([["文字付き", d.withText, "jpg"], ["文字なし", d.noText, "jpg"], ["背景のみ", d.bgOnly, "jpg"], ["画像のみ（透過）", d.photoOnly, "png"]] as const).map(([label, src, ext]) => (
                      <figure key={label} style={{ margin: 0 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt={`${d.id} ${label}`} style={{ width: "100%", display: "block", borderRadius: 6, background: "repeating-conic-gradient(#2a2a2f 0 25%,#1c1c20 0 50%) 0 0/16px 16px" }} />
                        <figcaption style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, marginTop: 4 }}>
                          {label}
                          <a href={src} download={`${d.id}-${label}.${ext}`} style={{ color: GOLD }}>保存</a>
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section aria-labelledby="orders" style={{ marginTop: 28 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <h2 id="orders" style={{ fontSize: 15, color: GOLD, margin: 0 }}>注文一覧{serverOrders ? "（DB）" : "（仮データ）"}</h2>
              <span style={{ fontSize: 12, color: "#a9a39a" }}>{rows.length}件 ／ 合計 {yen(total)}（キャンセル除く）</span>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
              <label style={{ flex: "1 1 220px" }}>
                <span style={{ position: "absolute", left: -9999 }}>検索</span>
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="注文番号・お客様・商品で検索"
                  style={{ width: "100%", boxSizing: "border-box", height: 44, padding: "0 12px", borderRadius: 8, border: "1px solid #3a3a40", background: "#151518", color: "#f4efe4", fontSize: 14 }}
                />
              </label>
              <label>
                <span style={{ position: "absolute", left: -9999 }}>ステータス</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Status | "すべて")}
                  style={{ height: 44, padding: "0 12px", borderRadius: 8, border: "1px solid #3a3a40", background: "#151518", color: "#f4efe4", fontSize: 14 }}
                >
                  {["すべて", ...Object.keys(STATUS_COLOR)].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>

            <div style={{ ...card, overflowX: "auto" }}>
              <table style={{ width: "100%", minWidth: 720, borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: "left", color: "#a9a39a", fontSize: 12 }}>
                    {["注文番号", "注文日", "お客様", "商品", "数量", "金額", "ステータス"].map((h) => (
                      <th key={h} scope="col" style={{ padding: "12px 14px", borderBottom: "1px solid #2a2a2f", whiteSpace: "nowrap" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o) => (
                    <tr key={o.id}>
                      <td style={{ padding: "12px 14px", borderBottom: "1px solid #222", fontWeight: 700 }}>{o.id}</td>
                      <td style={{ padding: "12px 14px", borderBottom: "1px solid #222", whiteSpace: "nowrap" }}>{o.date}</td>
                      <td style={{ padding: "12px 14px", borderBottom: "1px solid #222" }}>{o.customer}</td>
                      <td style={{ padding: "12px 14px", borderBottom: "1px solid #222" }}>{o.product}</td>
                      <td style={{ padding: "12px 14px", borderBottom: "1px solid #222" }}>{o.qty}</td>
                      <td style={{ padding: "12px 14px", borderBottom: "1px solid #222", whiteSpace: "nowrap" }}>{yen(o.total)}</td>
                      <td style={{ padding: "12px 14px", borderBottom: "1px solid #222" }}>
                        <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700, color: "#0d0d0f", background: STATUS_COLOR[o.status], whiteSpace: "nowrap" }}>{o.status}</span>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr><td colSpan={7} style={{ padding: 24, textAlign: "center", color: "#a9a39a" }}>該当する注文がありません</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: 11, color: "#a9a39a", marginTop: 8 }}>{serverOrders ? "※ DBの注文を表示しています（金額は未集計）。" : "※ サンプルデータです。DBに注文が無い／未接続のため表示しています。"}</p>
          </section>
        </div>

        {dlg && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 10 }} onClick={() => setDlg(null)}>
            <div role="dialog" aria-modal="true" aria-labelledby="dlg-t" onClick={(e) => e.stopPropagation()} style={{ ...card, width: "100%", maxWidth: 460, padding: 20, maxHeight: "90vh", overflowY: "auto" }}>
              <h2 id="dlg-t" style={{ margin: 0, fontSize: 17 }}>{dlg.title}</h2>
              <p style={{ fontSize: 12, color: "#a9a39a", margin: "4px 0 14px" }}>設定したい項目だけ入力してください（空欄はデフォルト）。</p>
              {(dlg.params ?? []).map((p) => (
                <div key={p.key} style={{ marginBottom: 12 }}>
                  <label htmlFor={`p-${p.key}`} style={{ fontSize: 13, display: "block" }}>{p.label}</label>
                  <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                    {p.kind === "color" && (
                      <input type="color" aria-label={`${p.key} カラーピッカー`} value={/^#[0-9a-f]{6}$/i.test(vals[p.key] ?? "") ? vals[p.key] : "#2e5b45"} onChange={(e) => setVals({ ...vals, [p.key]: e.target.value })} style={{ width: 52, height: 44, padding: 2, background: "#151518", border: "1px solid #3a3a40", borderRadius: 8 }} />
                    )}
                    <input id={`p-${p.key}`} value={vals[p.key] ?? ""} placeholder={p.kind === "color" ? "例: #c8a415（未指定）" : p.hint} onChange={(e) => setVals({ ...vals, [p.key]: e.target.value })} style={{ flex: 1, minWidth: 0, height: 44, padding: "0 12px", borderRadius: 8, border: "1px solid #3a3a40", background: "#151518", color: "#f4efe4", fontSize: 14 }} />
                  </div>
                  <div style={{ fontSize: 11, color: "#a9a39a", marginTop: 3 }}>{p.hint}</div>
                </div>
              ))}
              <div style={{ fontSize: 11, color: GOLD, wordBreak: "break-all", background: "#0d0d0f", borderRadius: 8, padding: "8px 10px", margin: "4px 0 14px" }}>{url}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <a href={url} style={{ flex: "2 1 140px", height: 46, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 999, background: "linear-gradient(180deg,#f3d68a,#b8862e)", color: "#1a1205", fontWeight: 900, textDecoration: "none", fontSize: 14 }}>この設定で開く ›</a>
                <button onClick={() => { navigator.clipboard?.writeText(window.location.origin + url); setCopied(true); }} style={{ flex: "1 1 90px", height: 46, borderRadius: 999, border: `1px solid ${GOLD}`, background: "none", color: GOLD, fontWeight: 700, cursor: "pointer" }}>{copied ? "コピー済" : "URLをコピー"}</button>
                <button onClick={() => setDlg(null)} style={{ flex: "1 1 70px", height: 46, borderRadius: 999, border: "1px solid #3a3a40", background: "none", color: "#d7d1c6", cursor: "pointer" }}>閉じる</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
