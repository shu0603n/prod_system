import { useEffect, useState } from "react";
import Link from "next/link";
import AuthLayout from "../../components/admin/AuthLayout";
import { useRouter } from "next/router";

export default function AdminLogin() {
  const router = useRouter();
  const [user, setUser] = useState(process.env.NEXT_PUBLIC_ADMIN_PREFILL_USER ?? "");
  const [password, setPassword] = useState(process.env.NEXT_PUBLIC_ADMIN_PREFILL_PASSWORD ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(true);
  const [show, setShow] = useState(false);

  // 保存済みのIDがあれば入れておく（パスワードはブラウザのパスワード管理に任せる）
  useEffect(() => {
    const saved = localStorage.getItem("admin_login_id");
    if (saved) setUser(saved);
    else if (localStorage.getItem("admin_login_remember") === "0") setRemember(false);
    // 有効なログインが残っていれば、そのまま管理画面へ（自動ログイン）
    void fetch("/api/admin/me", { credentials: "same-origin" }).then((r) => {
      if (!r.ok) return;
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.replace(next && next.startsWith("/admin") ? next : "/admin");
    }).catch(() => undefined);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user, password, remember }) });
    if (r.ok) {
      if (remember) { localStorage.setItem("admin_login_id", user); localStorage.removeItem("admin_login_remember"); }
      else { localStorage.removeItem("admin_login_id"); localStorage.setItem("admin_login_remember", "0"); }
      const next = typeof router.query.next === "string" && router.query.next.startsWith("/admin") ? router.query.next : "/admin";
      // 通常のページ移動にして、ブラウザの「パスワードを保存」が出るようにする
      window.location.assign(next);
    } else {
      setError(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "ログインに失敗しました");
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="ログイン">
      <form onSubmit={submit}>
        <label className="auth-field">
          <span>ログインID *</span>
          <input id="u" aria-label="ID" autoComplete="username" value={user} onChange={(e) => setUser(e.target.value)} />
        </label>
        <label className="auth-field">
          <span>パスワード *</span>
          <input id="p" aria-label="パスワード" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="auth-eye" aria-label={show ? "パスワードを隠す" : "パスワードを表示"} onClick={() => setShow((v) => !v)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{!show && <path d="M3 3l18 18" />}
            </svg>
          </button>
        </label>
        <label className="auth-check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          ログイン情報を保存する
        </label>
        {error && <p role="alert" className="auth-err">{error}</p>}
        <button type="submit" className="auth-btn" disabled={busy || !user || !password}>{busy ? "確認中…" : "ログイン"}</button>
        <p className="auth-sub"><Link href="/admin/forgot">パスワードをお忘れの方</Link></p>
      </form>
    </AuthLayout>
  );
}
