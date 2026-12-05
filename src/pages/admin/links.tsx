import { useState } from "react";
import Link from "next/link";
import AdminLayout, { Portal } from "../../components/admin/AdminLayout";

/** ページへのリンク（パラメータを指定して開く） */

type Param = { key: string; label: string; kind: "text" | "color"; hint: string };
type LinkItem = { href: string; title: string; desc: string; params?: Param[] };

const TITLE: Param = { key: "title", label: "title（プレビュー見出し）", kind: "text", hint: "初期値「完成イメージ」" };
const COLOR: Param = { key: "color", label: "color（アクセント色）", kind: "color", hint: "文字・ボタン・選択枠の色" };
const BGCOLOR: Param = { key: "bgcolor", label: "bgcolor（背景色）", kind: "color", hint: "ページ背景の色" };

const LINKS: LinkItem[] = [
  { href: "/", title: "見積・注文ページ", desc: "商品選択・オプション・数量から見積もりを作成" },
  { href: "/estimate", title: "見積・注文ページ（新）", desc: "ボトル・本数・オプションで金額を計算し、そのまま注文できる（/ のページ版）" },
  { href: "/order", title: "注文フォーム", desc: "お客様が入力して注文を登録（LINEのリッチメニュー用。LIFFで開くと顧客に紐づく）" },
  { href: "/design", title: "AIオリシャンメーカー", desc: "2Dデザイン編集（A4ガイド・背景透過）と3Dボトルプレビュー" },
  { href: "/bottle-maker", title: "ボトルメーカー（標準）", desc: "ラベル画像をアップロードして3Dで確認", params: [TITLE, COLOR, BGCOLOR] },
  { href: "/bottle-maker?type=オリシャンメーカー", title: "ボトルメーカー（オリシャン）", desc: "オリシャン向けボトルメーカー", params: [TITLE] },
  { href: "/api/products", title: "商品API（JSON）", desc: "商品データの取得エンドポイント" },
];

/** 運用中のサイト（ドメイン）。押すと新しいタブで開く */
const DOMAINS = ["prod-oricham.com", "prod-chokoku.com", "liquor-house-sayeya.com", "itofarm-toyohoro.com", "oricham-snap.com", "memoria-bottle.com", "oshicham-koubou.com", "oricham-maker.com", "oricham-hikaku.com", "oricham-enside.com"];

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

export default function LinksPage() {
  const [dlg, setDlg] = useState<LinkItem | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const open = (l: LinkItem) => {
    setVals({});
    setCopied(false);
    setDlg(l);
  };
  const url = dlg ? buildUrl(dlg.href, dlg.params ?? [], vals) : "";

  return (
    <AdminLayout title="ページリンク" crumb="ページリンク">
      <section>
        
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

      <section style={{ marginTop: 28 }} aria-labelledby="domains">
        <h2 id="domains" className="adm-h2" style={{ marginBottom: 12 }}>ドメイン一覧</h2>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 12 }}>
          {DOMAINS.map((d) => (
            <li key={d}>
              <a href={`https://${d}`} target="_blank" rel="noopener noreferrer" className="adm-card" style={{ display: "block", padding: "14px 16px", color: "inherit", textDecoration: "none" }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{d} ↗</div>
                <div style={{ fontSize: 11, color: "#2b71cc", marginTop: 6, wordBreak: "break-all" }}>https://{d}</div>
              </a>
            </li>
          ))}
        </ul>
      </section>


      {dlg && (
        <Portal>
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
        </Portal>
      )}
    </AdminLayout>
  );
}
