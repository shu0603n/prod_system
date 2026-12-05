import { useCallback, useEffect, useState } from "react";
import AdminLayout from "../../components/admin/AdminLayout";
import AiUsagePanel from "../../components/admin/AiUsagePanel";
import IpControlPanel from "../../components/admin/IpControlPanel";
import AiPromptPanel from "../../components/admin/AiPromptPanel";
import { useMe } from "../../lib/useMe";

type Job = { id: string; status: string; commitId: string; message: string; startedAt: string | null; endedAt: string | null };
const card: React.CSSProperties = { background: "#fff", border: "1px solid #dbe6eb", borderRadius: 12, padding: 14 };
const STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  SUCCEED: { label: "成功", bg: "#e6f6ec", fg: "#12803c" },
  FAILED: { label: "失敗", bg: "#fdeceb", fg: "#c62d33" },
  RUNNING: { label: "実行中", bg: "#eaf3fd", fg: "#2b71cc" },
  PENDING: { label: "待機中", bg: "#fff1e3", fg: "#c76a00" },
  PROVISIONING: { label: "準備中", bg: "#eaf3fd", fg: "#2b71cc" },
  CANCELLING: { label: "中止中", bg: "#eef2f5", fg: "#4d595e" },
  CANCELLED: { label: "中止", bg: "#eef2f5", fg: "#4d595e" },
};
const fmt = (s: string | null) => (s ? new Date(s).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "-");
const dur = (a: string | null, b: string | null) => {
  if (!a || !b) return "-";
  const s = Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 1000));
  return `${Math.floor(s / 60)}分${String(s % 60).padStart(2, "0")}秒`;
};

/** システム管理（管理者権限のみ）: ビルド状況 + AIの利用状況 */
export default function SystemPage() {
  const { me: role, loaded } = useMe();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [err, setErr] = useState("");
  const [meta, setMeta] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/build-status");
      const j = (await r.json().catch(() => ({}))) as { jobs?: Job[]; error?: string; appId?: string; branch?: string };
      if (!r.ok) { setErr(j.error ?? "取得に失敗しました"); setJobs([]); return; }
      setErr(""); setJobs(j.jobs ?? []); setMeta(`${j.appId} / ${j.branch}`);
    } catch { setErr("通信に失敗しました"); setJobs([]); }
  }, []);
  useEffect(() => { if (loaded && role.admin) void load(); }, [loaded, role.admin, load]);
  // 実行中・待機中があるときは自動更新
  useEffect(() => {
    if (!jobs?.some((j) => j.status === "RUNNING" || j.status === "PENDING" || j.status === "PROVISIONING")) return;
    const t = window.setTimeout(() => void load(), 15000);
    return () => window.clearTimeout(t);
  }, [jobs, load]);

  if (loaded && !role.admin) return <AdminLayout title="システム管理" crumb="システム管理"><p>このページは、管理者権限のあるアカウントだけが見られます。</p></AdminLayout>;
  const latest = jobs?.[0];
  return (
    <AdminLayout title="システム管理" crumb="システム管理" actions={<span className="adm-chip" style={{ background: "#fff1e3", color: "#c76a00" }}>管理者のみ</span>}>
      <section style={card} aria-labelledby="build">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <h2 id="build" className="adm-h2">ビルド状況{meta && <span style={{ fontSize: 12, fontWeight: 500, color: "#77878f", marginLeft: 8 }}>{meta}</span>}</h2>
          <button className="adm-btn sm" onClick={() => void load()}>更新</button>
        </div>
        {jobs === null ? <p style={{ color: "#77878f", fontSize: 13 }}>読み込み中…</p> : err ? <p style={{ color: "#c62d33", fontSize: 13, lineHeight: 1.7 }}>{err}</p> : (
          <>
            {latest && (
              <p style={{ margin: "4px 0 8px", fontSize: 13, fontWeight: 700, color: STATUS[latest.status]?.fg }}>最新のビルド: {STATUS[latest.status]?.label ?? latest.status}（#{latest.id} {latest.commitId}）</p>
            )}
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr style={{ color: "#77878f", textAlign: "left" }}><th style={{ padding: "4px 6px" }}>#</th><th style={{ padding: "4px 6px" }}>状態</th><th style={{ padding: "4px 6px" }}>コミット</th><th style={{ padding: "4px 6px" }}>内容</th><th style={{ padding: "4px 6px" }}>開始</th><th style={{ padding: "4px 6px" }}>所要</th></tr></thead>
                <tbody>
                  {jobs.slice(0, 5).map((j) => {
                    const s = STATUS[j.status] ?? { label: j.status, bg: "#eef2f5", fg: "#4d595e" };
                    return (
                      <tr key={j.id} style={{ borderTop: "1px solid #eef2f5" }}>
                        <td style={{ padding: "3px 6px" }}>{j.id}</td>
                        <td style={{ padding: "3px 6px" }}><span style={{ background: s.bg, color: s.fg, fontWeight: 700, fontSize: 12, padding: "2px 10px", borderRadius: 999, whiteSpace: "nowrap" }}>{s.label}</span></td>
                        <td style={{ padding: 6, fontFamily: "monospace" }}>{j.commitId}</td>
                        <td style={{ padding: "3px 6px" }}>{j.message}</td>
                        <td style={{ padding: 6, whiteSpace: "nowrap" }}>{fmt(j.startedAt)}</td>
                        <td style={{ padding: 6, whiteSpace: "nowrap" }}>{dur(j.startedAt, j.endedAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
      <div style={{ marginTop: 12 }}><AiUsagePanel /></div>
      <div style={{ marginTop: 12 }}><AiPromptPanel /></div>
      <div style={{ marginTop: 12 }}><IpControlPanel /></div>
    </AdminLayout>
  );
}
