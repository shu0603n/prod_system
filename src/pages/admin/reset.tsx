import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import AuthLayout from "../../components/admin/AuthLayout";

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
  return (
    <AuthLayout title="新しいパスワードの設定">
      {done ? (
        <p style={{ fontSize: 14, marginTop: 24 }}>パスワードを変更しました。<Link href="/admin/login" style={{ color: "#3385f0" }}>ログインへ</Link></p>
      ) : (
        <form onSubmit={submit}>
          <label className="auth-field" style={{ marginTop: 28 }}>
            <span>新しいパスワード（10文字以上） *</span>
            <input type="password" aria-label="新しいパスワード" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </label>
          {err && <p role="alert" className="auth-err">{err}</p>}
          <button type="submit" className="auth-btn" disabled={busy || !token || pw.length < 10}>{busy ? "設定中…" : "パスワードを設定する"}</button>
        </form>
      )}
    </AuthLayout>
  );
}
