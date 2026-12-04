import { useEffect, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";

const GOLD = "#e8c36a";

export default function AdminLogin() {
  const router = useRouter();
  const [user, setUser] = useState(process.env.NEXT_PUBLIC_ADMIN_PREFILL_USER ?? "");
  const [password, setPassword] = useState(process.env.NEXT_PUBLIC_ADMIN_PREFILL_PASSWORD ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(true);

  // 保存済みのIDがあれば入れておく（パスワードはブラウザのパスワード管理に任せる）
  useEffect(() => {
    const saved = localStorage.getItem("admin_login_id");
    if (saved) setUser(saved);
    else if (localStorage.getItem("admin_login_remember") === "0") setRemember(false);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user, password }) });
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

  const field: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, height: 46, padding: "0 12px", borderRadius: 8, border: "1px solid #3a3a40", background: "#151518", color: "#f4efe4", fontSize: 15 };

  return (
    <>
      <Head>
        <title>管理者ログイン</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex" />
      </Head>
      <div style={{ minHeight: "100vh", background: "#0d0d0f", color: "#f4efe4", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, fontFamily: "'Noto Sans JP', system-ui, sans-serif" }}>
        <form onSubmit={submit} style={{ width: "100%", maxWidth: 380, background: "#16161a", border: "1px solid #2a2a2f", borderRadius: 12, padding: 24 }}>
          <h1 style={{ margin: "0 0 16px", fontSize: 20 }}>管理者ログイン</h1>
          <label htmlFor="u" style={{ fontSize: 13 }}>ID
            <input id="u" autoComplete="username" value={user} onChange={(e) => setUser(e.target.value)} style={field} />
          </label>
          <label htmlFor="p" style={{ fontSize: 13, display: "block", marginTop: 12 }}>パスワード
            <input id="p" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={field} />
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 14, fontSize: 13, cursor: "pointer", minHeight: 32 }}>
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} style={{ width: 18, height: 18, accentColor: GOLD }} />
            ログイン情報を保存する
          </label>
          {error && <p role="alert" style={{ color: "#ff7a7a", fontSize: 13, margin: "12px 0 0" }}>{error}</p>}
          <button type="submit" disabled={busy || !user || !password} style={{ width: "100%", height: 48, marginTop: 18, border: 0, borderRadius: 999, background: "linear-gradient(180deg,#f3d68a,#b8862e)", color: "#1a1205", fontWeight: 900, fontSize: 15, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>
            {busy ? "確認中…" : "ログイン"}
          </button>
          <p style={{ textAlign: "center", margin: "14px 0 0", fontSize: 13 }}><a href="/admin/forgot" style={{ color: GOLD }}>パスワードをお忘れの方</a></p>
          <p style={{ fontSize: 11, color: "#a9a39a", margin: "14px 0 0" }}>
            <span style={{ color: GOLD }}>※</span> 現在は仮運用のため ID / パスワードを入力済みです（そのままログインを押してください）。
          </p>
        </form>
      </div>
    </>
  );
}
