import { useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";

/** 管理画面（仮）: 各ページへのリンクと注文一覧（サンプルデータ） */

const GOLD = "#e8c36a";

const LINKS = [
  { href: "/", title: "見積・注文ページ", desc: "商品選択・オプション・数量から見積もりを作成" },
  { href: "/design", title: "AIオリシャンメーカー", desc: "2Dデザイン編集（A4ガイド・背景透過）と3Dボトルプレビュー" },
  { href: "/bottle-maker", title: "ボトルメーカー（標準）", desc: "ラベル画像をアップロードして3Dで確認" },
  { href: "/bottle-maker?type=オリシャンメーカー", title: "ボトルメーカー（オリシャン）", desc: "オリシャン向けボトルメーカー" },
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

export default function AdminPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Status | "すべて">("すべて");

  const rows = useMemo(
    () =>
      ORDERS.filter(
        (o) =>
          (status === "すべて" || o.status === status) &&
          (q === "" || [o.id, o.customer, o.product].some((v) => v.toLowerCase().includes(q.toLowerCase()))),
      ),
    [q, status],
  );
  const total = rows.reduce((s, o) => (o.status === "キャンセル" ? s : s + o.total), 0);

  const card: React.CSSProperties = { background: "#16161a", border: "1px solid #2a2a2f", borderRadius: 12 };

  return (
    <>
      <Head>
        <title>管理画面</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
      </Head>
      <div style={{ minHeight: "100vh", background: "#0d0d0f", color: "#f4efe4", fontFamily: "'Noto Sans JP', system-ui, sans-serif" }}>
        <div style={{ maxWidth: 1040, margin: "0 auto", padding: "20px 16px 48px" }}>
          <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <h1 style={{ margin: 0, fontSize: 22 }}>管理画面</h1>
            <span style={{ fontSize: 12, color: "#1a1205", background: GOLD, padding: "4px 10px", borderRadius: 999, fontWeight: 700 }}>仮</span>
          </header>

          <section aria-labelledby="links" style={{ marginTop: 20 }}>
            <h2 id="links" style={{ fontSize: 15, color: GOLD, margin: "0 0 10px" }}>ページへのリンク</h2>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 10 }}>
              {LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} style={{ ...card, display: "block", padding: "14px 16px", color: "inherit", textDecoration: "none", minHeight: 88 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{l.title} ›</div>
                    <div style={{ fontSize: 12, color: "#a9a39a", marginTop: 4, lineHeight: 1.5 }}>{l.desc}</div>
                    <div style={{ fontSize: 11, color: GOLD, marginTop: 6, wordBreak: "break-all" }}>{l.href}</div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="orders" style={{ marginTop: 28 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <h2 id="orders" style={{ fontSize: 15, color: GOLD, margin: 0 }}>注文一覧（仮データ）</h2>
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
            <p style={{ fontSize: 11, color: "#a9a39a", marginTop: 8 }}>※ サンプルデータです。データベース・認証は未接続です。</p>
          </section>
        </div>
      </div>
    </>
  );
}
