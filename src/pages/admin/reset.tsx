import { useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";

export default function Reset() {
  const router = useRouter();
  const token = typeof router.query.token === "string" ? router.query.token : "";
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/admin/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password: pw }) });
    if (r.ok) setDone(true); else setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "設定できませんでした");
    setBusy(false);
  };
  const field: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, height: 46, padding: "0 12px", borderRadius: 8, border: "1px solid #3a3a40", background: "#151518", color: "#f4efe4", fontSize: 15 };
  return (
    <>
      <Head><title>新しいパスワードの設定</title><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /><meta name="robots" content="noindex" /></Head>
      <div style={{ minHeight: "100vh", background: "#0d0d0f", color: "#f4efe4", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, fontFamily: "'Noto Sans JP', system-ui, sans-serif" }}>
        <form onSubmit={submit} style={{ width: "100%", maxWidth: 380, background: "#16161a", border: "1px solid #2a2a2f", borderRadius: 12, padding: 24 }}>
          <h1 style={{ margin: "0 0 12px", fontSize: 20 }}>新しいパスワードの設定</h1>
          {done ? (
            <p style={{ fontSize: 14 }}>パスワードを変更しました。<Link href="/admin/login" style={{ color: "#e8c36a" }}>ログインへ</Link></p>
          ) : (
            <>
              <input type="password" aria-label="新しいパスワード" autoComplete="new-password" placeholder="10文字以上" value={pw} onChange={(e) => setPw(e.target.value)} style={field} />
              {err && <p role="alert" style={{ color: "#ff7a7a", fontSize: 13 }}>{err}</p>}
              <button type="submit" disabled={busy || !token || pw.length < 10} style={{ width: "100%", height: 48, marginTop: 16, border: 0, borderRadius: 999, background: "linear-gradient(180deg,#f3d68a,#b8862e)", color: "#1a1205", fontWeight: 900, fontSize: 15, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>{busy ? "設定中…" : "パスワードを設定する"}</button>
            </>
          )}
        </form>
      </div>
    </>
  );
}
