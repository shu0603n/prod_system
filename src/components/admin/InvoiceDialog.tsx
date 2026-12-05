import { useEffect, useRef, useState } from "react";
import { Portal } from "./AdminLayout";
import type { AdminOrder } from "../../lib/adminOrders";
import { options as OPTS, products as PRODUCTS, type Product } from "../../data/data";
import { calc, canvasToPdf, drawInvoice, toBase64, type InvoiceData, type InvoiceLine } from "../../lib/invoicePdf";

const today = () => new Date().toISOString().slice(0, 10);
const plus = (d: number) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
const SAVED = "invoice-issuer-v1";
const MAX_LINES = 12;
/** 本数に応じた単価（見積もりシステムと同じ計算。税抜） */
const unitPrice = (p: Product, qty: number) => {
  const hit = p.priceRanges.find((x) => qty >= x.minQuantity && (x.maxQuantity === null || qty <= x.maxQuantity));
  return (hit ?? p.priceRanges[p.priceRanges.length - 1])?.price ?? 0;
};
const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

/** 見積もりシステムと同じ選び方（ボトル・味・本数・オプション）で、請求書の明細に追加する */
function ItemPicker({ room, onAdd }: { room: number; onAdd: (lines: InvoiceLine[]) => void }) {
  const [open, setOpen] = useState(false);
  const [pi, setPi] = useState(0);
  const [variety, setVariety] = useState("");
  const [qty, setQty] = useState(6);
  const [opt, setOpt] = useState<number[]>([]);
  const [merge, setMerge] = useState(true); // オプションを品目の文字列にまとめる（単価はボトル+オプションの合計）
  const product = PRODUCTS[pi];
  const choices = OPTS.filter((o) => o.id !== 1);
  const vname = variety || product.varieties[0]?.name || "";
  const base = `${product.name}${vname ? `（${vname}）` : ""}`;
  const picked = choices.filter((o) => opt.includes(o.id));
  const perBottle = picked.filter((o) => o.id !== 5); // 本数ぶんかかるオプション（卓上ポップは1件分の固定）
  const flat = picked.filter((o) => o.id === 5);
  const lines: InvoiceLine[] = merge
    ? [
        { name: perBottle.length ? `${base} ＋ ${perBottle.map((o) => o.name).join("・")}` : base, qty, unit: unitPrice(product, qty) + perBottle.reduce((n, o) => n + o.price, 0) },
        ...flat.map((o) => ({ name: o.name, qty: 1, unit: o.price })),
      ]
    : [
        { name: base, qty, unit: unitPrice(product, qty) },
        ...picked.map((o) => ({ name: o.name, qty: o.id === 5 ? 1 : qty, unit: o.price })),
      ];
  const sub = lines.reduce((n, l) => n + l.qty * l.unit, 0);
  const inp: React.CSSProperties = { height: 36, padding: "0 8px", border: "1px solid #c3d3db", borderRadius: 6, fontSize: 13, background: "#fff", fontFamily: "inherit", width: "100%" };
  if (!open) return <div><button type="button" className="adm-btn sm pri" onClick={() => setOpen(true)}>＋ 商品を選んで追加</button></div>;
  return (
    <div style={{ border: "1px solid #dbe6eb", borderRadius: 10, padding: 12, background: "#f9fbfc", display: "grid", gap: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <b style={{ fontSize: 13 }}>商品を選んで追加</b>
        <button type="button" className="adm-btn sm" onClick={() => setOpen(false)}>閉じる</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(110px,1fr))", gap: 8 }} role="radiogroup" aria-label="ボトル">
        {PRODUCTS.map((p, i) => (
          <button key={p.name} type="button" role="radio" aria-checked={pi === i} onClick={() => { setPi(i); setVariety(""); }} style={{ border: `2px solid ${pi === i ? "#3385f0" : "#dbe6eb"}`, borderRadius: 10, background: "#fff", padding: 6, cursor: "pointer", fontSize: 12, fontWeight: 700 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.image} alt="" style={{ width: "100%", height: 70, objectFit: "contain" }} />
            {p.name}
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <label style={{ display: "grid", gap: 3, fontSize: 12, color: "#77878f" }}>味
          <select style={inp} value={variety || product.varieties[0]?.name || ""} onChange={(e) => setVariety(e.target.value)}>
            {product.varieties.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
          </select>
        </label>
        <label style={{ display: "grid", gap: 3, fontSize: 12, color: "#77878f" }}>本数
          <input type="number" min={1} style={inp} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(100000, Number(e.target.value) || 1)))} />
        </label>
      </div>
      <div>
        <div style={{ fontSize: 12, color: "#77878f", marginBottom: 4 }}>オプション（複数選択可）</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {choices.map((o) => {
            const on = opt.includes(o.id);
            return <button key={o.id} type="button" aria-pressed={on} onClick={() => setOpt((a) => (on ? a.filter((x) => x !== o.id) : [...a, o.id]))} style={{ border: `1px solid ${on ? "#3385f0" : "#c3d3db"}`, background: on ? "#eaf3fd" : "#fff", color: on ? "#1c4984" : "#4d595e", borderRadius: 999, padding: "5px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>{on ? "✓ " : ""}{o.name}（{yen(o.price)}{o.id === 5 ? "" : "/本"}）</button>;
          })}
        </div>
      </div>
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#4d595e" }}>
        <input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} /> オプションを品目の文字列にまとめる（例: 「プロヴェット（ブラック） ＋ LEDライト・キャップシール」1行）
      </label>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12, color: "#4d595e" }}>
        <span>単価 {yen(lines[0].unit)} × {qty}本 ／ 追加分の小計（税抜） <b>{yen(sub)}</b></span>
        <span style={{ flex: 1 }} />
        {lines.length > room && <span style={{ color: "#c62d33" }}>明細の行数が上限（{MAX_LINES}行）を超えます</span>}
        <button type="button" className="adm-btn sm pri" disabled={lines.length > room} onClick={() => { onAdd(lines); setOpt([]); }}>登録（明細に追加）</button>
      </div>
    </div>
  );
}

/** 注文から請求書を作る: プレビューを見て「作成」→ PDF を S3 に保存し、注文を「入金待ち」にする */
export default function InvoiceDialog({ order, onClose, onDone }: { order: AdminOrder; onClose: () => void; onDone: (no: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const saved = typeof window !== "undefined" ? (JSON.parse(window.localStorage.getItem(SAVED) ?? "{}") as Partial<InvoiceData>) : {};
  const totalQty = order.items.reduce((n, i) => n + i.quantity, 0) || order.qty || 1;
  const unit = order.amount && totalQty ? Math.round(order.amount / (1 + 0.1) / totalQty) : 0; // 注文の金額（税込）から逆算（全ボトル同じ単価）
  // 明細: ボトルごとに1行、仕様（LED・スワロ・シール・アクキー・卓上ポップ）は単価0の行で追加（単価は作成画面で入力）
  const lineSet: InvoiceLine[] = (order.items.length ? order.items : [{ bottleType: order.bottleType, quantity: order.qty || 1, led: order.led, swarovski: order.swarovski, neckLabel: order.neckLabel, capLabel: order.capLabel, acrylicKeychain: order.acrylicKeychain, tablePop: order.tablePop }]).flatMap((it) => [
    { name: it.bottleType || "ボトル", qty: it.quantity, unit },
    ...([[it.led, "LED"], [it.swarovski, "スワロフスキー"], [!!it.neckLabel && it.neckLabel !== "デフォ", `ネックシール（${it.neckLabel}）`], [!!it.capLabel && it.capLabel !== "なし", `キャップシール（${it.capLabel}）`], [it.acrylicKeychain, "アクリルキーチェーン"], [it.tablePop, "卓上ポップ"]] as [boolean, string][]).filter(([on]) => on).map(([, name]) => ({ name: it.bottleType ? `${name}（${it.bottleType}）` : name, qty: it.quantity, unit: 0 })),
  ]).slice(0, 12);
  const cu = order.customerInfo; // 顧客と紐づいていれば、請求先は顧客の情報を自動で入れる（注文の入力があれば補う）
  const cuAddress = cu ? [cu.postalCode && `〒${cu.postalCode}`, cu.address].filter(Boolean).join(" ") : "";
  const [d, setD] = useState<InvoiceData>({
    no: "（作成時に採番）", issuedAt: today(), dueAt: plus(30),
    billTo: cu ? cu.storeName || cu.name : order.storeName || order.customer, person: order.personalName || (cu && cu.storeName ? cu.name : ""), address: cuAddress || order.address,
    lines: lineSet,
    issuer: saved.issuer ?? "", issuerInfo: saved.issuerInfo ?? "", bank: saved.bank ?? "", note: saved.note ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { if (canvas.current) drawInvoice(canvas.current, d); }, [d]);

  const set = <K extends keyof InvoiceData>(k: K, v: InvoiceData[K]) => setD((p) => ({ ...p, [k]: v }));
  const setLine = (i: number, patch: Partial<InvoiceLine>) => set("lines", d.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const { total } = calc(d.lines);

  const create = async () => {
    if (!canvas.current) return;
    setBusy(true); setErr("");
    try {
      window.localStorage.setItem(SAVED, JSON.stringify({ issuer: d.issuer, issuerInfo: d.issuerInfo, bank: d.bank, note: d.note }));
      const pdf = await canvasToPdf(canvas.current);
      const r = await fetch("/api/admin/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: order.id, total, issuedAt: d.issuedAt, dueAt: d.dueAt, pdf: toBase64(pdf) }) });
      const j = (await r.json().catch(() => ({}))) as { no?: string; error?: string };
      if (!r.ok) throw new Error(j.error ?? "作成できませんでした");
      onDone(j.no ?? "");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "作成できませんでした");
    }
    setBusy(false);
  };

  const inp: React.CSSProperties = { height: 36, padding: "0 8px", border: "1px solid #c3d3db", borderRadius: 6, fontSize: 13, background: "#fff", fontFamily: "inherit", width: "100%" };
  const lab = (t: string, el: React.ReactNode, wide = false) => <label style={{ display: "grid", gap: 3, fontSize: 12, color: "#77878f", gridColumn: wide ? "1 / -1" : undefined }}>{t}{el}</label>;
  return (
    <Portal>
      <div style={{ position: "fixed", inset: 0, background: "rgba(17,20,23,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }} onClick={onClose}>
        <div className="adm-card" role="dialog" aria-modal="true" aria-label="請求書の作成" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 1100, maxHeight: "94vh", overflowY: "auto", padding: 18 }}>
          <h2 className="adm-h2">請求書の作成　{order.no}</h2>
          {cu && <p style={{ margin: "6px 0 0", fontSize: 12, color: "#126a3a" }}>顧客「{cu.name}」の情報を、請求先に自動で入力しました</p>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(360px,100%),1fr))", gap: 18, marginTop: 14, alignItems: "start" }}>
            <div style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {lab("請求先（会社名・店名）", <input style={inp} value={d.billTo} onChange={(e) => set("billTo", e.target.value)} />, true)}
                {lab("担当者名", <input style={inp} value={d.person} onChange={(e) => set("person", e.target.value)} />)}
                {lab("住所", <input style={inp} value={d.address} onChange={(e) => set("address", e.target.value)} />)}
                {lab("請求日", <input type="date" style={inp} value={d.issuedAt} onChange={(e) => set("issuedAt", e.target.value)} />)}
                {lab("支払期限", <input type="date" style={inp} value={d.dueAt} onChange={(e) => set("dueAt", e.target.value)} />)}
              </div>
              <div style={{ fontSize: 12, color: "#77878f" }}>明細（税抜の単価）</div>
              {d.lines.map((l, i) => (
                <div key={i} style={{ display: "flex", gap: 6 }}>
                  <input aria-label="品目" style={{ ...inp, flex: 3 }} value={l.name} onChange={(e) => setLine(i, { name: e.target.value })} />
                  <input aria-label="数量" type="number" min={0} style={{ ...inp, flex: 1, minWidth: 60 }} value={l.qty} onChange={(e) => setLine(i, { qty: Number(e.target.value) || 0 })} />
                  <input aria-label="単価" type="number" min={0} style={{ ...inp, flex: 1.4, minWidth: 80 }} value={l.unit} onChange={(e) => setLine(i, { unit: Number(e.target.value) || 0 })} />
                  <button type="button" className="adm-btn sm dng" aria-label="この行を削除" onClick={() => set("lines", d.lines.filter((_, j) => j !== i))}>×</button>
                </div>
              ))}
              <ItemPicker room={MAX_LINES - d.lines.length} onAdd={(ls) => set("lines", [...d.lines, ...ls])} />
              <div><button type="button" className="adm-btn sm" disabled={d.lines.length >= MAX_LINES} onClick={() => set("lines", [...d.lines, { name: "", qty: 1, unit: 0 }])}>＋ 空の明細を追加</button></div>
              <div style={{ display: "grid", gap: 10 }}>
                {lab("発行元（会社名）", <input style={inp} value={d.issuer} onChange={(e) => set("issuer", e.target.value)} />)}
                {lab("発行元の住所・TEL", <textarea style={{ ...inp, height: 56, padding: 8 }} value={d.issuerInfo} onChange={(e) => set("issuerInfo", e.target.value)} />)}
                {lab("お振込先", <textarea style={{ ...inp, height: 56, padding: 8 }} value={d.bank} onChange={(e) => set("bank", e.target.value)} />)}
                {lab("備考", <textarea style={{ ...inp, height: 56, padding: 8 }} value={d.note} onChange={(e) => set("note", e.target.value)} />)}
              </div>
              <p style={{ fontSize: 11, color: "#77878f", margin: 0 }}>発行元・振込先・備考は、この端末に保存され、次回も入力済みになります。</p>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#77878f", marginBottom: 6 }}>プレビュー（A4）</div>
              <canvas ref={canvas} aria-label="請求書のプレビュー" style={{ width: "100%", height: "auto", border: "1px solid #dbe6eb", borderRadius: 6, background: "#fff" }} />
            </div>
          </div>
          {err && <p role="alert" style={{ color: "#c62d33", fontSize: 13 }}>{err}</p>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", alignItems: "center", marginTop: 14, flexWrap: "wrap" }}>
            <span style={{ fontSize: 13, color: "#4d595e", marginRight: "auto" }}>合計（税込） <b style={{ fontSize: 18 }}>¥{total.toLocaleString("ja-JP")}</b>　作成すると、PDFを保存し、注文が「入金待ち」になります</span>
            <button className="adm-btn" onClick={onClose}>キャンセル</button>
            <button className="adm-btn pri" disabled={busy || !d.billTo.trim() || d.lines.length === 0} onClick={create}>{busy ? "作成中…" : "作成"}</button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
