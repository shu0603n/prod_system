import { useEffect, useState } from "react";

const card: React.CSSProperties = { background: "#fff", border: "1px solid #dbe6eb", borderRadius: 12, padding: 14 };
const VARS = ["{{背景参考}}", "{{色味}}", "{{雰囲気}}", "{{イメージ}}", "{{文字}}", "{{方向性}}"];

/** 画像生成でAIに渡す基本指示の編集。システム管理に表示 */
export default function AiPromptPanel() {
  const [v, setV] = useState<string | null>(null);
  const [def, setDef] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    void fetch("/api/admin/ai-prompt").then((r) => (r.ok ? r.json() : Promise.reject())).then((j: { prompt: string; default: string }) => { setV(j.prompt); setDef(j.default); }).catch(() => setV(""));
  }, []);
  const save = async (val: string) => {
    const r = await fetch("/api/admin/ai-prompt", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: val }) });
    setMsg(r.ok ? "保存しました（約15秒で反映）" : ((await r.json().catch(() => ({}))) as { error?: string }).error ?? "保存できませんでした");
    if (r.ok) setV(val || def);
  };
  return (
    <section style={card} aria-labelledby="aiprm">
      <h2 id="aiprm" className="adm-h2">画像生成のAI指示</h2>
      <p style={{ margin: "4px 0 8px", fontSize: 12, color: "#77878f", lineHeight: 1.7 }}>お客様が「AIで画像を作成する」を押したとき、AIに1回だけ渡す基本の指示です（gpt-image-2.5-flare）。Geminiの設定などを貼って調整できます。1枚目＝ガイド画像、2枚目＝被写体の写真、3枚目＝背景の参考画像（選んだ場合）の順で送られます。下の差し込み項目は、お客様の入力に置き換わります（書かなくても末尾に自動で追加されます）。</p>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
        {VARS.map((t) => <button key={t} onClick={() => setV((x) => (x ?? "") + (x?.endsWith("\n") ? "" : "\n") + t)} style={{ border: "1px solid #cfdbe1", background: "#f6f9fa", borderRadius: 999, padding: "2px 10px", fontSize: 12, cursor: "pointer" }}>{t}</button>)}
      </div>
      {v === null ? <p style={{ fontSize: 13, color: "#77878f" }}>読み込み中…</p> : (
        <>
          <textarea value={v} onChange={(e) => setV(e.target.value)} rows={12} style={{ width: "100%", boxSizing: "border-box", border: "1px solid #cfdbe1", borderRadius: 8, padding: 10, fontSize: 13, lineHeight: 1.6, fontFamily: "inherit" }} />
          <div style={{ display: "flex", gap: 8, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button onClick={() => void save(v)} style={{ height: 34, padding: "0 18px", borderRadius: 8, border: 0, background: "#1a2b33", color: "#fff", fontWeight: 700, cursor: "pointer" }}>保存</button>
            <button onClick={() => { if (confirm("初期の指示に戻しますか？")) void save(""); }} style={{ height: 34, padding: "0 14px", borderRadius: 8, border: "1px solid #cfdbe1", background: "#fff", cursor: "pointer" }}>初期値に戻す</button>
            {msg && <span style={{ fontSize: 12, color: "#4d595e" }}>{msg}</span>}
          </div>
        </>
      )}
    </section>
  );
}
