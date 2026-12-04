import type { ReactNode } from "react";
import Head from "next/head";
import { Brand } from "./AdminLayout";

/** ログイン系の共通レイアウト（prod_crm と同じ: 左にイラスト、右にフォーム）。MUI は使わず素の CSS */

const CSS = `
html,body{background:#fff;margin:0;max-width:100%;overflow-x:clip}
.auth{min-height:100vh;display:grid;grid-template-columns:1fr 1fr;font-family:'Plus Jakarta Sans','Noto Sans JP',system-ui,sans-serif;color:#1b2124;background:#fff}
.auth *{box-sizing:border-box}
.auth-art{position:relative;border-right:1px solid #dbe6eb;display:flex;align-items:center;justify-content:center;padding:96px 40px 40px;background:#fff}
.auth-brand{position:absolute;left:40px;top:36px;display:flex;align-items:center;gap:10px;height:48px;font-weight:800;font-size:22px}
.adm-logo,.auth-logo{display:inline-grid;width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#3385f0,#7c5cfc);color:#fff;display:grid;place-items:center;font-weight:800;font-size:15px}
.auth-form{display:flex;align-items:center;justify-content:center;padding:32px 24px}
.auth-box{width:min(480px,100%)}
.auth-title{margin:0;font-size:32px;font-weight:700;padding-bottom:28px;border-bottom:1px solid #c3d3db}
.auth-field{display:block;margin-top:32px;position:relative;background:#e9f0f4;border-radius:8px;padding:8px 14px 6px}
.auth-field + .auth-field{margin-top:24px}
.auth-field span{display:block;font-size:12px;color:#4d595e}
.auth-field input{width:100%;border:0;background:none;outline:0;font:inherit;font-size:16px;color:#1b2124;padding:2px 36px 4px 0;height:30px}
.auth-field:focus-within{box-shadow:0 0 0 2px #3385f066}
.auth-eye{position:absolute;right:10px;top:50%;transform:translateY(-50%);border:0;background:none;cursor:pointer;color:#77878f;display:grid;place-items:center;width:32px;height:32px}
.auth-btn{width:100%;height:46px;margin-top:40px;border:0;border-radius:8px;background:#3385f0;color:#fff;font:inherit;font-weight:700;font-size:15px;cursor:pointer}
.auth-btn:hover{background:#2b71cc}
.auth-btn:disabled{opacity:.55;cursor:not-allowed}
.auth-sub{text-align:center;margin:22px 0 0;font-size:14px}
.auth-sub a{color:#3385f0;text-decoration:none}
.auth-err{color:#c62d33;font-size:13px;margin:14px 0 0}
.auth-ok{color:#126a3a;font-size:13px;margin:14px 0 0}
.auth-check{display:flex;align-items:center;gap:8px;margin-top:18px;font-size:14px;cursor:pointer;min-height:32px}
.auth-check input{width:18px;height:18px;accent-color:#3385f0}
@media (max-width:900px){
 .auth{grid-template-columns:1fr}
 .auth-art{display:none}
 .auth-form{align-items:flex-start;padding-top:72px}
 .auth-brand-m{display:flex !important}
 .auth-title{font-size:26px}
}
.auth-brand-m{display:none;align-items:center;gap:10px;font-weight:800;font-size:20px;margin-bottom:36px}
`;

/** 左側のイラスト（オリジナルのボトルのイラスト） */
function Art() {
  return (
    <svg viewBox="0 0 560 420" style={{ width: "min(560px,100%)" }} role="img" aria-label="シャンパンボトルのイラスト">
      <ellipse cx="280" cy="372" rx="230" ry="20" fill="#eaf3fd" />
      {/* 左のボトル */}
      <g transform="translate(120 60) rotate(-8 60 160)">
        <rect x="42" y="0" width="36" height="70" rx="10" fill="#bfe3cf" />
        <path d="M42 62 L78 62 L112 150 L112 300 Q112 318 94 318 L26 318 Q8 318 8 300 L8 150 Z" fill="#a1c7f8" />
        <rect x="8" y="168" width="104" height="90" fill="#c6ddfb" />
        <rect x="42" y="0" width="36" height="20" rx="6" fill="#3385f0" />
        <circle cx="60" cy="213" r="22" fill="#fff" opacity=".8" /><path d="M50 213h20M60 203v20" stroke="#3385f0" strokeWidth="3" strokeLinecap="round" />
      </g>
      {/* 中央のボトル */}
      <g transform="translate(236 20)">
        <rect x="42" y="0" width="36" height="76" rx="10" fill="#cdd9ff" />
        <path d="M42 68 L78 68 L116 160 L116 330 Q116 350 96 350 L24 350 Q4 350 4 330 L4 160 Z" fill="#7db1f5" />
        <rect x="4" y="180" width="112" height="100" fill="#a1c7f8" />
        <rect x="42" y="0" width="36" height="22" rx="6" fill="#245da8" />
        <circle cx="60" cy="230" r="26" fill="#fff" opacity=".85" /><path d="M48 230h24M60 218v24" stroke="#245da8" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      {/* 右のボトル */}
      <g transform="translate(372 70) rotate(9 60 160)">
        <rect x="42" y="0" width="36" height="70" rx="10" fill="#bfe3cf" />
        <path d="M42 62 L78 62 L112 150 L112 290 Q112 308 94 308 L26 308 Q8 308 8 290 L8 150 Z" fill="#8ed1b0" />
        <rect x="8" y="166" width="104" height="86" fill="#bfe3cf" />
        <rect x="42" y="0" width="36" height="20" rx="6" fill="#2fb36a" />
        <circle cx="60" cy="209" r="22" fill="#fff" opacity=".8" /><path d="M50 209h20M60 199v20" stroke="#2fb36a" strokeWidth="3" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export default function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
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
      <div className="auth">
        <div className="auth-art">
          <div className="auth-brand"><Brand height={48} /></div>
          <Art />
        </div>
        <main className="auth-form">
          <div className="auth-box">
            <div className="auth-brand-m"><Brand height={44} /></div>
            <h1 className="auth-title">{title}</h1>
            {children}
          </div>
        </main>
      </div>
    </>
  );
}
