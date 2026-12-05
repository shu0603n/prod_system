import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import StepDialog, { STEPS, stepFor, type StepKey } from "../../components/admin/StepDialog";
import PaymentDialog from "../../components/admin/PaymentDialog";
import { DesignImage, GuideSwitch } from "../../components/admin/DesignImage";
import InvoiceDialog from "../../components/admin/InvoiceDialog";
import OrderDetailBody from "../../components/admin/OrderDetailBody";
import OrderForm, { emptyOrder, type OrderInput } from "../../components/admin/OrderForm";
import AdminLayout, { IconSvg, Portal } from "../../components/admin/AdminLayout";
import { ORDER_COLUMNS, ORDER_OPTIONS, STATUS_LIST, fetchOrders, statusOf, type AdminOrder } from "../../lib/adminOrders";
import { removeDesign } from "../../lib/savedDesigns";

const IMAGES = [
  ["photoOnly", "素材（オリジナル）", "jpg"],
  ["bgOnly", "素材（背景除去）", "png"],
  ["noText", "文字無し", "jpg"],
  ["withText", "文字あり", "jpg"],
] as const;

const ymOf = (o: AdminOrder) => (o.orderDate || o.createdAt).slice(0, 7);
const shiftMonth = (ym: string, d: number) => {
  const [y, m] = ym.split("-").map(Number);
  const t = new Date(y, m - 1 + d, 1);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}`;
};
const ymLabel = (ym: string) => `${ym.slice(0, 4)}年${Number(ym.slice(5))}月`;
const dash = <span style={{ color: "#9caeb8" }}>-</span>;

/** 備考: 1行に省略（…）して、マウスを乗せる／タップすると全文のカードを表示 */
function NoteCell({ text }: { text: string }) {
  const [pos, setPos] = useState<{ x: number; y: number; up: boolean } | null>(null);
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const up = r.bottom + 220 > window.innerHeight; // 下に入らなければ上に出す
    setPos({ x: Math.min(r.left, Math.max(8, window.innerWidth - 380)), y: up ? r.top - 8 : r.bottom + 8, up });
  };
  return (
    <>
      <span
        tabIndex={0}
        onMouseEnter={(e) => show(e.currentTarget)}
        onMouseLeave={() => setPos(null)}
        onFocus={(e) => show(e.currentTarget)}
        onBlur={() => setPos(null)}
        style={{ display: "inline-block", maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", verticalAlign: "bottom", cursor: "help", fontSize: "inherit", borderBottom: "1px dotted #9caeb8" }}
      >{text.replace(/\s*\n+\s*/g, " ")}</span>
      {pos && (
        <div role="tooltip" style={{ position: "fixed", left: pos.x, top: pos.y, transform: pos.up ? "translateY(-100%)" : undefined, zIndex: 400, width: 360, maxWidth: "calc(100vw - 16px)", pointerEvents: "none", background: "#fff", border: "1px solid #dbe6eb", borderRadius: 12, boxShadow: "0 12px 32px rgba(20,40,60,.18)", overflow: "hidden", animation: "noteIn .12s ease-out" }}>
          <style>{"@keyframes noteIn{from{opacity:0;transform:translateY(4px)}to{opacity:1}}"}</style>
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", background: "#f4f8fb", borderBottom: "1px solid #e6edf1", fontSize: 12, fontWeight: 700, color: "#4d595e" }}>
            <span aria-hidden style={{ width: 6, height: 14, borderRadius: 3, background: "#3385f0" }} />備考
          </div>
          <div style={{ padding: "12px 14px", fontSize: 13, lineHeight: 1.75, color: "#1b2124", whiteSpace: "pre-wrap", wordBreak: "break-word", maxHeight: 260, overflow: "hidden" }}>{text}</div>
        </div>
      )}
    </>
  );
}

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [source, setSource] = useState<"server" | "local">("server");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<string>("ALL");
  const [ym, setYm] = useState<string | null>(null); // null = 全て
  const [view, setView] = useState<AdminOrder | null>(null);
  const [msg, setMsg] = useState("");
  const [adding, setAdding] = useState(false);
  const [colDlg, setColDlg] = useState(false);
  // 表示しない列（全員共通の設定としてDBに保存。DBに繋がらないときはこの端末に保存）
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  useEffect(() => {
    void fetch("/api/admin/column-prefs").then((r) => (r.ok ? r.json() : Promise.reject())).then((j: { hidden: string[]; saved: boolean }) => {
      if (j.saved) setHidden(new Set(j.hidden));
      else { try { setHidden(new Set(JSON.parse(window.localStorage.getItem("orders-hidden-cols-v1") ?? "[]") as string[])); } catch { /* 既定 */ } }
    }).catch(() => { try { setHidden(new Set(JSON.parse(window.localStorage.getItem("orders-hidden-cols-v1") ?? "[]") as string[])); } catch { /* 既定 */ } });
  }, []);
  const saveHidden = (n: Set<string>) => {
    setHidden(n);
    try { window.localStorage.setItem("orders-hidden-cols-v1", JSON.stringify([...n])); } catch { /* 無視 */ }
    void fetch("/api/admin/column-prefs", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hidden: [...n] }) }).then((r) => { if (!r.ok) setMsg("列の設定をDBに保存できませんでした（この端末には保存しました）"); });
  };
  const cols = ORDER_COLUMNS.filter((c) => !hidden.has(c.key as string));
  const [detailId, setDetailId] = useState<string | number | null>(null); // 一覧から開く注文詳細モーダル
  const [guide, setGuide] = useState(false);
  const [inv, setInv] = useState<AdminOrder | null>(null);
  const [pay, setPay] = useState<AdminOrder | null>(null);
  const [stepDlg, setStepDlg] = useState<{ order: AdminOrder; step: StepKey } | null>(null);
  const q = String(router.query.q ?? "").toLowerCase();
  const qStatus = typeof router.query.status === "string" ? router.query.status : "";
  useEffect(() => { if (qStatus && STATUS_LIST.some((s) => s.key === qStatus)) setTab(qStatus); }, [qStatus]); // ダッシュボードからの遷移（?status=）

  const load = useCallback(async () => {
    setLoading(true);
    const r = await fetchOrders();
    setOrders(r.orders);
    setSource(r.source);
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const inPeriod = useMemo(() => orders.filter((o) => ym === null || ymOf(o) === ym), [orders, ym]);
  const counts = (k: string) => (k === "ALL" ? inPeriod.length : inPeriod.filter((o) => o.status === k).length);
  const base = inPeriod.filter(
    (o) =>
      (tab === "ALL" || o.status === tab) &&
      (q === "" || [o.no, o.designNumber, o.customer, o.customerAccount, o.storeName, o.personalName, o.receiptName, o.tel, o.bottleType, o.address, o.design?.summary ?? ""].some((v) => v.toLowerCase().includes(q))),
  );

  // 列ごとの並び替え・絞り込み・ページング
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [showFilter, setShowFilter] = useState(true);
  const [page, setPage] = useState(1);
  const [per, setPer] = useState(20);
  const val = (o: AdminOrder, key: string): string => {
    switch (key) {
      case "status": return statusOf(o.status).label;
      case "customerId": return o.customerAccount;
      case "files": return o.files.map((f) => f.name).join(" ");
      case "orderDate": return (o.orderDate || o.createdAt).slice(0, 10);
      case "qty": return String(o.qty);
      default: {
        const v = o[key as keyof AdminOrder];
        if (typeof v === "boolean") return v ? "○" : "-";
        return v === null || v === undefined ? "" : String(v);
      }
    }
  };
  const numeric = new Set(["qty", "amount", "orderCount"]);
  const filtered = base.filter((o) =>
    ORDER_COLUMNS.every((c) => {
      const f = (filters[c.key as string] ?? "").trim().toLowerCase();
      if (!f) return true;
      const x = val(o, c.key as string).toLowerCase();
      return c.kind === "select" || c.kind === "bool" || c.key === "status" ? x === f : x.includes(f);
    }),
  );
  const sorted = sort
    ? [...filtered].sort((a, b) => {
        const x = val(a, sort.key), y = val(b, sort.key);
        const r = numeric.has(sort.key) ? (Number(x) || 0) - (Number(y) || 0) : x.localeCompare(y, "ja");
        return r * sort.dir;
      })
    : filtered;
  const pages = Math.max(1, Math.ceil(sorted.length / per));
  const cur = Math.min(page, pages);
  const rows = sorted.slice((cur - 1) * per, cur * per);
  useEffect(() => setPage(1), [tab, ym, q, filters, sort, per]);
  const toggleSort = (key: string) => setSort((p) => (!p || p.key !== key ? { key, dir: 1 } : p.dir === 1 ? { key, dir: -1 } : null));
  const activeFilters = Object.values(filters).filter((x) => x.trim()).length;

  const call = async (method: string, url: string, body?: unknown) => {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) setMsg(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "失敗しました");
    else setMsg("");
    await load();
  };
  const setStatus = (o: AdminOrder, status: string) => (source === "server" ? call("PATCH", "/api/admin/orders", { id: o.id, status }) : undefined);
  const del = async (o: AdminOrder) => {
    if (!window.confirm(`${o.no} を削除しますか？（画像も削除されます）`)) return;
    if (source === "server") await call("DELETE", `/api/admin/orders?id=${o.id}`);
    else {
      removeDesign(String(o.id));
      await load();
    }
  };
  const add = async (v: OrderInput) => {
    const r = await fetch("/api/admin/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) });
    if (r.ok) {
      setAdding(false);
      setMsg("");
      await load();
    } else setMsg(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "追加できませんでした");
  };

  const cell = (o: AdminOrder, key: string, kind?: string) => {
    if (key === "status") {
      const st = statusOf(o.status);
      return source === "server" ? (
        <select aria-label={`${o.no} のステータス`} value={o.status} onChange={(e) => setStatus(o, e.target.value)} style={{ color: st.fg, background: st.bg, border: 0, borderRadius: 999, padding: "5px 10px", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
          {STATUS_LIST.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      ) : <span className="adm-chip" style={{ color: st.fg, background: st.bg }}>{st.label}</span>;
    }
    if (kind === "customer") return o.customerId ? <Link href={`/admin/customers/${o.customerId}`} style={{ color: "#3385f0", fontWeight: 700 }}>{o.customerAccount}</Link> : dash;
    if (kind === "files")
      return o.files.length ? (
        <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>{o.files.map((f) => <a key={f.entry} href={f.url} target="_blank" rel="noreferrer" style={{ color: "#3385f0" }} title={f.name}>{f.name.length > 14 ? `${f.name.slice(0, 13)}…` : f.name}</a>)}</span>
      ) : dash;
    const v = o[key as keyof AdminOrder];
    if (kind === "bool") return <b style={{ color: v ? "#126a3a" : "#9caeb8" }}>{v ? "○" : "-"}</b>;
    if (key === "amount" || key === "paidAmount") return v === null ? dash : `¥${Number(v).toLocaleString("ja-JP")}`;
    if (key === "designNumber") return source === "server" ? <Link href={`/admin/orders/${o.id}`} style={{ color: "inherit", fontWeight: 700 }}>{String(v) || o.no}</Link> : String(v) || o.no;
    if (key === "orderDate") return String(v || o.createdAt.slice(0, 10)).replace(/-/g, "/");
    if (key === "note" && v) return <NoteCell text={String(v)} />;
    return v === "" || v === null || v === undefined ? dash : String(v);
  };

  return (
    <AdminLayout
      title="注文管理表"
      crumb="注文管理表"
      actions={<>{source !== "server" && <span className="adm-chip" style={{ background: "#eaf0f3", color: "#4d595e" }}>仮保存（DB未接続）</span>}{source === "server" && <button className="adm-btn pri" onClick={() => setAdding(true)}>＋ 手動で追加</button>}<button className="adm-btn" onClick={() => setColDlg(true)}>列の設定{hidden.size ? `（${ORDER_COLUMNS.length - hidden.size}/${ORDER_COLUMNS.length}）` : ""}</button></>}
    >
      {msg && <div role="status" className="adm-card" style={{ padding: "10px 14px", marginBottom: 16, background: "#fdeceb", color: "#c62d33" }}>{msg}</div>}
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10, marginBottom: 16 }}>
        <div className="adm-seg" role="group" aria-label="期間">
          <button className={ym === null ? "on" : ""} onClick={() => setYm(null)}>全て</button>
        </div>
        <span aria-hidden style={{ color: "#c3d3db" }}>|</span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }} role="group" aria-label="月の切り替え">
          <button className="adm-btn sm" aria-label="前の月" onClick={() => setYm(shiftMonth(ym ?? new Date().toISOString().slice(0, 7), -1))}>＜</button>
          <button className={`adm-btn sm${ym !== null ? " pri" : ""}`} style={{ minWidth: 110 }} onClick={() => setYm(new Date().toISOString().slice(0, 7))}>{ymLabel(ym ?? new Date().toISOString().slice(0, 7))}</button>
          <button className="adm-btn sm" aria-label="次の月" onClick={() => setYm(shiftMonth(ym ?? new Date().toISOString().slice(0, 7), 1))}>＞</button>
        </div>
      </div>
      <div className="adm-tabs" role="tablist">
        {[{ key: "ALL", label: "全て" }, ...STATUS_LIST].map((s) => (
          <button key={s.key} role="tab" aria-selected={tab === s.key} className={`adm-tab${tab === s.key ? " on" : ""}`} onClick={() => setTab(s.key)}>
            {s.label}<span className="adm-badge">{counts(s.key)}</span>
          </button>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "8px 0" }}>
        <button className={`adm-btn sm${showFilter ? " pri" : ""}`} onClick={() => setShowFilter((x) => !x)}>絞り込み{activeFilters ? `（${activeFilters}）` : ""}</button>
        {(activeFilters > 0 || sort) && <button className="adm-btn sm" onClick={() => { setFilters({}); setSort(null); }}>条件をクリア</button>}
        <span style={{ fontSize: 13, color: "#4d595e" }}>{sorted.length}件{sorted.length !== base.length ? `（全${base.length}件中）` : ""}</span>
      </div>
      <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table className="adm-table">
          <thead>
            <tr>
              {cols.map((c) => {
                const k = c.key as string;
                const on = sort?.key === k;
                return (
                  <th key={k} scope="col" aria-sort={on ? (sort!.dir === 1 ? "ascending" : "descending") : "none"}>
                    <button type="button" onClick={() => toggleSort(k)} title="クリックで並び替え" style={{ background: "none", border: 0, padding: 0, font: "inherit", fontWeight: "inherit", color: on ? "#3385f0" : "inherit", cursor: "pointer", whiteSpace: "nowrap" }}>
                      {c.label}<span aria-hidden style={{ marginLeft: 4, fontSize: 10, opacity: on ? 1 : 0.35 }}>{on ? (sort!.dir === 1 ? "▲" : "▼") : "⇅"}</span>
                    </button>
                  </th>
                );
              })}
              <th scope="col">画像</th><th />
            </tr>
            {showFilter && (
              <tr>
                {cols.map((c) => {
                  const k = c.key as string;
                  const common = { "aria-label": `${c.label}で絞り込み`, value: filters[k] ?? "", style: { height: 32, minWidth: 80, width: "100%", padding: "0 6px", border: "1px solid #c3d3db", borderRadius: 6, fontSize: 12, background: "#fff", fontWeight: 400 } as React.CSSProperties };
                  const setF = (x: string) => setFilters((p) => ({ ...p, [k]: x }));
                  let el: React.ReactNode;
                  if (k === "status") el = <select {...common} onChange={(e) => setF(e.target.value)}><option value="">すべて</option>{STATUS_LIST.map((x) => <option key={x.key} value={x.label}>{x.label}</option>)}</select>;
                  else if (c.kind === "bool") el = <select {...common} onChange={(e) => setF(e.target.value)}><option value="">すべて</option><option value="○">○</option><option value="-">-</option></select>;
                  else if (c.kind === "select") el = <select {...common} onChange={(e) => setF(e.target.value)}><option value="">すべて</option>{((ORDER_OPTIONS as Record<string, readonly string[]>)[k] ?? []).map((x) => <option key={x} value={x}>{x}</option>)}</select>;
                  else el = <input {...common} placeholder="絞り込み" onChange={(e) => setF(e.target.value)} />;
                  return <th key={k} style={{ padding: "4px 8px", background: "#f7fafc" }}>{el}</th>;
                })}
                <th style={{ background: "#f7fafc" }} /><th style={{ background: "#f7fafc" }} />
              </tr>
            )}
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                {cols.map((c) => (
                  <td key={c.key} style={{ whiteSpace: c.key === "address" ? "normal" : "nowrap", minWidth: c.key === "address" ? 200 : undefined }}>{cell(o, c.key as string, c.kind)}</td>
                ))}
                <td>
                  {o.design ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="adm-thumb" src={o.design.withText} alt={`${o.no} 文字あり`} title="押すと詳細を表示" onClick={() => (source === "server" ? setDetailId(o.id) : setView(o))} />
                  ) : dash}
                </td>
                <td>
                  <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                    {source === "server" && stepFor(o.status) && <button className="adm-btn sm pri" style={{ whiteSpace: "nowrap" }} onClick={() => setStepDlg({ order: o, step: stepFor(o.status) as StepKey })}>{STEPS[stepFor(o.status) as StepKey].button}</button>}
                    {source === "server" && o.status === "INVOICE_SENT" && <button className="adm-btn sm pri" style={{ whiteSpace: "nowrap" }} onClick={() => setPay(o)}>入金確認</button>}
                    {source === "server" && <button className="adm-btn sm" title={o.invoiceNo ? `請求書 ${o.invoiceNo} を発行済み。再発行できます` : "請求書を自動で作成"} onClick={() => setInv(o)} style={{ whiteSpace: "nowrap" }}>{o.invoiceNo ? "請求書 再発行" : "請求書発行"}</button>}
                    {o.invoiceUrl && <a className="adm-btn sm" href={o.invoiceUrl} target="_blank" rel="noreferrer" title={`${o.invoiceNo} のPDFを開く`}>PDF</a>}
                    {source === "server" && <button className="adm-btn ico" aria-label="編集" title="編集" onClick={() => setDetailId(o.id)}><IconSvg kind="edit" /></button>}
                    <button className="adm-btn ico dng" aria-label="削除" title="削除" onClick={() => del(o)}><IconSvg kind="del" /></button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={cols.length + 2} style={{ padding: 32, textAlign: "center", color: "#77878f" }}>該当する注文がありません（/design の「注文する」を押すか、「＋ 手動で追加」で登録できます）</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 16, padding: "12px 16px", background: "#f7fafc", borderRadius: 12, fontSize: 13 }}>
        <span>{sorted.length === 0 ? "0件" : `${(cur - 1) * per + 1}–${Math.min(cur * per, sorted.length)} / ${sorted.length}件`}</span>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>表示件数
          <select value={per} onChange={(e) => setPer(Number(e.target.value))} style={{ height: 32, border: "1px solid #c3d3db", borderRadius: 6, background: "#fff" }}>{[20, 50, 100].map((n) => <option key={n} value={n}>{n}件</option>)}</select>
        </label>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button className="adm-btn sm" disabled={cur <= 1} onClick={() => setPage(1)} aria-label="最初のページ">«</button>
          <button className="adm-btn sm" disabled={cur <= 1} onClick={() => setPage(cur - 1)} aria-label="前のページ">＜</button>
          <span style={{ minWidth: 56, textAlign: "center", fontWeight: 700 }}>{cur} / {pages}</span>
          <button className="adm-btn sm" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="次のページ">＞</button>
          <button className="adm-btn sm" disabled={cur >= pages} onClick={() => setPage(pages)} aria-label="最後のページ">»</button>
        </div>
      </div>

      {stepDlg && <StepDialog order={stepDlg.order} step={stepDlg.step} onClose={() => setStepDlg(null)} onDone={async () => { setStepDlg(null); setMsg(""); await load(); }} />}
      {pay && <PaymentDialog order={pay} onClose={() => setPay(null)} onDone={async () => { setPay(null); setMsg(""); await load(); }} />}
      {inv && <InvoiceDialog order={inv} onClose={() => setInv(null)} onDone={async (no) => { setInv(null); setMsg(""); await load(); window.alert(`請求書 ${no} を作成し、PDFを保存しました。注文は「入金待ち」になりました`); }} />}

      {colDlg && (
        <Portal>
          <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 100 }} onClick={() => setColDlg(false)}>
            <div className="adm-card" role="dialog" aria-modal="true" aria-label="列の設定" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 560, maxHeight: "90vh", display: "flex", flexDirection: "column", padding: 20 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <h2 className="adm-h2" style={{ flex: 1, margin: 0 }}>列の設定</h2>
                <button className="adm-btn sm" onClick={() => setColDlg(false)}>閉じる</button>
              </div>
              <p style={{ fontSize: 12, color: "#77878f", margin: "6px 0 10px" }}>表示する列にチェックを入れます。設定はDBに保存され、全員共通の表示になります。</p>
              <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                <button className="adm-btn sm" onClick={() => saveHidden(new Set())}>すべて表示</button>
                <button className="adm-btn sm" onClick={() => saveHidden(new Set(ORDER_COLUMNS.map((c) => c.key as string).filter((k) => k !== "designNumber" && k !== "status")))}>主要な列だけ</button>
                <span style={{ flex: 1 }} /><span style={{ fontSize: 12, color: "#4d595e", alignSelf: "center" }}>{cols.length}/{ORDER_COLUMNS.length}列を表示中</span>
              </div>
              <div style={{ overflowY: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: 6 }}>
                {ORDER_COLUMNS.map((c) => {
                  const k = c.key as string;
                  const on = !hidden.has(k);
                  return (
                    <label key={k} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: "6px 8px", border: "1px solid #e6edf1", borderRadius: 8, cursor: "pointer", background: on ? "#eaf3fd" : "#fff" }}>
                      <input type="checkbox" checked={on} onChange={() => { const n = new Set(hidden); if (on) n.add(k); else n.delete(k); saveHidden(n); }} />
                      {c.label}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </Portal>
      )}
      {detailId !== null && (
        <Portal>
          <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 100 }} onClick={() => setDetailId(null)}>
            <div role="dialog" aria-modal="true" aria-label="注文の詳細" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 980, maxHeight: "94vh", overflowY: "auto", background: "#f4f7f9", borderRadius: 14, padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <h2 className="adm-h2" style={{ margin: 0 }}>注文の詳細</h2>
                <div style={{ display: "flex", gap: 8 }}>
                  <Link href={`/admin/orders/${detailId}`} className="adm-btn sm">別ページで開く</Link>
                  <button className="adm-btn sm" onClick={() => setDetailId(null)}>閉じる</button>
                </div>
              </div>
              <OrderDetailBody id={Number(detailId)} onSaved={() => void load()} onDeleted={() => { setDetailId(null); void load(); }} />
            </div>
          </div>
        </Portal>
      )}
      {adding && (
        <Portal>
        <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 100 }} onClick={() => setAdding(false)}>
          <div className="adm-card" role="dialog" aria-modal="true" aria-label="注文を手動で追加" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 820, maxHeight: "92vh", overflowY: "auto", padding: 20 }}>
            <h2 className="adm-h2">注文を手動で追加</h2>
            <OrderForm initial={emptyOrder} submitLabel="追加する" onSubmit={add} onCancel={() => setAdding(false)} />
          </div>
        </div>
        </Portal>
      )}

      {view?.design && (
        <Portal>
        <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 100 }} onClick={() => setView(null)}>
          <div className="adm-card" role="dialog" aria-modal="true" aria-label="注文の画像" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 920, maxHeight: "92vh", overflowY: "auto", padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
              <h2 className="adm-h2">{view.no}　{view.customer}</h2>
              <button className="adm-btn sm" onClick={() => setView(null)}>閉じる</button>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
              <span style={{ fontSize: 12, color: "#77878f" }}>文字: {view.design.summary || "（なし）"}</span>
              <GuideSwitch on={guide} setOn={setGuide} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 14 }}>
              {IMAGES.map(([k, label, ext]) => (
                <figure key={k} style={{ margin: 0 }}>
                  <DesignImage src={view.design?.[k]} alt={label} guide={guide} />
                  <figcaption style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, marginTop: 6 }}>
                    <b>{label}</b>
                    <a href={view.design?.[k]} download={`${view.no}-${label}.${ext}`} className="adm-btn sm pri">ダウンロード</a>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
        </Portal>
      )}
    </AdminLayout>
  );
}
