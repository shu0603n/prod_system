import { useEffect, useState } from "react";

const card: React.CSSProperties = { background: "#fff", border: "1px solid #dbe6eb", borderRadius: 12 };
type Agg = { calls: number; fails: number; tokens: number; input: number; output: number; images: number };
type Ai = { price: { inputPerM: number; outputPerM: number; usdJpy: number }; estimate: { todayUsd: number; monthUsd: number; totalUsd: number }; actual: { usd: number; days: { day: string; usd: number }[] } | null; actualError: string; actualConfigured: boolean; today: Agg; month: Agg; total: { calls: number; tokens: number; input: number; output: number }; byKind: (Agg & { kind: string; label: string })[]; days: { day: string; calls: number; tokens: number }[] };


type Period = "day" | "week" | "month" | "year";
type Pt = { key: string; calls: number; tokens: number; fails: number };
const PERIODS: [Period, string][] = [["day", "日別"], ["week", "週別"], ["month", "月別"], ["year", "年別"]];
const labelOf = (p: Period, k: string) => (p === "year" ? k.slice(0, 4) + "年" : p === "month" ? `${Number(k.slice(5, 7))}月` : `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}`);
const titleOf = (p: Period, k: string) => (p === "year" ? `${k.slice(0, 4)}年` : p === "month" ? `${k.slice(0, 4)}年${Number(k.slice(5, 7))}月` : p === "week" ? `${k.slice(0, 4)}年${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}の週` : `${k.slice(0, 4)}/${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}`);

/** 日別・週別・月別・年別の利用推移グラフ（回数／トークンを切り替え） */
function UsageChart() {
  const [period, setPeriod] = useState<Period>("day");
  const [metric, setMetric] = useState<"calls" | "tokens">("calls");
  const [pts, setPts] = useState<Pt[] | null | "error">(null);
  useEffect(() => {
    setPts(null);
    void fetch(`/api/admin/ai-usage?period=${period}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((j: { series: Pt[] }) => setPts(j.series)).catch(() => setPts("error"));
  }, [period]);
  const n = (v: number) => v.toLocaleString("ja-JP");
  const tab = (on: boolean): React.CSSProperties => ({ border: "1px solid " + (on ? "#3385f0" : "#dbe6eb"), background: on ? "#3385f0" : "#fff", color: on ? "#fff" : "#4d595e", borderRadius: 999, padding: "4px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer" });
  const list = Array.isArray(pts) ? pts : [];
  const max = Math.max(1, ...list.map((d) => d[metric]));
  const total = list.reduce((t, d) => t + d[metric], 0);
  const W = 640, H = 200, L = 44, B = 26, T = 8, bw = list.length ? (W - L) / list.length : 0;
  const step = Math.ceil(list.length / (period === "day" ? 10 : 12));
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div role="tablist" aria-label="集計期間" style={{ display: "flex", gap: 6 }}>
          {PERIODS.map(([k, l]) => <button key={k} role="tab" aria-selected={period === k} style={tab(period === k)} onClick={() => setPeriod(k)}>{l}</button>)}
        </div>
        <div role="tablist" aria-label="表示する値" style={{ display: "flex", gap: 6 }}>
          <button role="tab" aria-selected={metric === "calls"} style={tab(metric === "calls")} onClick={() => setMetric("calls")}>利用回数</button>
          <button role="tab" aria-selected={metric === "tokens"} style={tab(metric === "tokens")} onClick={() => setMetric("tokens")}>トークン</button>
        </div>
      </div>
      {pts === null ? <p style={{ color: "#77878f", fontSize: 13 }}>読み込み中…</p> : pts === "error" ? <p style={{ color: "#77878f", fontSize: 13 }}>グラフを読み込めません。</p> : (
        <>
          <div style={{ fontSize: 12, color: "#77878f", margin: "8px 0 2px" }}>{PERIODS.find(([k]) => k === period)?.[1]}の{metric === "calls" ? "利用回数" : "使用トークン"}（表示期間の合計 {n(total)}{metric === "calls" ? "回" : ""}）</div>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", maxHeight: 260 }} role="img" aria-label={`AI${metric === "calls" ? "利用回数" : "使用トークン"}の推移`}>
            {[0, 0.5, 1].map((f) => {
              const y = T + (H - T - B) * (1 - f);
              return <g key={f}><line x1={L} x2={W} y1={y} y2={y} stroke="#eef2f5" /><text x={L - 6} y={y + 4} fontSize="11" fill="#77878f" textAnchor="end">{n(Math.round(max * f))}</text></g>;
            })}
            {list.map((d, i) => {
              const h = (H - T - B) * (d[metric] / max);
              const x = L + i * bw;
              return (
                <g key={d.key}>
                  <rect x={x + bw * 0.15} y={H - B - Math.max(h, d[metric] ? 1 : 0)} width={bw * 0.7} height={Math.max(h, d[metric] ? 1 : 0)} rx={2} fill={d[metric] ? "#3385f0" : "#e6edf1"}>
                    <title>{`${titleOf(period, d.key)}: ${n(d.calls)}回 ／ ${n(d.tokens)}トークン ／ 失敗 ${n(d.fails)}回`}</title>
                  </rect>
                  {i % step === 0 || i === list.length - 1 ? <text x={x + bw / 2} y={H - 8} fontSize="11" fill="#77878f" textAnchor="middle">{labelOf(period, d.key)}</text> : null}
                </g>
              );
            })}
          </svg>
        </>
      )}
    </div>
  );
}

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
              </div>
              <UsageChart />
            </>
          );
        })()}
      </section>
  );
}
