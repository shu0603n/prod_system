import { useCallback, useEffect, useState } from "react";
import Head from "next/head";
import Link from "next/link";

type U = { id: number; username: string; email: string | null; createdAt: string; lastLoginAt: string | null };

const GOLD = "#e8c36a";
const field: React.CSSProperties = { height: 44, padding: "0 12px", borderRadius: 8, border: "1px solid #3a3a40", background: "#151518", color: "#f4efe4", fontSize: 15, boxSizing: "border-box" };
const btn: React.CSSProperties = { minHeight: 44, padding: "0 14px", borderRadius: 8, border: "1px solid #3a3a40", background: "none", color: "#d7d1c6", cursor: "pointer", fontSize: 13 };

export default function AdminUsers() {
  const [users, setUsers] = useState<U[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/users");
    const j = (await r.json().catch(() => ({}))) as { users?: U[]; me?: string | null; error?: string };
    if (r.ok) {
      setUsers(j.users ?? []);
      setMe(j.me ?? null);
    } else {
      setMsg(j.error ?? "読み込みに失敗しました");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const call = async (method: string, url: string, body?: unknown, ok = "完了しました") => {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    setMsg(r.ok ? ok : j.error ?? "失敗しました");
    if (r.ok) await load();
    return r.ok;
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await call("POST", "/api/admin/users", { username, password }, "アカウントを追加しました")) {
      setUsername("");
      setPassword("");
    }
  };
  const changeEmail = async (u: U) => {
    const em = window.prompt(`${u.username} のメールアドレス（パスワード再設定メールの送信先。空で削除）`, u.email ?? "");
    if (em !== null) await call("PUT", "/api/admin/users", { id: u.id, email: em }, "メールアドレスを保存しました");
  };
  const changePw = async (u: U) => {
    const pw = window.prompt(`${u.username} の新しいパスワード（10文字以上）`);
    if (pw) await call("PUT", "/api/admin/users", { id: u.id, password: pw }, "パスワードを変更しました");
  };
  const del = async (u: U) => {
    if (window.confirm(`${u.username} を削除しますか？`)) await call("DELETE", `/api/admin/users?id=${u.id}`, undefined, "削除しました");
  };

  return (
    <>
      <Head>
        <title>管理者アカウント</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex" />
      </Head>
      <div style={{ minHeight: "100vh", background: "#0d0d0f", color: "#f4efe4", padding: 16, fontFamily: "'Noto Sans JP', system-ui, sans-serif" }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <Link href="/admin" style={{ color: GOLD, fontSize: 13 }}>← 管理画面へ戻る</Link>
          <h1 style={{ fontSize: 20, margin: "12px 0" }}>管理者アカウント</h1>
          {msg && <p role="status" style={{ color: GOLD, fontSize: 13 }}>{msg}</p>}

          <div style={{ background: "#16161a", border: "1px solid #2a2a2f", borderRadius: 12, padding: 12 }}>
            {users.length === 0 && <p style={{ fontSize: 13, color: "#9a958a" }}>DBのアカウントはまだありません（環境変数の ADMIN_USER でログイン中）。下のフォームから追加できます。</p>}
            {users.map((u) => (
              <div key={u.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderBottom: "1px solid #232328" }}>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <b>{u.username}</b> {u.username === me && <span style={{ color: GOLD, fontSize: 11 }}>（ログイン中）</span>}
                  <div style={{ fontSize: 11, color: "#9a958a" }}>メール: {u.email ?? (u.username.includes("@") ? `${u.username}（IDを使用）` : "未設定")}</div>
                  <div style={{ fontSize: 11, color: "#9a958a" }}>最終ログイン: {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString("ja-JP") : "—"}</div>
                </div>
                <button style={btn} onClick={() => changeEmail(u)}>メール設定</button>
                <button style={btn} onClick={() => changePw(u)}>パスワード変更</button>
                <button style={{ ...btn, opacity: u.username === me ? 0.4 : 1 }} disabled={u.username === me} onClick={() => del(u)}>削除</button>
              </div>
            ))}
          </div>

          <form onSubmit={add} style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input style={{ ...field, flex: 1, minWidth: 140 }} placeholder="ID（英数字）" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
            <input style={{ ...field, flex: 1, minWidth: 140 }} type="password" placeholder="パスワード（10文字以上）" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            <button type="submit" style={{ ...btn, background: GOLD, color: "#1a1a1a", border: "none", fontWeight: 700 }}>追加</button>
          </form>
        </div>
      </div>
    </>
  );
}
