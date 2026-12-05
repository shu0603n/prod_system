import { useEffect, useState } from "react";

const card: React.CSSProperties = { background: "#fff", border: "1px solid #dbe6eb", borderRadius: 12 };
type Agg = { calls: number; fails: number; tokens: number; input: number; output: number; images: number };
type Ai = { forecast: { progress: number; monthUsd: number }; price: { inputPerM: number; outputPerM: number; usdJpy: number }; estimate: { todayUsd: number; monthUsd: number; totalUsd: number }; actual: { usd: number; days: { day: string; usd: number }[] } | null; actualError: string; actualConfigured: boolean; today: Agg; month: Agg; total: { calls: number; tokens: number; input: number; output: number }; byKind: (Agg & { kind: string; label: string })[]; days: { day: string; calls: number; tokens: number }[] };


type Period = "day" | "week" | "month" | "year";
type Pt = { key: string; calls: number; tokens: number; fails: number; yen: number };
const PERIODS: [Period, string][] = [["day", "日別"], ["week", "週別"], ["month", "月別"], ["year", "年別"]];
const labelOf = (p: Period, k: string) => (p === "year" ? k.slice(0, 4) + "年" : p === "month" ? `${Number(k.slice(5, 7))}月` : `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}`);
const titleOf = (p: Period, k: string) => (p === "year" ? `${k.slice(0, 4)}年` : p === "month" ? `${k.slice(0, 4)}年${Number(k.slice(5, 7))}月` : p === "week" ? `${k.slice(0, 4)}年${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}の週` : `${k.slice(0, 4)}/${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))}`);

/** 日別・週別・月別・年別の利用推移グラフ（回数／トークンを切り替え） */
function UsageChart() {
  const [period, setPeriod] = useState<Period>("day");
  const [metric, setMetric] = useState<"calls" | "tokens" | "yen">("calls");
  const [pts, setPts] = useState<Pt[] | null | "error">(null);
  const [prog, setProg] = useState(1); // いまの区切りの進み具合（見込みの計算用）
  useEffect(() => {
    setPts(null);
    void fetch(`/api/admin/ai-usage?period=${period}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((j: { series: Pt[]; progress: number }) => { setPts(j.series); setProg(j.progress); }).catch(() => setPts("error"));
  }, [period]);
  const n = (v: number) => v.toLocaleString("ja-JP");
  const tab = (on: boolean): React.CSSProperties => ({ border: "1px solid " + (on ? "#3385f0" : "#dbe6eb"), background: on ? "#3385f0" : "#fff", color: on ? "#fff" : "#4d595e", borderRadius: 999, padding: "4px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer" });
  const list = Array.isArray(pts) ? pts : [];
  // いまの区切り（最後の棒）は途中なので、これまでのペースが続いた場合の見込みを出す
  const last = list.length ? list[list.length - 1] : null;
  const proj = last && prog < 1 ? last[metric] / prog : 0;
  const max = Math.max(1, ...list.map((d) => d[metric]), proj);
  const total = list.reduce((t, d) => t + d[metric], 0);
  const W = 640, H = 170, L = 44, B = 26, T = 8, bw = list.length ? (W - L) / list.length : 0;
  const step = Math.ceil(list.length / (period === "day" ? 10 : 12));
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div role="tablist" aria-label="集計期間" style={{ display: "flex", gap: 6 }}>
          {PERIODS.map(([k, l]) => <button key={k} role="tab" aria-selected={period === k} style={tab(period === k)} onClick={() => setPeriod(k)}>{l}</button>)}
        </div>
        <div role="tablist" aria-label="表示する値" style={{ display: "flex", gap: 6 }}>
          <button role="tab" aria-selected={metric === "calls"} style={tab(metric === "calls")} onClick={() => setMetric("calls")}>利用回数</button>
          <button role="tab" aria-selected={metric === "tokens"} style={tab(metric === "tokens")} onClick={() => setMetric("tokens")}>トークン</button>
          <button role="tab" aria-selected={metric === "yen"} style={tab(metric === "yen")} onClick={() => setMetric("yen")}>概算金額</button>
        </div>
      </div>
      {pts === null ? <p style={{ color: "#77878f", fontSize: 13 }}>読み込み中…</p> : pts === "error" ? <p style={{ color: "#77878f", fontSize: 13 }}>グラフを読み込めません。</p> : (
        <>
          <div style={{ fontSize: 12, color: "#77878f", margin: "8px 0 2px" }}>{PERIODS.find(([k]) => k === period)?.[1]}の{metric === "calls" ? "利用回数" : metric === "tokens" ? "使用トークン" : "概算金額"}（表示期間の合計 {metric === "yen" ? "約¥" : ""}{n(total)}{metric === "calls" ? "回" : ""}）</div>
          {proj > 0 && <div style={{ fontSize: 11, color: "#3385f0", marginBottom: 2 }}>点線の枠＝いまの期間の見込み（これまでのペースが続いた場合：{metric === "yen" ? "約¥" : ""}{n(Math.round(proj))}{metric === "calls" ? "回" : ""}）</div>}
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", maxHeight: 200 }} role="img" aria-label="AI利用の推移">
            {[0, 0.5, 1].map((f) => {
              const y = T + (H - T - B) * (1 - f);
              return <g key={f}><line x1={L} x2={W} y1={y} y2={y} stroke="#eef2f5" /><text x={L - 6} y={y + 4} fontSize="11" fill="#77878f" textAnchor="end">{n(Math.round(max * f))}</text></g>;
            })}
            {list.map((d, i) => {
              const h = (H - T - B) * (d[metric] / max);
              const isLast = i === list.length - 1 && proj > 0;
              const ph = isLast ? (H - T - B) * (proj / max) : 0;
              const x = L + i * bw;
              return (
                <g key={d.key}>
                  {isLast && <rect x={x + bw * 0.15} y={H - B - ph} width={bw * 0.7} height={ph} rx={2} fill="#eaf2fe" stroke="#3385f0" strokeDasharray="4 3"><title>{`見込み: ${metric === "yen" ? "約¥" : ""}${n(Math.round(proj))}${metric === "calls" ? "回" : ""}（これまでのペースが続いた場合）`}</title></rect>}
                  <rect x={x + bw * 0.15} y={H - B - Math.max(h, d[metric] ? 1 : 0)} width={bw * 0.7} height={Math.max(h, d[metric] ? 1 : 0)} rx={2} fill={d[metric] ? "#3385f0" : "#e6edf1"}>
                    <title>{`${titleOf(period, d.key)}: ${n(d.calls)}回 ／ ${n(d.tokens)}トークン ／ 約¥${n(d.yen)} ／ 失敗 ${n(d.fails)}回`}</title>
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

function AdminKeyForm({ configured, error }: { configured: boolean; error: string }) {
  const [v, setV] = useState("");
  const [msg, setMsg] = useState("");
  const save = async (val: string) => {
    const r = await fetch("/api/admin/ai-usage", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ adminKey: val }) });
    if (r.ok) location.reload();
    else setMsg(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "保存できませんでした");
  };
  return (
    <div style={{ marginTop: 8, border: "1px solid #f1d9a8", background: "#fffaf0", borderRadius: 10, padding: "8px 10px", fontSize: 12, lineHeight: 1.6 }}>
      <div><b>{configured ? "実際の額を取得できません" : "実際の額を表示するには、OpenAIの管理用キーを登録してください"}</b>{error ? `（${error}）` : ""}</div>
      <div style={{ color: "#77878f" }}>OpenAI管理画面の「Admin keys」で作成した sk-admin-… のキーです（通常のAPIキーでは取得できません）。登録するとDBに保存されます。</div>
      <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
        <input type="password" autoComplete="off" value={v} onChange={(e) => setV(e.target.value)} placeholder="sk-admin-…" style={{ flex: "1 1 220px", height: 32, padding: "0 8px", border: "1px solid #cdd8de", borderRadius: 8, fontSize: 13 }} />
        <button disabled={!v} onClick={() => void save(v)} style={{ height: 32, padding: "0 14px", borderRadius: 8, border: 0, background: v ? "#1a2b33" : "#cdd8de", color: "#fff", fontWeight: 700, cursor: v ? "pointer" : "default" }}>登録</button>
        {configured && <button onClick={() => void save("")} style={{ height: 32, padding: "0 12px", borderRadius: 8, border: "1px solid #cdd8de", background: "#fff", cursor: "pointer" }}>削除</button>}
      </div>
      {msg && <div style={{ color: "#c62d33", marginTop: 4 }}>{msg}</div>}
    </div>
  );
}

export default function AiUsagePanel() {
  const [ai, setAi] = useState<Ai | null | "error">(null);
  useEffect(() => {
    void fetch("/api/admin/ai-usage").then((r) => (r.ok ? r.json() : Promise.reject())).then(setAi).catch(() => setAi("error"));
  }, []);
  return (
<section style={{ ...card, padding: 14 }} aria-labelledby="aiuse">
        <h2 id="aiuse" className="adm-h2">AIの利用状況</h2>
        {ai === null ? <p style={{ color: "#77878f", fontSize: 13 }}>読み込み中…</p> : ai === "error" ? <p style={{ color: "#77878f", fontSize: 13 }}>AIの利用記録を読み込めません（データベース未接続、またはマイグレーション前）。</p> : (() => {
          const n = (v: number) => v.toLocaleString("ja-JP");
          const jpy = (u: number) => "約¥" + Math.round(u * ai.price.usdJpy).toLocaleString("ja-JP");
          const usd = (u: number) => "$" + u.toFixed(2);
          const per = (u: number, c: number) => (c > 0 ? "約¥" + ((u * ai.price.usdJpy) / c).toFixed(1) : "-"); // 1回あたりの金額（円）
          const tiles = [
            { l: "今日", v: `${n(ai.today.calls)}回`, s: `${n(ai.today.tokens)} トークン` },
            { l: "今月", v: `${n(ai.month.calls)}回`, s: `失敗 ${n(ai.month.fails)} ／ 画像 ${n(ai.month.images)}枚` },
            { l: "今月のトークン", v: n(ai.month.tokens), s: `入力 ${n(ai.month.input)} ／ 出力 ${n(ai.month.output)}` },
            { l: "累計", v: `${n(ai.total.calls)}回`, s: `${n(ai.total.tokens)} トークン` },
            { l: "今日の概算", v: jpy(ai.estimate.todayUsd), s: usd(ai.estimate.todayUsd), tone: true },
            { l: "今月の概算", v: jpy(ai.estimate.monthUsd), s: usd(ai.estimate.monthUsd), tone: true },
            { l: "累計の概算", v: jpy(ai.estimate.totalUsd), s: usd(ai.estimate.totalUsd), tone: true },
            { l: "今月の見込み（平均から）", v: jpy(ai.forecast.monthUsd), s: `これまでの平均ペース ×${Math.round(1 / ai.forecast.progress * 10) / 10}`, tone: true, tip: "今月これまでの概算を、経過した割合で割って月末までの合計を見込んだ金額です" },
            { l: "1回あたり（今日）", v: per(ai.estimate.todayUsd, ai.today.calls), s: `概算 ÷ ${n(ai.today.calls)}回`, tone: true },
            { l: "1回あたり（今月）", v: per(ai.estimate.monthUsd, ai.month.calls), s: `概算 ÷ ${n(ai.month.calls)}回`, tone: true },
            { l: "1回あたり（累計）", v: per(ai.estimate.totalUsd, ai.total.calls), s: `概算 ÷ ${n(ai.total.calls)}回`, tone: true },
            { l: "1回あたり（今月・実際）", v: ai.actual ? per(ai.actual.usd, ai.month.calls) : "-", s: ai.actual ? `実際の額 ÷ ${n(ai.month.calls)}回` : "管理用キー未設定", tone: true, warn: !ai.actual },
            { l: "今月の実際の額", v: ai.actual ? jpy(ai.actual.usd) : "-", s: ai.actual ? usd(ai.actual.usd) : ai.actualConfigured ? (ai.actualError || "取得できません") : "管理用キー未設定", tone: true, warn: !ai.actual, tip: "OpenAIの請求ベースの実際の利用額を表示するには、環境変数 OPENAI_ADMIN_KEY（OpenAIの管理用APIキー。OpenAI管理画面の Admin keys で作成）をAmplifyに設定して再デプロイしてください。" },
          ];
          const kmax = Math.max(1, ...ai.byKind.map((k) => k.calls));
          return (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(128px,1fr))", gap: 8, marginTop: 8 }}>
                {tiles.map((t) => (
                  <div key={t.l} title={t.tip} style={{ border: "1px solid #e6edf1", borderRadius: 10, padding: "7px 10px", background: t.tone ? "#f9fbfc" : "#fff" }}>
                    <div style={{ fontSize: 11, color: "#77878f" }}>{t.l}</div>
                    <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.3 }}>{t.v}</div>
                    <div style={{ fontSize: 10.5, color: t.warn ? "#d98a00" : "#77878f", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.s}{t.tip ? " ⓘ" : ""}</div>
                  </div>
                ))}
              </div>
              {!ai.actual && <AdminKeyForm configured={ai.actualConfigured} error={ai.actualError} />}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(340px,100%),1fr))", gap: 16, marginTop: 10, alignItems: "start" }}>
                <UsageChart />
                <div style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>今月の種類別（回数）</div>
                  {ai.byKind.length === 0 && <div style={{ fontSize: 12, color: "#77878f" }}>今月の利用はまだありません</div>}
                  <div style={{ display: "grid", gap: 7 }}>
                    {ai.byKind.map((k) => (
                      <div key={k.kind} title={`${k.label}: ${n(k.calls)}回 ／ 失敗 ${n(k.fails)}回 ／ ${n(k.tokens)}トークン`}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}><span>{k.label}</span><span><b>{n(k.calls)}</b>回{k.calls > 0 ? <span style={{ color: "#77878f" }}>（1回 約¥{(((k.input * ai.price.inputPerM + k.output * ai.price.outputPerM) / 1e6 * ai.price.usdJpy) / k.calls).toFixed(1)}）</span> : null}{k.fails ? <span style={{ color: "#c62d33" }}>（失敗 {n(k.fails)}）</span> : null}</span></div>
                        <div style={{ height: 8, background: "#eef2f5", borderRadius: 4, overflow: "hidden", marginTop: 2 }}><div style={{ width: `${(k.calls / kmax) * 100}%`, height: "100%", background: "#3385f0", borderRadius: 4 }} /></div>
                      </div>
                    ))}
                  </div>
                  <p style={{ margin: "10px 0 0", fontSize: 10.5, color: "#77878f", lineHeight: 1.6 }}>概算は 記録トークン × 単価（入力 ${ai.price.inputPerM}／出力 ${ai.price.outputPerM}／100万トークン、$1={ai.price.usdJpy}円）の目安で、実際の請求とは差が出ます。</p>
                </div>
              </div>
            </>
          );
        })()}
      </section>
  );
}
