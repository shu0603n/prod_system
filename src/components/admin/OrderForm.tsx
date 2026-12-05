import { useEffect, useRef, useState } from "react";
import CustomerPicker, { type CustomerLite } from "./CustomerPicker";
import { Portal } from "./AdminLayout";
import { emptyItem, type ItemInput } from "../../lib/orderItems";
import { ORDER_COLUMNS, ORDER_OPTIONS, STATUS_LIST, type AdminOrder } from "../../lib/adminOrders";

/** 入力項目のカテゴリ（注文詳細・手動追加で共通） */
const FORM_GROUPS: { title: string; icon: string; keys: string[] }[] = [
  { title: "基本情報", icon: "📋", keys: ["designNumber", "status", "media", "customer", "customerId", "orderDate"] },
  { title: "商品・仕様", icon: "🍾", keys: ["__items", "printer", "printMethod"] },
  { title: "お客様・お届け先", icon: "👤", keys: ["storeName", "personalName", "receiptName", "tel", "postalCode", "address"] },
  { title: "お支払い", icon: "💴", keys: ["paymentMethod", "amount", "paidConfirmed", "paidAmount"] },
  { title: "制作・発送", icon: "📦", keys: ["productionStartedAt", "producedAt", "shippingMethod", "shippedAt", "trackingNo", "deliveredAt"] },
  { title: "ファイル・備考", icon: "📎", keys: ["files", "note", "cancelReason"] },
];

export type OrderInput = Record<string, string | boolean | string[] | ItemInput[]>;

const SKIP = new Set(["orderCount", "bottleType", "qty", "led", "swarovski", "neckLabel", "capLabel", "acrylicKeychain", "tablePop"]); // 発注回数は自動計算（入力不可）

export const emptyOrder: OrderInput = {
  items: [emptyItem()],
  ...Object.fromEntries(
    ORDER_COLUMNS.filter((c) => !SKIP.has(c.key as string)).map((c) => [c.kind === "files" ? "otherFiles" : c.key, c.kind === "bool" ? false : c.kind === "files" ? [] : c.key === "status" ? "NEW" : ""]),
  ),
};

/** 注文 → フォームの初期値 */
export function toInput(o: AdminOrder): OrderInput {
  const out: OrderInput = { items: o.items.length ? o.items.map((x) => ({ ...x })) : [emptyItem()] };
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
  const [picker, setPicker] = useState(false);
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
  const CUSTOMER_FIELDS = [["storeName", "店名"], ["tel", "TEL"], ["postalCode", "郵便番号"], ["address", "住所"], ["media", "媒体"]] as const;
  const [replaceAsk, setReplaceAsk] = useState<{ id: string; c: CustomerLite; diffs: { k: (typeof CUSTOMER_FIELDS)[number][0]; label: string; from: string; to: string }[] } | null>(null);
  const applyCustomer = (id: string, c: CustomerLite | undefined, overwrite: boolean) =>
    setV((p) => {
      const n: OrderInput = { ...p, customerId: id };
      if (c) for (const [k] of CUSTOMER_FIELDS) if (c[k] && (overwrite || !p[k])) n[k] = c[k]; // 上書きしない場合は、空の項目だけ補完
      return n;
    });
  /** 顧客を選んだとき: 注文にすでに入力済みで、顧客の情報と違う項目があれば、置き換えるか確認する */
  const pickCustomer = (id: string) => {
    const c = customers.find((x) => String(x.id) === id);
    if (!c) return applyCustomer(id, undefined, false);
    const diffs = CUSTOMER_FIELDS.map(([k, label]) => ({ k, label, from: String(v[k] ?? ""), to: c[k] ?? "" })).filter((d) => d.from.trim() && d.to.trim() && d.from.trim() !== d.to.trim());
    if (diffs.length) return setReplaceAsk({ id, c, diffs });
    applyCustomer(id, c, false);
  };
  const row: React.CSSProperties = { display: "grid", gap: 4, fontSize: 13, color: "#4d595e" };
  const inp: React.CSSProperties = { width: "100%", boxSizing: "border-box", minHeight: 38, padding: "6px 10px", border: "1px solid #dbe6eb", borderRadius: 6, fontSize: 14, background: "#fff", color: "#1f2a30" };
  const set = (k: string, val: string | boolean) => setV((p) => ({ ...p, [k]: val }));
  const items = (Array.isArray(v.items) ? (v.items as ItemInput[]) : []) as ItemInput[];
  const setItem = (i: number, patch: Partial<ItemInput>) => setV((p) => ({ ...p, items: (p.items as ItemInput[]).map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const itemsEditor = (
    <div style={{ gridColumn: "1 / -1", display: "grid", gap: 10 }}>
      {items.map((it, i) => (
        <div key={i} style={{ border: "1px solid #dbe6eb", borderRadius: 10, padding: 12, background: "#fcfdfe", display: "grid", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <b style={{ fontSize: 13 }}>ボトル {i + 1}</b>
            <span style={{ flex: 1 }} />
            {items.length > 1 && <button type="button" className="adm-btn sm dng" aria-label={`ボトル${i + 1}を削除`} onClick={() => setV((p) => ({ ...p, items: (p.items as ItemInput[]).filter((_, j) => j !== i) }))}>削除</button>}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(200px,100%),1fr))", gap: 10 }}>
            <label style={row}>ボトル種類
              <select style={inp} value={it.bottleType} onChange={(e) => setItem(i, { bottleType: e.target.value })}>
                <option value="">未選択</option>
                {(it.bottleType && !ORDER_OPTIONS.bottleType.includes(it.bottleType as never) ? [it.bottleType, ...ORDER_OPTIONS.bottleType] : ORDER_OPTIONS.bottleType).map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
            <label style={row}>本数<input style={inp} type="number" min={0} value={it.quantity} onChange={(e) => setItem(i, { quantity: Number(e.target.value) || 0 })} /></label>
            <label style={row}>ネックシール
              <select style={inp} value={it.neckLabel} onChange={(e) => setItem(i, { neckLabel: e.target.value })}><option value="">未選択</option>{ORDER_OPTIONS.neckLabel.map((o) => <option key={o} value={o}>{o}</option>)}</select>
            </label>
            <label style={row}>キャップシール
              <select style={inp} value={it.capLabel} onChange={(e) => setItem(i, { capLabel: e.target.value })}><option value="">未選択</option>{ORDER_OPTIONS.capLabel.map((o) => <option key={o} value={o}>{o}</option>)}</select>
            </label>
          </div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 13 }}>
            {([["led", "LED"], ["swarovski", "スワロ"], ["acrylicKeychain", "アクキー"], ["tablePop", "卓上ポップ"]] as const).map(([k, l]) => (
              <label key={k} style={{ display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" style={{ width: 18, height: 18 }} checked={it[k]} onChange={(e) => setItem(i, { [k]: e.target.checked })} />{l}</label>
            ))}
          </div>
        </div>
      ))}
      <div><button type="button" className="adm-btn sm" disabled={items.length >= 30} onClick={() => setV((p) => ({ ...p, items: [...(p.items as ItemInput[]), emptyItem()] }))}>＋ ボトルを追加</button></div>
    </div>
  );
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
              <div key={k} style={row}>{c.label}
                {(() => {
                  const cur = customers.find((x) => String(x.id) === String(v.customerId ?? ""));
                  return (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <span style={{ ...inp, display: "flex", alignItems: "center", flex: "1 1 160px", width: "auto", color: cur ? "#1b2124" : "#9caeb8", fontWeight: cur ? 700 : 400 }}>{cur ? `${cur.name}${cur.storeName ? `（${cur.storeName}）` : ""}` : "紐づけなし"}</span>
                      <button type="button" className="adm-btn" onClick={() => setPicker(true)}>{cur ? "変更" : "アカウントを選ぶ"}</button>
                    </div>
                  );
                })()}
              </div>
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
      {replaceAsk && (
        <Portal>
          <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 110 }} onClick={() => setReplaceAsk(null)}>
            <div className="adm-card" role="alertdialog" aria-modal="true" aria-label="顧客の情報で置き換えますか" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 560, maxHeight: "90vh", overflowY: "auto", padding: 22 }}>
              <h2 className="adm-h2" style={{ margin: 0 }}>顧客の情報に置き換えますか？</h2>
              <p style={{ fontSize: 13, color: "#c62d33", fontWeight: 700, margin: "10px 0 4px" }}>置き換えると、今入力されているこの項目のデータは消えてしまいます。</p>
              <p style={{ fontSize: 12, color: "#77878f", margin: "0 0 12px" }}>顧客「{replaceAsk.c.name}」の情報と異なる項目:</p>
              <div style={{ display: "grid", gap: 8 }}>
                {replaceAsk.diffs.map((d) => (
                  <div key={d.k} style={{ border: "1px solid #e6edf1", borderRadius: 10, padding: "8px 12px", fontSize: 13 }}>
                    <div style={{ fontSize: 11, color: "#77878f", fontWeight: 700, marginBottom: 4 }}>{d.label}</div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 8, alignItems: "center" }}>
                      <span style={{ color: "#c62d33", textDecoration: "line-through", wordBreak: "break-all" }}>{d.from}</span>
                      <span aria-hidden style={{ color: "#77878f" }}>→</span>
                      <b style={{ color: "#126a3a", wordBreak: "break-all" }}>{d.to}</b>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 18 }}>
                <button type="button" className="adm-btn" onClick={() => setReplaceAsk(null)}>キャンセル</button>
                <button type="button" className="adm-btn" onClick={() => { applyCustomer(replaceAsk.id, replaceAsk.c, false); setReplaceAsk(null); }}>今の入力を残す（空の項目だけ補完）</button>
                <button type="button" className="adm-btn pri" onClick={() => { applyCustomer(replaceAsk.id, replaceAsk.c, true); setReplaceAsk(null); }}>置き換える</button>
              </div>
            </div>
          </div>
        </Portal>
      )}
      {picker && <CustomerPicker customers={customers} currentId={String(v.customerId ?? "")} onPick={pickCustomer} onClose={() => setPicker(false)} />}
      <div style={{ display: "grid", gap: 16 }}>
        {FORM_GROUPS.map((g) => {
          const hasItems = g.keys.includes("__items");
          const cols = g.keys.map((k) => ORDER_COLUMNS.find((c) => (c.key as string) === k)).filter((c): c is (typeof ORDER_COLUMNS)[number] => !!c && !SKIP.has(c.key as string));
          if (!cols.length && !hasItems) return null;
          return (
            <section key={g.title} style={{ border: "1px solid #dbe6eb", borderRadius: 12, overflow: "hidden" }} aria-label={g.title}>
              <h3 style={{ margin: 0, padding: "10px 16px", fontSize: 14, background: "#f7fafc", borderBottom: "1px solid #dbe6eb", display: "flex", alignItems: "center", gap: 8 }}><span aria-hidden>{g.icon}</span>{g.title}</h3>
              <div style={{ padding: 16, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(220px,100%),1fr))", gap: 12 }}>
                {hasItems && itemsEditor}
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
