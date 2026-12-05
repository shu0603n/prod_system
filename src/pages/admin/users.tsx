import { useCallback, useEffect, useState } from "react";
import AdminLayout, { IconSvg } from "../../components/admin/AdminLayout";

type U = { id: number; username: string; email: string | null; createdAt: string; lastLoginAt: string | null; isAdmin?: boolean; root?: boolean };

export default function AdminUsers() {
  const [users, setUsers] = useState<U[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [isRoot, setIsRoot] = useState(false);
  const [msg, setMsg] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/users");
    const j = (await r.json().catch(() => ({}))) as { users?: U[]; me?: string | null; role?: { root: boolean }; error?: string };
    if (r.ok) {
      setUsers(j.users ?? []);
      setMe(j.me ?? null);
      setIsRoot(!!j.role?.root);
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
    <AdminLayout title="アカウント管理" crumb="アカウント管理">
      {msg && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16, color: "#2b71cc", background: "#eaf3fd", fontSize: 13 }}>{msg}</div>}
      <div className="adm-card" style={{ maxWidth: 760 }}>
        <div style={{ padding: 16, borderBottom: "1px solid #dbe6eb" }}>
          <h2 className="adm-h2">管理者アカウント</h2>
          <div style={{ fontSize: 12, color: "#77878f", marginTop: 2 }}>{users.length}件</div>
        </div>
        {users.length === 0 && <p style={{ fontSize: 13, color: "#77878f", padding: "0 16px" }}>DBのアカウントはまだありません（環境変数の ADMIN_USER でログイン中）。下のフォームから追加できます。</p>}
        {users.map((u) => (
          <div key={u.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "12px 16px", borderBottom: "1px solid #edf2f5" }}>
            <div style={{ flex: 1, minWidth: 160 }}>
              <b>{u.username}</b> {u.username === me && <span className="adm-chip" style={{ background: "#eaf3fd", color: "#1c4984", marginLeft: 6 }}>ログイン中</span>}
              <div style={{ fontSize: 11, color: "#77878f", marginTop: 2 }}>最終ログイン: {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString("ja-JP") : "—"}</div>
            </div>
            <label title={u.root ? "admin アカウントは常に管理者です" : isRoot ? "管理者権限（パラメータ設定など）" : "管理者権限を変更できるのは admin アカウントだけです"} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: u.isAdmin ? "#1c4984" : "#77878f" }}>
              <input type="checkbox" checked={!!u.isAdmin} disabled={!isRoot || !!u.root} onChange={(e) => call("PUT", "/api/admin/users", { id: u.id, isAdmin: e.target.checked }, e.target.checked ? "管理者権限を付与しました" : "管理者権限を外しました")} />管理者
            </label>
            <button className="adm-btn" onClick={() => changePw(u)}>パスワード変更</button>
            <button className="adm-btn ico dng" aria-label="削除" title="削除" disabled={u.username === me} onClick={() => del(u)}><IconSvg kind="del" /></button>
          </div>
        ))}
        <form onSubmit={add} style={{ padding: 16, display: "flex", gap: 8, flexWrap: "wrap", background: "#f7fafc", borderRadius: "0 0 16px 16px" }}>
          <input className="adm-in" style={{ flex: 1, minWidth: 140 }} placeholder="ID（英数字）" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
          <input className="adm-in" style={{ flex: 1, minWidth: 140 }} type="password" placeholder="パスワード（10文字以上）" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          <button type="submit" className="adm-btn pri">追加</button>
        </form>
      </div>
    </AdminLayout>
  );
}
