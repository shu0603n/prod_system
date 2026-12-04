import { useState } from "react";
import type { ReactNode } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";

/** 管理画面の共通レイアウト（左サイドバー＋上部バー＋コンテンツ）。MUI は使わず素の CSS で実装 */

export const ADM = {
  primary: "#3385f0",
  primaryDark: "#2b71cc",
  primaryLight: "#eaf3fd",
  bg: "#f7fafc",
  card: "#ffffff",
  line: "#dbe6eb",
  text: "#1b2124",
  sub: "#77878f",
  ok: "#2fb36a",
  warn: "#f5a524",
  danger: "#e5484d",
};

type NavItem = { href: string; label: string; icon: "home" | "users" | "link" | "order" | "image" };
const NAV: NavItem[] = [
  { href: "/admin", label: "ダッシュボード", icon: "home" },
  { href: "/admin#orders", label: "注文一覧", icon: "order" },
  { href: "/admin#designs", label: "保存されたデザイン", icon: "image" },
  { href: "/admin#links", label: "ページへのリンク", icon: "link" },
  { href: "/admin/users", label: "アカウント管理", icon: "users" },
];

const PATHS: Record<NavItem["icon"], string> = {
  home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  users: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0z",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  order: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4",
  image: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M8.5 9.5h.01",
};

export function Icon({ name, size = 20 }: { name: NavItem["icon"] | "menu" | "logout" | "close"; size?: number }) {
  const d = name === "menu" ? "M4 6h16M4 12h16M4 18h16" : name === "logout" ? "M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9" : name === "close" ? "M6 6l12 12M18 6L6 18" : PATHS[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

const CSS = `
html,body{background:${ADM.bg};margin:0;max-width:100%;overflow-x:clip}
.adm{min-height:100vh;color:${ADM.text};font-family:'Plus Jakarta Sans','Noto Sans JP',system-ui,sans-serif;font-size:14px}
.adm *{box-sizing:border-box}
.adm-side{position:fixed;inset:0 auto 0 0;width:280px;background:#fff;border-right:1px solid ${ADM.line};display:flex;flex-direction:column;z-index:50;transition:transform .2s}
.adm-brand{height:72px;display:flex;align-items:center;gap:10px;padding:0 24px;font-weight:800;font-size:18px;border-bottom:1px solid ${ADM.line}}
.adm-logo{width:32px;height:32px;border-radius:9px;background:${ADM.primary};color:#fff;display:grid;place-items:center;font-weight:800}
.adm-nav{padding:16px 12px;display:flex;flex-direction:column;gap:4px;flex:1;overflow-y:auto}
.adm-cap{font-size:11px;font-weight:700;color:${ADM.sub};letter-spacing:.08em;padding:8px 12px 4px}
.adm-item{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 12px;border-radius:10px;color:#4d595e;text-decoration:none;font-weight:600;border:0;background:none;width:100%;font-size:14px;cursor:pointer;text-align:left}
.adm-item:hover{background:${ADM.bg}}
.adm-item.on{background:${ADM.primaryLight};color:${ADM.primaryDark}}
.adm-top{position:sticky;top:0;z-index:30;height:72px;background:rgba(255,255,255,.9);backdrop-filter:blur(8px);border-bottom:1px solid ${ADM.line};display:flex;align-items:center;gap:12px;padding:0 24px;padding-top:env(safe-area-inset-top)}
.adm-main{margin-left:280px}
.adm-body{padding:24px;max-width:1280px;margin:0 auto}
.adm-burger{display:none;width:44px;height:44px;border-radius:10px;border:1px solid ${ADM.line};background:#fff;cursor:pointer;place-items:center;color:#4d595e}
.adm-scrim{display:none}
.adm-card{background:${ADM.card};border:1px solid ${ADM.line};border-radius:16px;box-shadow:0 1px 2px rgba(17,20,23,.04)}
.adm-btn{min-height:40px;padding:0 16px;border-radius:10px;border:1px solid ${ADM.line};background:#fff;color:#262d30;font-weight:600;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;text-decoration:none;font-family:inherit}
.adm-btn:hover{background:${ADM.bg}}
.adm-btn.pri{background:${ADM.primary};border-color:${ADM.primary};color:#fff}
.adm-btn.pri:hover{background:${ADM.primaryDark}}
.adm-btn.dng{color:${ADM.danger}}
.adm-btn:disabled{opacity:.45;cursor:not-allowed}
.adm-in{height:42px;padding:0 12px;border-radius:10px;border:1px solid ${ADM.line};background:#fff;color:${ADM.text};font-size:14px;font-family:inherit;width:100%}
.adm-in:focus{outline:2px solid ${ADM.primary}33;border-color:${ADM.primary}}
.adm-h2{font-size:17px;font-weight:800;margin:0}
.adm-table{width:100%;border-collapse:collapse;min-width:720px}
.adm-table th{text-align:left;font-size:12px;color:${ADM.sub};font-weight:700;padding:12px 16px;background:${ADM.bg};border-bottom:1px solid ${ADM.line};white-space:nowrap}
.adm-table td{padding:14px 16px;border-bottom:1px solid #edf2f5}
.adm-table tr:hover td{background:#fbfdfe}
.adm-chip{display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;white-space:nowrap}
.adm-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px}
@media (max-width:900px){
 .adm-side{transform:translateX(-100%)}
 .adm-side.open{transform:none;box-shadow:0 0 40px rgba(0,0,0,.2)}
 .adm-main{margin-left:0}
 .adm-burger{display:grid}
 .adm-scrim.open{display:block;position:fixed;inset:0;background:rgba(17,20,23,.4);z-index:40}
 .adm-top{padding-left:12px;padding-right:12px}
 .adm-body{padding:16px 12px 40px}
}
`;

export default function AdminLayout({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useRouter();
  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/admin/login";
  };
  return (
    <>
      <Head>
        <title>{`${title} | 管理画面`}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex" />
        <meta name="theme-color" content="#ffffff" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
        <style>{CSS}</style>
      </Head>
      <div className="adm">
        <aside className={`adm-side${open ? " open" : ""}`} aria-label="メニュー">
          <div className="adm-brand"><span className="adm-logo">AI</span>オリシャン管理</div>
          <nav className="adm-nav">
            <div className="adm-cap">MENU</div>
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={`adm-item${pathname === n.href.split("#")[0] && (n.href === "/admin" ? pathname === "/admin" : true) && !n.href.includes("#") ? " on" : ""}`} onClick={() => setOpen(false)}>
                <Icon name={n.icon} />{n.label}
              </Link>
            ))}
            <div style={{ flex: 1 }} />
            <button className="adm-item" onClick={logout}><Icon name="logout" />ログアウト</button>
          </nav>
        </aside>
        <div className={`adm-scrim${open ? " open" : ""}`} onClick={() => setOpen(false)} />
        <div className="adm-main">
          <header className="adm-top">
            <button className="adm-burger" aria-label="メニューを開く" onClick={() => setOpen(true)}><Icon name="menu" /></button>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, flex: 1 }}>{title}</h1>
            {actions}
          </header>
          <div className="adm-body">{children}</div>
        </div>
      </div>
    </>
  );
}
