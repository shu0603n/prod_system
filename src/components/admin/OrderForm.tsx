import { useEffect, useRef, useState } from "react";
import { ORDER_COLUMNS, ORDER_OPTIONS, STATUS_LIST, type AdminOrder } from "../../lib/adminOrders";

/** 入力項目のカテゴリ（注文詳細・手動追加で共通） */
const FORM_GROUPS: { title: string; icon: string; keys: string[] }[] = [
  { title: "基本情報", icon: "📋", keys: ["designNumber", "status", "media", "customer", "customerId", "orderDate"] },
  { title: "商品・仕様", icon: "🍾", keys: ["bottleType", "qty", "printer", "printMethod", "neckLabel", "capLabel", "led", "swarovski", "acrylicKeychain", "tablePop"] },
  { title: "お客様・お届け先", icon: "👤", keys: ["storeName", "personalName", "receiptName", "tel", "postalCode", "address"] },
  { title: "お支払い", icon: "💴", keys: ["paymentMethod", "amount", "paidConfirmed", "paidAmount"] },
  { title: "制作・発送", icon: "📦", keys: ["productionStartedAt", "producedAt", "shippingMethod", "shippedAt", "trackingNo", "deliveredAt"] },
  { title: "ファイル・備考", icon: "📎", keys: ["files", "note", "cancelReason"] },
];

export type OrderInput = Record<string, string | boolean | string[]>;
type CustomerLite = { id: number; name: string; storeName: string; tel: string; postalCode: string; address: string; media: string };

const SKIP = new Set(["orderCount"]); // 発注回数は自動計算（入力不可）

export const emptyOrder: OrderInput = Object.fromEntries(
  ORDER_COLUMNS.filter((c) => !SKIP.has(c.key as string)).map((c) => [c.kind === "files" ? "otherFiles" : c.key, c.kind === "bool" ? false : c.kind === "files" ? [] : c.key === "status" ? "NEW" : ""]),
);

/** 注文 → フォームの初期値 */
export function toInput(o: AdminOrder): OrderInput {
  const out: OrderInput = {};
  for (const c of ORDER_COLUMNS) {
    if (SKIP.has(c.key as string)) continue;
    const v = o[c.key as keyof AdminOrder];
    if (c.kind === "files") { out.otherFiles = o.files.map((f) => f.entry); continue; }
    if (c.kind === "customer") { out.customerId = o.customerId === null ? "" : String(o.customerId); continue; }
    out[c.key] = c.kind === "bool" ? Boolean(v) : v === null || v === undefined ? "" : String(v);
  }
  return out;
}

/** 手動追加（モーダル）と詳細画面の編集で共通の入力フォーム（項目は元の注文管理表と同じ） */
export default function OrderForm({ initial, submitLabel, onSubmit, onCancel }: { initial: OrderInput; submitLabel: string; onSubmit: (v: OrderInput) => Promise<void>; onCancel?: () => void }) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [customers, setCustomers] = useState<CustomerLite[]>([]);
  const [upMsg, setUpMsg] = useState("");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void fetch("/api/admin/customers").then((r) => (r.ok ? r.json() : { customers: [] })).then((j: { customers: CustomerLite[] }) => setCustomers(j.customers)).catch(() => undefined);
  }, []);
  const files = Array.isArray(v.otherFiles) ? (v.otherFiles as string[]) : [];
  const upload = async (list: FileList | File[]) => {
    setUpMsg("");
    for (const f of Array.from(list)) {
      setUpMsg(`${f.name} をアップロード中…`);
      const r = await fetch(`/api/admin/order-files?name=${encodeURIComponent(f.name)}`, { method: "POST", headers: { "Content-Type": f.type || "application/octet-stream" }, body: f });
      const j = (await r.json().catch(() => ({}))) as { entry?: string; error?: string };
      if (!r.ok || !j.entry) { setUpMsg(`${f.name}: ${j.error ?? "アップロードできませんでした"}`); return; }
      setV((p) => ({ ...p, otherFiles: [...((p.otherFiles as string[]) ?? []), j.entry as string] }));
    }
    setUpMsg("");
  };
  const pickCustomer = (id: string) => {
    const c = customers.find((x) => String(x.id) === id);
    setV((p) => {
      const n: OrderInput = { ...p, customerId: id };
      if (c) for (const k of ["storeName", "tel", "postalCode", "address", "media"] as const) if (!p[k]) n[k] = c[k]; // 空の項目だけ顧客の情報で補完
      return n;
    });
  };
  const row: React.CSSProperties = { display: "grid", gap: 4, fontSize: 13, color: "#4d595e" };
  const inp: React.CSSProperties = { width: "100%", boxSizing: "border-box", minHeight: 38, padding: "6px 10px", border: "1px solid #dbe6eb", borderRadius: 6, fontSize: 14, background: "#fff", color: "#1f2a30" };
  const set = (k: string, val: string | boolean) => setV((p) => ({ ...p, [k]: val }));
  const renderField = (c: (typeof ORDER_COLUMNS)[number]) => {
          const k = c.key as string;
          if (k === "status")
            return (
              <label key={k} style={row}>{c.label}
                <select style={inp} value={String(v[k])} onChange={(e) => set(k, e.target.value)}>
                  {STATUS_LIST.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </label>
            );
          if (c.kind === "customer")
            return (
              <label key={k} style={row}>{c.label}
                <select style={inp} value={String(v.customerId ?? "")} onChange={(e) => pickCustomer(e.target.value)}>
                  <option value="">紐づけなし</option>
                  {customers.map((x) => <option key={x.id} value={x.id}>{x.name}{x.storeName ? `（${x.storeName}）` : ""}</option>)}
                </select>
              </label>
            );
          if (c.kind === "files")
            return (
              <div key={k} style={{ gridColumn: "1 / -1", display: "grid", gap: 6, fontSize: 13, color: "#4d595e" }}>
                {c.label}
                <div
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); void upload(e.dataTransfer.files); }}
                  onClick={() => fileRef.current?.click()}
                  role="button" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
                  style={{ border: `2px dashed ${drag ? "#3385f0" : "#c3d3db"}`, background: drag ? "#eaf3fd" : "#f7fafc", borderRadius: 10, padding: "18px 12px", textAlign: "center", cursor: "pointer" }}
                >
                  ここにファイルをドラッグ、またはクリックして選択（複数可・1ファイル4MBまで）
                  <input ref={fileRef} type="file" multiple hidden onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = ""; }} />
                </div>
                {upMsg && <span role="status" style={{ color: "#c62d33" }}>{upMsg}</span>}
                {files.map((e) => {
                  const i = e.indexOf("|");
                  return (
                    <div key={e} style={{ display: "flex", alignItems: "center", gap: 8, background: "#f7fafc", border: "1px solid #dbe6eb", borderRadius: 8, padding: "6px 10px" }}>
                      <a href={`/api/admin/files?key=${encodeURIComponent(e.slice(0, i))}&name=${encodeURIComponent(e.slice(i + 1))}`} target="_blank" rel="noreferrer" style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#3385f0", fontWeight: 600 }}>{e.slice(i + 1)}</a>
                      <code style={{ fontSize: 11, color: "#77878f" }}>s3://{e.slice(0, i)}</code>
                      <button type="button" className="adm-btn ico dng" aria-label="ファイルを外す" title="外す" onClick={() => setV((p) => ({ ...p, otherFiles: files.filter((x) => x !== e) }))}>×</button>
                    </div>
                  );
                })}
              </div>
            );
          if (c.kind === "bool")
            return (
              <label key={k} style={{ ...row, gridAutoFlow: "column", justifyContent: "start", alignItems: "center", gap: 8, minHeight: 38, alignSelf: "end" }}>
                <input type="checkbox" checked={Boolean(v[k])} onChange={(e) => set(k, e.target.checked)} style={{ width: 18, height: 18 }} />{c.label}
              </label>
            );
          if (c.kind === "select") {
            const opts = ORDER_OPTIONS[k as keyof typeof ORDER_OPTIONS] as readonly string[];
            return (
              <label key={k} style={row}>{c.label}
                <select style={inp} value={String(v[k])} onChange={(e) => set(k, e.target.value)}>
                  <option value="">未選択</option>
                  {(v[k] && !opts.includes(String(v[k])) ? [...opts, String(v[k])] : opts).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </label>
            );
          }
          if (c.kind === "textarea")
            return <label key={k} style={{ ...row, gridColumn: "1 / -1" }}>{c.label}<textarea style={{ ...inp, minHeight: 64 }} value={String(v[k])} onChange={(e) => set(k, e.target.value)} /></label>;
          return (
            <label key={k} style={row}>{c.label}
              <input style={inp} type={c.kind === "number" ? "number" : c.kind === "date" ? "date" : "text"} min={c.kind === "number" ? 0 : undefined} value={String(v[k])} onChange={(e) => set(k, e.target.value)} />
            </label>
          );
  };
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSubmit(v);
        setBusy(false);
      }}
    >
      <div style={{ display: "grid", gap: 16 }}>
        {FORM_GROUPS.map((g) => {
          const cols = g.keys.map((k) => ORDER_COLUMNS.find((c) => (c.key as string) === k)).filter((c): c is (typeof ORDER_COLUMNS)[number] => !!c && !SKIP.has(c.key as string));
          if (!cols.length) return null;
          return (
            <section key={g.title} style={{ border: "1px solid #dbe6eb", borderRadius: 12, overflow: "hidden" }} aria-label={g.title}>
              <h3 style={{ margin: 0, padding: "10px 16px", fontSize: 14, background: "#f7fafc", borderBottom: "1px solid #dbe6eb", display: "flex", alignItems: "center", gap: 8 }}><span aria-hidden>{g.icon}</span>{g.title}</h3>
              <div style={{ padding: 16, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(220px,100%),1fr))", gap: 12 }}>
                {cols.map((c) => renderField(c))}
              </div>
            </section>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14, position: "sticky", bottom: 0, padding: "12px 0", background: "linear-gradient(to top,#fff 70%,rgba(255,255,255,0))" }}>
        {onCancel && <button type="button" className="adm-btn" onClick={onCancel}>キャンセル</button>}
        <button type="submit" className="adm-btn pri" disabled={busy}>{busy ? "保存中…" : submitLabel}</button>
      </div>
    </form>
  );
}
