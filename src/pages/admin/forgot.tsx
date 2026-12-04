import { useState } from "react";
import Link from "next/link";
import AuthLayout from "../../components/admin/AuthLayout";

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
  return (
    <AuthLayout title="パスワード再設定">
      <form onSubmit={submit}>
        <p style={{ fontSize: 13, color: "#77878f", margin: "20px 0 0" }}>IDまたは登録メールアドレスを入力すると、再設定用のリンクをメールで送ります。</p>
        <label className="auth-field" style={{ marginTop: 20 }}>
          <span>IDまたはメールアドレス *</span>
          <input aria-label="IDまたはメールアドレス" autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} />
        </label>
        {msg && <p role="status" className="auth-ok">{msg}</p>}
        {err && <p role="alert" className="auth-err">{err}</p>}
        <button type="submit" className="auth-btn" disabled={busy || !id}>{busy ? "送信中…" : "メールを送る"}</button>
        <p className="auth-sub"><Link href="/admin/login">ログインに戻る</Link></p>
      </form>
    </AuthLayout>
  );
}
