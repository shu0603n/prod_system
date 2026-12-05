import { useCallback, useEffect, useState } from "react";
import { ORDER_OPTIONS } from "../../lib/adminOrders";
import Link from "next/link";
import AdminLayout, { IconSvg } from "../../components/admin/AdminLayout";
import CustomerDialog, { emptyCustomer, type CustomerInput } from "../../components/admin/CustomerDialog";

export type CustomerRow = CustomerInput & { id: number; orderCount: number; lastOrderDate: string };

/** 顧客管理: 管理者が手動で登録した顧客（アカウント）の一覧。注文（注文者は自由入力）はあとから紐づける */
export default function Customers() {
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "ng">("loading");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [dlg, setDlg] = useState<{ id: number | null; v: CustomerInput } | null>(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/customers").catch(() => null);
    if (r?.ok) { setRows(((await r.json()) as { customers: CustomerRow[] }).customers); setState("ok"); } else setState("ng");
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (v: CustomerInput): Promise<string | null> => {
    const r = await fetch("/api/admin/customers", { method: dlg?.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(dlg?.id ? { id: dlg.id } : {}), ...v }) });
    if (!r.ok) return ((await r.json().catch(() => ({}))) as { error?: string }).error ?? "保存できませんでした";
    setDlg(null); await load(); return null;
  };
  const del = async (c: CustomerRow) => {
    if (!window.confirm(`顧客「${c.name}」を削除しますか？（紐づいた注文は残り、紐づけだけ外れます）`)) return;
    const r = await fetch(`/api/admin/customers?id=${c.id}`, { method: "DELETE" });
    setMsg(r.ok ? "" : "削除できませんでした"); await load();
  };

  const COLS = [
    { key: "name", label: "アカウント名" }, { key: "storeName", label: "店名" }, { key: "tel", label: "TEL" },
    { key: "media", label: "媒体", select: true }, { key: "orderCount", label: "注文回数", num: true }, { key: "lastOrderDate", label: "最終注文日" },
  ] as const;
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [showFilter, setShowFilter] = useState(true);
  const [per, setPer] = useState(20);
  const get = (c: CustomerRow, k: string) => String((c as unknown as Record<string, unknown>)[k] ?? "");
  const kw = q.trim().toLowerCase();
  const filtered = rows.filter((c) =>
    (!kw || [c.name, c.storeName, c.tel].some((s) => s.toLowerCase().includes(kw))) &&
    COLS.every((col) => {
      const f = (filters[col.key] ?? "").trim().toLowerCase();
      if (!f) return true;
      const x = get(c, col.key).toLowerCase();
      return "select" in col ? x === f : x.includes(f);
    }),
  );
  const list = sort
    ? [...filtered].sort((a, b) => {
        const x = get(a, sort.key), y = get(b, sort.key);
        return (sort.key === "orderCount" ? Number(x) - Number(y) : x.localeCompare(y, "ja")) * sort.dir;
      })
    : filtered;
  useEffect(() => setPage(1), [filters, sort, per]);
  const toggleSort = (key: string) => setSort((p) => (!p || p.key !== key ? { key, dir: 1 } : p.dir === 1 ? { key, dir: -1 } : null));
  const activeFilters = Object.values(filters).filter((x) => x.trim()).length;
  const pages = Math.max(1, Math.ceil(list.length / per));
  const cur = Math.min(page, pages);
  const shown = list.slice((cur - 1) * per, cur * per);

  return (
    <AdminLayout title="顧客管理" crumb="顧客管理" actions={<><button className="adm-btn" onClick={load}>再取得</button><button className="adm-btn pri" onClick={() => setDlg({ id: null, v: emptyCustomer })}>追加</button></>}>
      {(msg || state === "ng") && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16, background: "#fdeceb", color: "#c62d33" }}>{msg || "データベースに接続できません"}</div>}
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 16, flexWrap: "wrap" }}>
        <input className="adm-in" style={{ maxWidth: 280, background: "#eaf0f3", border: 0 }} aria-label="顧客を検索" placeholder="アカウント名・店名・TELで検索" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <button className={`adm-btn sm${showFilter ? " pri" : ""}`} onClick={() => setShowFilter((x) => !x)}>絞り込み{activeFilters ? `（${activeFilters}）` : ""}</button>
        {(activeFilters > 0 || sort) && <button className="adm-btn sm" onClick={() => { setFilters({}); setSort(null); }}>条件をクリア</button>}
        <span style={{ fontWeight: 700, color: "#4d595e" }}>{list.length}件</span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="adm-table">
          <thead>
            <tr>
              {COLS.map((c) => {
                const on = sort?.key === c.key;
                return (
                  <th key={c.key} scope="col" aria-sort={on ? (sort!.dir === 1 ? "ascending" : "descending") : "none"}>
                    <button type="button" onClick={() => toggleSort(c.key)} title="クリックで並び替え" style={{ background: "none", border: 0, padding: 0, font: "inherit", fontWeight: "inherit", color: on ? "#3385f0" : "inherit", cursor: "pointer", whiteSpace: "nowrap" }}>
                      {c.label}<span aria-hidden style={{ marginLeft: 4, fontSize: 10, opacity: on ? 1 : 0.35 }}>{on ? (sort!.dir === 1 ? "▲" : "▼") : "⇅"}</span>
                    </button>
                  </th>
                );
              })}
              <th />
            </tr>
            {showFilter && (
              <tr>
                {COLS.map((c) => {
                  const common = { "aria-label": `${c.label}で絞り込み`, value: filters[c.key] ?? "", style: { height: 32, minWidth: 80, width: "100%", padding: "0 6px", border: "1px solid #c3d3db", borderRadius: 6, fontSize: 12, background: "#fff", fontWeight: 400 } as React.CSSProperties };
                  const setF = (x: string) => setFilters((p) => ({ ...p, [c.key]: x }));
                  return (
                    <th key={c.key} style={{ padding: "4px 8px", background: "#f7fafc" }}>
                      {"select" in c ? <select {...common} onChange={(e) => setF(e.target.value)}><option value="">すべて</option>{ORDER_OPTIONS.media.map((m) => <option key={m} value={m}>{m}</option>)}</select> : <input {...common} placeholder="絞り込み" onChange={(e) => setF(e.target.value)} />}
                    </th>
                  );
                })}
                <th style={{ background: "#f7fafc" }} />
              </tr>
            )}
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.id}>
                <td style={{ fontWeight: 700 }}><Link href={`/admin/customers/${c.id}`} style={{ color: "inherit" }}>{c.name}</Link></td>
                <td>{c.storeName || "-"}</td>
                <td style={{ whiteSpace: "nowrap" }}>{c.tel || "-"}</td>
                <td>{c.media ? <span className="adm-chip" style={{ background: "#eaf3fd", color: "#3385f0" }}>{c.media}</span> : "-"}</td>
                <td style={{ fontWeight: 700, color: "#3385f0" }}>{c.orderCount}回</td>
                <td style={{ whiteSpace: "nowrap" }}>{c.lastOrderDate || "-"}</td>
                <td>
                  <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                    <button className="adm-btn ico" aria-label="編集" title="編集" onClick={() => setDlg({ id: c.id, v: { name: c.name, storeName: c.storeName, tel: c.tel, postalCode: c.postalCode, address: c.address, media: c.media, note: c.note } })}><IconSvg kind="edit" /></button>
                    <button className="adm-btn ico dng" aria-label="削除" title="削除" onClick={() => del(c)}><IconSvg kind="del" /></button>
                  </div>
                </td>
              </tr>
            ))}
            {state === "ok" && shown.length === 0 && <tr><td colSpan={7} style={{ padding: 32, textAlign: "center", color: "#77878f" }}>顧客がいません（右上の「追加」から登録できます）</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 16, padding: "12px 16px", background: "#f7fafc", borderRadius: 12, fontSize: 13 }}>
        <span>{list.length === 0 ? "0件" : `${(cur - 1) * per + 1}–${Math.min(cur * per, list.length)} / ${list.length}件`}</span>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>表示件数
          <select value={per} onChange={(e) => setPer(Number(e.target.value))} style={{ height: 32, border: "1px solid #c3d3db", borderRadius: 6, background: "#fff" }}>{[20, 50, 100].map((n) => <option key={n} value={n}>{n}件</option>)}</select>
        </label>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button className="adm-btn sm" disabled={cur <= 1} onClick={() => setPage(1)} aria-label="最初のページ">«</button>
          <button className="adm-btn sm" disabled={cur <= 1} onClick={() => setPage(cur - 1)} aria-label="前のページ">＜</button>
          <span style={{ minWidth: 48, textAlign: "center", fontWeight: 700 }}>{cur} / {pages}</span>
          <button className="adm-btn sm" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="次のページ">＞</button>
          <button className="adm-btn sm" disabled={cur >= pages} onClick={() => setPage(pages)} aria-label="最後のページ">»</button>
        </div>
      </div>
      {dlg && <CustomerDialog title={dlg.id ? "顧客を編集" : "顧客を追加"} initial={dlg.v} onSave={save} onClose={() => setDlg(null)} />}
    </AdminLayout>
  );
}
