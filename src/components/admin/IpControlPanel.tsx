import { useCallback, useEffect, useState } from "react";

const card: React.CSSProperties = { background: "#fff", border: "1px solid #dbe6eb", borderRadius: 12, padding: 20 };
type Rule = { id: number; ip: string; kind: "ALLOW" | "BLOCK"; note: string | null; auto: boolean; expiresAt: string | null; createdAt: string };
type Settings = { enabled: boolean; max: number; windowMin: number; blockMin: number };
type Data = { names: Record<string, string>; settings: Settings; rules: Rule[]; top: { ip: string; calls: number; last: string | null }[] };
const fmt = (s: string | null) => (s ? new Date(s).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "-");
const input: React.CSSProperties = { height: 36, border: "1px solid #cfdbe1", borderRadius: 8, padding: "0 10px", fontSize: 13, boxSizing: "border-box" };

/** AIへのアクセス制限（大量アクセスの自動ブロック設定／IPの許可リスト・ブロックリスト）。システム管理に表示 */
export default function IpControlPanel() {
  const [d, setD] = useState<Data | null | "error">(null);
  const [msg, setMsg] = useState("");
  const [set, setSet] = useState<Settings | null>(null);
  const [ip, setIp] = useState("");
  const [kind, setKind] = useState<"ALLOW" | "BLOCK">("BLOCK");
  const [note, setNote] = useState("");
  const [minutes, setMinutes] = useState("");
  const [editIp, setEditIp] = useState<string | null>(null); // 名前を編集中のIP
  const [nameDraft, setNameDraft] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/ip-rules");
      if (!r.ok) throw new Error();
      const j = (await r.json()) as Data;
      setD(j);
      setSet(j.settings);
    } catch { setD("error"); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const flash = (t: string) => { setMsg(t); window.setTimeout(() => setMsg(""), 4000); };
  const call = async (method: string, url: string, body?: unknown) => {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok) { flash(j.error ?? "失敗しました"); return false; }
    return true;
  };
  const add = async (i: string, k: "ALLOW" | "BLOCK", n = "", m = "") => {
    if (await call("POST", "/api/admin/ip-rules", { ip: i, kind: k, note: n, minutes: Number(m) || 0 })) { flash(k === "ALLOW" ? "許可リストに追加しました" : "ブロックリストに追加しました"); setIp(""); setNote(""); setMinutes(""); await load(); }
  };
  const del = async (id: number) => { if (await call("DELETE", `/api/admin/ip-rules?id=${id}`)) { flash("削除しました"); await load(); } };
  const saveName = async (ipAddr: string) => {
    if (await call("PATCH", "/api/admin/ip-rules", { ip: ipAddr, name: nameDraft })) { setEditIp(null); flash("名前を保存しました"); await load(); }
  };
  /** IPの名前（クリックで編集）。名前がなければ「名前を付ける」を表示 */
  const nameCell = (ipAddr: string) => {
    const nm = d && d !== "error" ? d.names?.[ipAddr] : "";
    if (editIp === ipAddr)
      return (
        <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
          <input autoFocus value={nameDraft} maxLength={60} onChange={(e) => setNameDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void saveName(ipAddr); if (e.key === "Escape") setEditIp(null); }} placeholder="例: 本社 / ○○さん" style={{ ...input, height: 30, width: 150 }} aria-label="名前" />
          <button className="adm-btn sm pri" onClick={() => void saveName(ipAddr)}>保存</button>
          <button className="adm-btn sm" onClick={() => setEditIp(null)}>×</button>
        </span>
      );
    return (
      <button type="button" onClick={() => { setEditIp(ipAddr); setNameDraft(nm ?? ""); }} title="クリックして名前を編集" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit", color: nm ? "#1b2124" : "#3385f0", fontWeight: nm ? 700 : 400, textAlign: "left" }}>{nm || "＋ 名前を付ける"}</button>
    );
  };
  const save = async () => { if (set && (await call("PUT", "/api/admin/ip-rules", set))) { flash("設定を保存しました"); await load(); } };

  const now = Date.now();
  const rules = d && d !== "error" ? d.rules : [];
  const live = (r: Rule) => !r.expiresAt || new Date(r.expiresAt).getTime() > now;
  const table = (k: "ALLOW" | "BLOCK") => {
    const rows = rules.filter((r) => r.kind === k);
    return (
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr style={{ color: "#77878f", textAlign: "left" }}><th style={{ padding: "4px 6px" }}>IPアドレス</th><th style={{ padding: "4px 6px" }}>名前</th><th style={{ padding: "4px 6px" }}>メモ</th><th style={{ padding: "4px 6px" }}>期限</th><th /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} style={{ padding: 8, color: "#77878f" }}>登録はありません</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} style={{ borderTop: "1px solid #eef2f5", opacity: live(r) ? 1 : 0.5 }}>
                <td style={{ padding: 6, fontFamily: "monospace" }}>{r.ip}{r.auto && <span style={{ marginLeft: 6, fontSize: 11, background: "#fff1e3", color: "#c76a00", padding: "1px 8px", borderRadius: 999, fontFamily: "inherit" }}>自動</span>}</td>
                <td style={{ padding: 6 }}>{nameCell(r.ip)}</td>
                <td style={{ padding: 6 }}>{r.note ?? ""}</td>
                <td style={{ padding: 6, whiteSpace: "nowrap" }}>{r.expiresAt ? (live(r) ? `${fmt(r.expiresAt)} まで` : "期限切れ") : "無期限"}</td>
                <td style={{ padding: 6, textAlign: "right" }}><button className="adm-btn sm" onClick={() => void del(r.id)}>{k === "BLOCK" ? "解除" : "削除"}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };
  return (
    <section style={card} aria-labelledby="ipc">
      <h2 id="ipc" className="adm-h2">AIへのアクセス制限（IP）</h2>
      {d === null ? <p style={{ color: "#77878f", fontSize: 13 }}>読み込み中…</p> : d === "error" || !set ? <p style={{ color: "#77878f", fontSize: 13 }}>読み込めません（データベース未接続、またはマイグレーション前）。</p> : (
        <>
          <div style={{ border: "1px solid #e6edf1", borderRadius: 12, padding: 14, marginTop: 8 }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>大量アクセスの自動ブロック</div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginBottom: 10 }}>
              <input type="checkbox" checked={set.enabled} onChange={(e) => setSet({ ...set, enabled: e.target.checked })} /> 有効にする
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 13 }}>
              同じIPから
              <input type="number" min={1} value={set.windowMin} onChange={(e) => setSet({ ...set, windowMin: Number(e.target.value) })} style={{ ...input, width: 70 }} aria-label="対象の分数" />分間に
              <input type="number" min={1} value={set.max} onChange={(e) => setSet({ ...set, max: Number(e.target.value) })} style={{ ...input, width: 80 }} aria-label="回数" />回以上のAI利用があったら、
              <input type="number" min={0} value={set.blockMin} onChange={(e) => setSet({ ...set, blockMin: Number(e.target.value) })} style={{ ...input, width: 90 }} aria-label="ブロック時間（分）" />分間ブロックする（0＝解除するまで）
            </div>
            <p style={{ margin: "8px 0 0", fontSize: 11, color: "#77878f", lineHeight: 1.6 }}>写真の背景除去・背景の合成・文字入れの利用回数で数えます。許可リストのIPは対象外です。ブロックされたIPには、画面にエラーが表示されます。</p>
            <button className="adm-btn" style={{ marginTop: 10 }} onClick={() => void save()}>設定を保存</button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(360px,100%),1fr))", gap: 20, marginTop: 16 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, color: "#c62d33" }}>ブロックリスト</div>
              {table("BLOCK")}
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, color: "#12803c" }}>許可リスト（制限の対象外）</div>
              {table("ALLOW")}
            </div>
          </div>

          <div style={{ border: "1px solid #e6edf1", borderRadius: 12, padding: 14, marginTop: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>IPアドレスを追加</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="例: 203.0.113.5 / 203.0.113.0/24" style={{ ...input, width: 240 }} aria-label="IPアドレス" />
              <select value={kind} onChange={(e) => setKind(e.target.value as "ALLOW" | "BLOCK")} style={input} aria-label="種類">
                <option value="BLOCK">ブロックする</option>
                <option value="ALLOW">許可する</option>
              </select>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="メモ（任意）" style={{ ...input, width: 160 }} aria-label="メモ" />
              <input type="number" min={0} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="期限（分・空=無期限）" style={{ ...input, width: 170 }} aria-label="期限（分）" />
              <button className="adm-btn" onClick={() => void add(ip.trim(), kind, note, minutes)} disabled={!ip.trim()}>追加</button>
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>直近24時間のアクセスが多いIP</div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr style={{ color: "#77878f", textAlign: "left" }}><th style={{ padding: "4px 6px" }}>IPアドレス</th><th style={{ padding: "4px 6px" }}>名前</th><th style={{ padding: "4px 6px" }}>回数</th><th style={{ padding: "4px 6px" }}>最終アクセス</th><th style={{ padding: "4px 6px" }}>状態</th><th /></tr></thead>
                <tbody>
                  {d.top.length === 0 && <tr><td colSpan={6} style={{ padding: 8, color: "#77878f" }}>記録はまだありません</td></tr>}
                  {d.top.map((t) => {
                    const st = t.ip ? rules.find((r) => live(r) && r.ip === t.ip)?.kind : undefined;
                    return (
                      <tr key={t.ip} style={{ borderTop: "1px solid #eef2f5" }}>
                        <td style={{ padding: 6, fontFamily: "monospace" }}>{t.ip}</td>
                        <td style={{ padding: 6 }}>{t.ip ? nameCell(t.ip) : "-"}</td>
                        <td style={{ padding: 6 }}>{t.calls.toLocaleString("ja-JP")}</td>
                        <td style={{ padding: 6, whiteSpace: "nowrap" }}>{fmt(t.last)}</td>
                        <td style={{ padding: 6 }}>{st === "BLOCK" ? <span style={{ color: "#c62d33", fontWeight: 700 }}>ブロック中</span> : st === "ALLOW" ? <span style={{ color: "#12803c", fontWeight: 700 }}>許可</span> : "-"}</td>
                        <td style={{ padding: 6, textAlign: "right", whiteSpace: "nowrap" }}>
                          {t.ip && !st && <><button className="adm-btn sm" onClick={() => void add(t.ip as string, "BLOCK", "アクセス履歴から追加")}>ブロック</button>{" "}<button className="adm-btn sm" onClick={() => void add(t.ip as string, "ALLOW", "アクセス履歴から追加")}>許可</button></>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {msg && <p role="status" style={{ margin: "10px 0 0", fontSize: 13, color: "#2b71cc", fontWeight: 700 }}>{msg}</p>}
    </section>
  );
}
