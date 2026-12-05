import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFeatures } from "../../lib/useFeatures";
import { useBodyLock } from "../../lib/useBodyLock";
import { useMe } from "../../lib/useMe";
import type { FeatureKey } from "../../lib/features";
import type { ReactNode } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";

/** 管理画面の共通レイアウト（prod_crm と同じ構成: 左サイドバー＋上部バー＋ページ見出し）。MUI は使わず素の CSS */

export const ADM = { primary: "#3385f0", primaryDark: "#2b71cc", primaryLight: "#eaf3fd", bg: "#ffffff", panel: "#f7fafc", line: "#dbe6eb", text: "#1b2124", sub: "#77878f" };

type IconName = "invoice" | "box" | "params" | "home" | "order" | "link" | "users" | "menu" | "logout" | "search" | "bell" | "close" | "system";
const PATHS: Record<IconName, string> = {
  invoice: "M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h6",
  box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  params: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4",
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  order: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  users: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0z",
  menu: "M4 6h16M4 12h16M4 18h16",
  logout: "M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9",
  search: "M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zM21 21l-4.3-4.3",
  bell: "M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  close: "M6 6l12 12M18 6L6 18",
  system: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
};
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

const NAV: { href: string; label: string; icon: IconName; demo?: boolean; feature?: FeatureKey; adminOnly?: boolean }[] = [
  { href: "/admin", label: "ダッシュボード", icon: "home" },
  { href: "/admin/orders", label: "注文管理表", icon: "order" },
  { href: "/admin/invoice", label: "請求書発行", icon: "invoice", demo: true, feature: "invoice" },
  { href: "/admin/inventory", label: "在庫管理", icon: "box", demo: true, feature: "inventory" },
  { href: "/admin/customers", label: "顧客管理", icon: "users" },
  { href: "/admin/parameters", label: "パラメータ管理", icon: "params", adminOnly: true },
  { href: "/admin/links", label: "ページリンク", icon: "link" },
  { href: "/admin/users", label: "アカウント管理", icon: "users" },
  { href: "/admin/system", label: "システム管理", icon: "system", adminOnly: true },
];

const CSS = `
html,body{background:#fff;margin:0;max-width:100%;overflow-x:clip}
.adm{min-height:100vh;color:${ADM.text};font-family:'Plus Jakarta Sans','Noto Sans JP',system-ui,sans-serif;font-size:14px;background:#fff}
.adm *{box-sizing:border-box}
/* 管理画面全体を80%の大きさで表示 */
.adm-side,.adm-main{zoom:.8}
.adm-side{position:fixed;top:0;left:0;height:calc(100vh / .8);width:300px;background:#fff;border-right:1px solid ${ADM.line};display:flex;flex-direction:column;z-index:50;transition:transform .2s}
.adm-brand{height:82px;display:flex;align-items:center;gap:10px;padding:0 32px;font-weight:800;font-size:22px;color:#1b2124}
.adm-logo{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#3385f0,#7c5cfc);color:#fff;display:grid;place-items:center;font-weight:800;font-size:15px}
.adm-nav{padding:8px 16px 16px;display:flex;flex-direction:column;gap:6px;flex:1;overflow-y:auto}
.adm-item{display:flex;align-items:center;gap:12px;min-height:42px;padding:0 14px;border-radius:8px;color:#4d595e;text-decoration:none;font-weight:500;border:0;background:none;width:100%;font-size:14px;cursor:pointer;text-align:left;font-family:inherit}
.adm-item:hover{background:#f3f7f9}
.adm-item.on{background:${ADM.primaryLight};color:${ADM.primaryDark};font-weight:700}
.adm-top{position:sticky;top:0;z-index:30;height:82px;background:rgba(255,255,255,.92);backdrop-filter:blur(8px);border-bottom:1px solid ${ADM.line};display:flex;align-items:center;gap:12px;padding:0 40px;padding-top:env(safe-area-inset-top)}
.adm-search{display:flex;align-items:center;gap:10px;height:40px;width:min(420px,100%);padding:0 16px;border-radius:999px;background:#eaf0f3;color:${ADM.sub}}
.adm-search input{border:0;background:none;outline:0;font:inherit;color:${ADM.text};width:100%}
.adm-circle{width:40px;height:40px;border-radius:50%;background:#eaf0f3;color:#4d595e;display:grid;place-items:center;border:0;cursor:pointer;position:relative}
.adm-avatar{width:40px;height:40px;border-radius:50%;background:${ADM.primary};color:#fff;display:grid;place-items:center;font-weight:700;border:0;cursor:pointer}
.adm-main{margin-left:300px}
.adm-head{padding:24px 40px 20px;border-bottom:1px solid ${ADM.line};display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}
.adm-crumb{font-size:14px;color:${ADM.sub}}
.adm-crumb a{color:${ADM.primary};text-decoration:none}
.adm-title{margin:6px 0 0;font-size:32px;font-weight:800;letter-spacing:-.01em}
.adm-body{padding:32px 40px 56px}
.adm-burger{display:none;width:40px;height:40px;border-radius:50%;border:0;background:#eaf0f3;cursor:pointer;place-items:center;color:#4d595e}
.adm-scrim{display:none}
.adm-portal,.adm-portal *{box-sizing:border-box;font-family:inherit}
.adm-portal{position:relative;z-index:100;font-family:'Noto Sans JP','Plus Jakarta Sans',system-ui,sans-serif;color:#1b2124}
.adm-portal>div{overflow:hidden;overscroll-behavior:contain}
.adm-portal [role=dialog]{overflow-x:hidden!important;max-width:100%}
.adm-demo-tag{margin-left:auto;font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;background:#fff1e3;color:#c76a00}
.adm-bleed{margin:0 -40px;background:#fff;border-bottom:1px solid #d8e2e8}
.adm-bleed:first-child{margin-top:-32px}
.adm-pad{padding:36px 40px}
.adm-card{background:#fff;border:1px solid ${ADM.line};border-radius:12px}
.adm-btn{min-height:40px;padding:0 18px;border-radius:8px;border:0;background:#eaf0f3;color:#262d30;font-weight:700;font-size:14px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;text-decoration:none;font-family:inherit}
.adm-btn:hover{background:#dde7ec}
.adm-btn.pri{background:${ADM.primary};color:#fff}
.adm-btn.pri:hover{background:${ADM.primaryDark}}
.adm-btn.dng{background:#fdeceb;color:#c62d33}
.adm-btn.sm{min-height:32px;padding:0 12px;font-size:12px}
.adm-btn.ico{min-height:34px;width:34px;padding:0;border-radius:8px}
.adm-btn:disabled{opacity:.45;cursor:not-allowed}
.adm-in{height:42px;padding:0 12px;border-radius:8px;border:1px solid #c3d3db;background:#fff;color:${ADM.text};font-size:14px;font-family:inherit;width:100%}
.adm-in:focus{outline:2px solid ${ADM.primary}33;border-color:${ADM.primary}}
.adm-h2{font-size:18px;font-weight:800;margin:0}
.adm-tabs{display:flex;gap:8px;border-bottom:1px solid ${ADM.line};overflow-x:auto}
.adm-tab{border:0;background:none;padding:12px 10px;font:inherit;font-weight:700;color:${ADM.sub};cursor:pointer;border-bottom:2px solid transparent;display:flex;align-items:center;gap:8px;white-space:nowrap}
.adm-tab.on{color:${ADM.primary};border-bottom-color:${ADM.primary}}
.adm-badge{min-width:22px;height:20px;padding:0 6px;border-radius:999px;background:#eaf0f3;font-size:11px;display:inline-grid;place-items:center;color:#4d595e}
.adm-seg{display:inline-flex;background:#f1f5f7;border-radius:10px;padding:4px}
.adm-seg button{border:0;background:none;padding:6px 18px;border-radius:8px;font:inherit;font-weight:700;color:${ADM.sub};cursor:pointer}
.adm-seg button.on{background:#fff;color:${ADM.text};box-shadow:0 1px 3px rgba(0,0,0,.1)}
.adm-table{width:100%;border-collapse:collapse;min-width:860px}
.adm-table th{text-align:left;font-size:13px;color:#4d595e;font-weight:600;padding:14px 16px;background:${ADM.panel};border-bottom:1px solid ${ADM.line};white-space:nowrap}
.adm-table td{padding:12px 16px;border-bottom:1px solid #edf2f5;vertical-align:middle}
.adm-table tbody tr:hover td{background:#fbfdfe}
.adm-chip{display:inline-block;padding:3px 12px;border-radius:999px;font-size:12px;font-weight:700;white-space:nowrap}
.adm-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0;border:1px solid ${ADM.line};border-radius:12px;overflow:hidden}
.adm-stat{padding:24px;border-right:1px solid ${ADM.line}}
.adm-stat:last-child{border-right:0}
.adm-thumb{width:56px;height:40px;border-radius:6px;border:1px solid ${ADM.line};object-fit:cover;background:repeating-conic-gradient(#eef3f6 0 25%,#fff 0 50%) 0 0/10px 10px;cursor:zoom-in}
@media (max-width:900px){
 .adm-side{transform:translateX(-100%)}
 .adm-side.open{transform:none;box-shadow:0 0 40px rgba(0,0,0,.2)}
 .adm-main{margin-left:0}
 .adm-burger{display:grid}
 .adm-scrim.open{display:block;position:fixed;inset:0;background:rgba(17,20,23,.4);z-index:40}
 .adm-top{padding:0 12px}
 .adm-head{padding:16px 16px}
 .adm-title{font-size:24px}
 .adm-body{padding:16px 12px 40px}
 .adm-stat{border-right:0;border-bottom:1px solid ${ADM.line}}
 .adm-bleed{margin:0 -12px}
 .adm-bleed:first-child{margin-top:-16px}
 .adm-pad{padding:24px 16px}
 .adm-circle.hide-sm{display:none}
}
`;

/** zoom の外（body直下）に出すポータル。iOS Safari で zoom 内の position:fixed がずれて横スライドするのを防ぐ */
export function Portal({ children }: { children: ReactNode }) {
  const [ok, setOk] = useState(false);
  useEffect(() => setOk(true), []);
  useBodyLock(ok);
  return ok ? createPortal(<div className="adm-portal">{children}</div>, document.body) : null;
}
/** デモ機能（未実装）の案内。購入・導入を促す帯 */
export function DemoBanner({ feature, points }: { feature: string; points: string[] }) {
  const [shown, setShown] = useState(false);
  return (
    <div style={{ background: "linear-gradient(90deg,#fff7ec,#fff1e3)", border: "1px solid #ffd9a8", borderRadius: 12, padding: "16px 20px", marginBottom: 24, display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
      <span className="adm-demo-tag" style={{ marginLeft: 0, fontSize: 12 }}>デモ機能</span>
      <div style={{ flex: 1, minWidth: 240 }}>
        <div style={{ fontWeight: 800, fontSize: 15 }}>{feature}は、いまはデモ画面です（実際には保存・送信されません）</div>
        <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13, color: "#4d595e", lineHeight: 1.7 }}>{points.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
      <button className="adm-btn pri" onClick={() => setShown(true)}>この機能を導入する</button>
      {shown && <div role="status" style={{ flexBasis: "100%", fontSize: 13, color: "#8a5a00" }}>ご関心ありがとうございます。導入のご相談は、担当者までお声がけください（このボタンは、デモのため送信されません）。</div>}
    </div>
  );
}

const ICON_EDIT = "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4";
const ICON_DEL = "M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3";
export function IconSvg({ kind }: { kind: "edit" | "del" }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={kind === "edit" ? ICON_EDIT : ICON_DEL} /></svg>;
}

export function Brand({ height = 44 }: { height?: number }) {
  const [ok, setOk] = useState(true);
  const ref = useRef<HTMLImageElement>(null);
  // 読み込みの失敗が、画面が動き出す前に起きていても拾う（ロゴ未設置のときは文字のロゴにする）
  useEffect(() => { const im = ref.current; if (im && im.complete && im.naturalWidth === 0) setOk(false); }, []);
  // eslint-disable-next-line @next/next/no-img-element
  if (ok) return <img ref={ref} src="/brand/logo.png" alt="オリシャンプロダクト" height={height} style={{ height, width: "auto", display: "block" }} onError={() => setOk(false)} />;
  return <><span className="adm-logo">AI</span>オリシャン</>;
}

export default function AdminLayout({ title, children, actions, crumb }: { title: string; children: ReactNode; actions?: ReactNode; crumb?: string }) {
  const { features } = useFeatures();
  const { me: role } = useMe();
  const [open, setOpen] = useState(false);
  const [me, setMe] = useState("A");
  const [q, setQ] = useState("");
  const router = useRouter();
  const { pathname } = router;
  useEffect(() => {
    fetch("/api/admin/users").then((r) => (r.ok ? r.json() : null)).then((j: { me?: string | null } | null) => j?.me && setMe(j.me.slice(0, 1).toUpperCase())).catch(() => undefined);
  }, []);
  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/admin/login";
  };
  return (
    <>
      <Head>
        <title>{`${title} | オリシャン管理`}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex" />
        <meta name="theme-color" content="#ffffff" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
        <style>{CSS}</style>
      </Head>
      <div className="adm">
        <aside className={`adm-side${open ? " open" : ""}`} aria-label="メニュー">
          <div className="adm-brand"><Brand /></div>
          <nav className="adm-nav">
            {NAV.filter((n) => (!n.feature || features[n.feature] !== "off") && (!n.adminOnly || role.admin)).map((n) => (
              <Link key={n.href} href={n.href} className={`adm-item${pathname === n.href ? " on" : ""}`} onClick={() => setOpen(false)}>
                <Icon name={n.icon} size={18} />{n.label}{n.feature && features[n.feature] === "demo" && <span className="adm-demo-tag">デモ</span>}
              </Link>
            ))}
            <div style={{ flex: 1 }} />
            <button className="adm-item" onClick={logout}><Icon name="logout" size={18} />ログアウト</button>
          </nav>
        </aside>
        <div className={`adm-scrim${open ? " open" : ""}`} onClick={() => setOpen(false)} />
        <div className="adm-main">
          <header className="adm-top">
            <button className="adm-burger" aria-label="メニューを開く" onClick={() => setOpen(true)}><Icon name="menu" /></button>
            <form className="adm-search" role="search" onSubmit={(e) => { e.preventDefault(); void router.push(`/admin/orders?q=${encodeURIComponent(q)}`); }}>
              <Icon name="search" size={18} />
              <input aria-label="注文を検索" placeholder="注文を検索" value={q} onChange={(e) => setQ(e.target.value)} />
            </form>
            <div style={{ flex: 1 }} />
            <button className="adm-circle hide-sm" aria-label="通知"><Icon name="bell" size={18} /></button>
            <button className="adm-avatar" aria-label="ログアウト" title="ログアウト" onClick={logout}>{me}</button>
          </header>
          <div className="adm-head">
            <div>
              <div className="adm-crumb"><Link href="/admin">Home</Link>{crumb ? ` / ${crumb}` : ""}</div>
              <h1 className="adm-title">{title}</h1>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{actions}</div>
          </div>
          <div className="adm-body">{children}</div>
        </div>
      </div>
    </>
  );
}
