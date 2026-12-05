import { useEffect, useState } from "react";

const card: React.CSSProperties = { background: "#fff", border: "1px solid #dbe6eb", borderRadius: 12 };
type Agg = { calls: number; fails: number; tokens: number; input: number; output: number; images: number };
type Ai = { price: { inputPerM: number; outputPerM: number; usdJpy: number }; estimate: { todayUsd: number; monthUsd: number; totalUsd: number }; actual: { usd: number; days: { day: string; usd: number }[] } | null; actualError: string; actualConfigured: boolean; today: Agg; month: Agg; total: { calls: number; tokens: number; input: number; output: number }; byKind: (Agg & { kind: string; label: string })[]; days: { day: string; calls: number; tokens: number }[] };

/** AIの利用状況（回数・トークン・概算／実際の利用額）。管理者メニューの「システム管理」に表示 */
export default function AiUsagePanel() {
  const [ai, setAi] = useState<Ai | null | "error">(null);
  useEffect(() => {
    void fetch("/api/admin/ai-usage").then((r) => (r.ok ? r.json() : Promise.reject())).then(setAi).catch(() => setAi("error"));
  }, []);
  return (
<section style={{ ...card, padding: 20 }} aria-labelledby="aiuse">
        <h2 id="aiuse" className="adm-h2">AIの利用状況</h2>
        {ai === null ? <p style={{ color: "#77878f", fontSize: 13 }}>読み込み中…</p> : ai === "error" ? <p style={{ color: "#77878f", fontSize: 13 }}>AIの利用記録を読み込めません（データベース未接続、またはマイグレーション前）。</p> : (() => {
          const n = (v: number) => v.toLocaleString("ja-JP");
          const max = Math.max(1, ...ai.days.map((d) => d.calls));
          const tiles = [
            { l: "今日のAI利用", v: `${n(ai.today.calls)}回`, s: `トークン ${n(ai.today.tokens)}` },
            { l: "今月のAI利用", v: `${n(ai.month.calls)}回`, s: `失敗 ${n(ai.month.fails)}回 ／ 画像 ${n(ai.month.images)}枚` },
            { l: "今月の使用トークン", v: n(ai.month.tokens), s: `入力 ${n(ai.month.input)} ／ 出力 ${n(ai.month.output)}` },
            { l: "累計", v: `${n(ai.total.calls)}回`, s: `トークン ${n(ai.total.tokens)}` },
          ];
          const jpy = (u: number) => "約¥" + Math.round(u * ai.price.usdJpy).toLocaleString("ja-JP");
          const usd = (u: number) => "$" + u.toFixed(2);
          const costs = [
            { l: "今日の概算", v: jpy(ai.estimate.todayUsd), s: usd(ai.estimate.todayUsd) },
            { l: "今月の概算", v: jpy(ai.estimate.monthUsd), s: usd(ai.estimate.monthUsd) },
            { l: "累計の概算", v: jpy(ai.estimate.totalUsd), s: usd(ai.estimate.totalUsd) },
            { l: "今月の実際の利用額（OpenAI）", v: ai.actual ? jpy(ai.actual.usd) : "-", s: ai.actual ? usd(ai.actual.usd) + "（請求ベース）" : ai.actualConfigured ? (ai.actualError || "取得できません") : "管理用キー未設定" },
          ];
          return (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginTop: 12 }}>
                {tiles.map((t) => (
                  <div key={t.l} style={{ border: "1px solid #e6edf1", borderRadius: 12, padding: "12px 14px" }}>
                    <div style={{ fontSize: 12, color: "#77878f" }}>{t.l}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>{t.v}</div>
                    <div style={{ fontSize: 11, color: "#77878f", marginTop: 2 }}>{t.s}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginTop: 12 }}>
                {costs.map((t) => (
                  <div key={t.l} style={{ border: "1px solid #e6edf1", borderRadius: 12, padding: "12px 14px", background: "#f9fbfc" }}>
                    <div style={{ fontSize: 12, color: "#77878f" }}>{t.l}</div>
                    <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>{t.v}</div>
                    <div style={{ fontSize: 11, color: t.s === "管理用キー未設定" ? "#d98a00" : "#77878f", marginTop: 2 }}>{t.s}</div>
                  </div>
                ))}
              </div>
              <p style={{ margin: "8px 0 0", fontSize: 11, color: "#77878f", lineHeight: 1.6 }}>概算は、記録したトークン数 × 単価（入力 ${ai.price.inputPerM}／出力 ${ai.price.outputPerM}／100万トークン、$1={ai.price.usdJpy}円）での目安で、実際の請求とは差が出ます。{!ai.actualConfigured && "実際の利用額を出すには、環境変数 OPENAI_ADMIN_KEY（OpenAIの管理用キー）を設定してください。"}</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(320px,100%),1fr))", gap: 20, marginTop: 16 }}>
                <div style={{ overflowX: "auto" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>今月の種類別</div>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead><tr style={{ color: "#77878f", textAlign: "right" }}><th style={{ textAlign: "left", padding: "4px 6px" }}>種類</th><th style={{ padding: "4px 6px" }}>回数</th><th style={{ padding: "4px 6px" }}>失敗</th><th style={{ padding: "4px 6px" }}>トークン</th></tr></thead>
                    <tbody>
                      {ai.byKind.length === 0 && <tr><td colSpan={4} style={{ padding: 8, color: "#77878f" }}>今月の利用はまだありません</td></tr>}
                      {ai.byKind.map((k) => (
                        <tr key={k.kind} style={{ borderTop: "1px solid #eef2f5", textAlign: "right" }}><td style={{ textAlign: "left", padding: "6px" }}>{k.label}</td><td style={{ padding: "6px" }}>{n(k.calls)}</td><td style={{ padding: "6px", color: k.fails ? "#c62d33" : undefined }}>{n(k.fails)}</td><td style={{ padding: "6px" }}>{n(k.tokens)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>直近30日の利用回数</div>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 90 }} role="img" aria-label="直近30日のAI利用回数">
                    {ai.days.map((d) => <div key={d.day} title={`${d.day}: ${d.calls}回 / ${n(d.tokens)}トークン`} style={{ flex: 1, minHeight: 2, height: `${Math.max(2, (d.calls / max) * 100)}%`, background: d.calls ? "#3385f0" : "#e6edf1", borderRadius: 2 }} />)}
                  </div>
                </div>
              </div>
            </>
          );
        })()}
      </section>
  );
}
