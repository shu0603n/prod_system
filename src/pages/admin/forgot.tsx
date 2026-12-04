import { useState } from "react";
import Head from "next/head";
import Link from "next/link";

export default function Forgot() {
  const [id, setId] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(""); setMsg("");
    const r = await fetch("/api/admin/forgot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    const j = (await r.json().catch(() => ({}))) as { message?: string; error?: string };
    if (r.ok) setMsg(j.message ?? "送信しました"); else setErr(j.error ?? "送信できませんでした");
    setBusy(false);
  };
  const field: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, height: 46, padding: "0 12px", borderRadius: 8, border: "1px solid #3a3a40", background: "#151518", color: "#f4efe4", fontSize: 15 };
  return (
    <>
      <Head><title>パスワード再設定</title><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /><meta name="robots" content="noindex" /></Head>
      <div style={{ minHeight: "100vh", background: "#0d0d0f", color: "#f4efe4", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, fontFamily: "'Noto Sans JP', system-ui, sans-serif" }}>
        <form onSubmit={submit} style={{ width: "100%", maxWidth: 380, background: "#16161a", border: "1px solid #2a2a2f", borderRadius: 12, padding: 24 }}>
          <h1 style={{ margin: "0 0 12px", fontSize: 20 }}>パスワード再設定</h1>
          <p style={{ fontSize: 12, color: "#a9a39a", margin: "0 0 12px" }}>IDまたは登録メールアドレスを入力すると、再設定用のリンクをメールで送ります。</p>
          <input aria-label="IDまたはメールアドレス" autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} style={field} />
          {msg && <p role="status" style={{ color: "#6fe3a1", fontSize: 13 }}>{msg}</p>}
          {err && <p role="alert" style={{ color: "#ff7a7a", fontSize: 13 }}>{err}</p>}
          <button type="submit" disabled={busy || !id} style={{ width: "100%", height: 48, marginTop: 16, border: 0, borderRadius: 999, background: "linear-gradient(180deg,#f3d68a,#b8862e)", color: "#1a1205", fontWeight: 900, fontSize: 15, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>{busy ? "送信中…" : "メールを送る"}</button>
          <p style={{ textAlign: "center", marginTop: 14, fontSize: 13 }}><Link href="/admin/login" style={{ color: "#e8c36a" }}>ログインに戻る</Link></p>
        </form>
      </div>
    </>
  );
}
